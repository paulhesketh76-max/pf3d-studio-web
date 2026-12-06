/* ================= PF3DOptimise — SIMP topology optimisation core =================
 * Gap 9 (week 3). Pure core: no DOM, no FEA_ENGINE dependency — the solver is
 * injected as solve(deckText, meta) by the caller (the app passes
 * FEA_ENGINE.solveDeck; the Node harness passes its own driver for the same
 * worker). This file is loaded BEFORE app-optimise.js in build order.
 *
 * Method: SIMP density method, top99-style, 2D (Sigmund 2001). The design
 * domain is a cantilever plate (length L along x, height H along z, thickness
 * b along y) meshed with ONE layer of C3D8 hexes. Every iteration builds a
 * CalculiX .inp deck from the current density field (one material per density
 * bin) and solves it through the FEA worker; sensitivities come from the
 * solver's own per-element strain-energy densities (elementEnergies) — they
 * are NEVER re-derived from displacements in JS and no beam maths is used.
 *
 *   E(x) = Emin + x^p (E0 - Emin),  p = 3 (penalisation)
 *   dc/dx_e = -p x_e^(p-1) (E0 - Emin) * 2 U_e / E_e
 *     where U_e is the solver-returned strain energy of element e.
 *   Density filter (cone, radius rmin, element units) removes
 *   checkerboarding; the OC update enforces the volume-fraction constraint.
 *
 * Deterministic: no random numbers anywhere. Same inputs + seed reproduce
 * the same candidate; the seed is recorded in the lineage record (it seeds
 * nothing stochastic — the record states that).
 *
 * Resource budget (stated to the user before every run): coarse mesh
 * 48x24 (1,152 C3D8), up to 40 iterations, 300 s wall-clock cap. Each
 * iteration is one CalculiX solve (~2 s at this mesh, measured) plus a
 * ~0.4 s fresh-module load, so a full run is ~80-100 s. The loop checks the
 * budget and the cancel flag before every iteration, stops, and reports the
 * partial result — it never hangs. A per-solve timeout (120 s) guards a
 * stuck solve; the caller terminates the FEA worker on timeout.
 *
 * 3D is NOT built here: the 2D core (one hex layer, extruded) is the proven
 * path; a full 3D SIMP is a later phase.
 */
var SIMP_DEF={ nelx:48, nely:24, volfrac:0.5, penal:3, rmin:1.5, maxIter:40, tol:0.01,
  timeBudgetMs:300000, perSolveTimeoutMs:120000, eminRel:1e-3, bins:32, xmin:0.001, seed:1 };
/* The acceptance bracket: 100 x 50 x 10 mm cantilever, fixed at x = 0,
 * 250 N down at the tip bottom corner, two bolt-hole keep-outs (r = 6 mm)
 * near the wall, required factor of safety 2. */
var SIMP_BRACKET={ L:100, H:50, b:10, P:250, reqSF:2,
  keepOuts:[{cx:14, cz:13, r:6}, {cx:14, cz:37, r:6}],
  loadPatch:{x0:92, x1:100, z0:0, z1:8} };

function simpHash(s){ var h1=0x811c9dc5; for(var i=0;i<s.length;i++){ h1^=s.charCodeAt(i); h1=Math.imul(h1,0x01000193)>>>0; }
  var x=h1.toString(16); while(x.length<8) x='0'+x; return x; }
function simpStudyId(inputs){ return 'SIMP-'+simpHash(JSON.stringify(inputs)); }
function simpEl(ix, iz, nely){ return ix*nely+iz; } /* 0-based element index */
function simpElOf(ix, iz, nely){ return simpEl(ix, iz, nely)+1; } /* 1-based CalculiX id */

/* Passive-element map: 0 = free, 1 = forced void (keep-out), 2 = forced solid. */
function simpPassive(def){
  var nel=def.nelx*def.nely, pas=new Uint8Array(nel);
  var dx=def.L/def.nelx, dz=def.H/def.nely;
  for(var ix=0; ix<def.nelx; ix++) for(var iz=0; iz<def.nely; iz++){
    var e=simpEl(ix, iz, def.nely), cx=(ix+0.5)*dx, cz=(iz+0.5)*dz;
    var k;
    if(def.keepOuts) for(k=0;k<def.keepOuts.length;k++){
      var ko=def.keepOuts[k], ddx=cx-ko.cx, ddz=cz-ko.cz;
      if(ddx*ddx+ddz*ddz <= ko.r*ko.r){ pas[e]=1; break; } }
    if(pas[e]) continue;
    if(def.keepIns) for(k=0;k<def.keepIns.length;k++){
      var ki=def.keepIns[k];
      if(cx>=ki.x0 && cx<=ki.x1 && cz>=ki.z0 && cz<=ki.z1){ pas[e]=2; break; } }
    if(pas[e]) continue;
    if(def.loadPatch && cx>=def.loadPatch.x0 && cx<=def.loadPatch.x1 && cz>=def.loadPatch.z0 && cz<=def.loadPatch.z1) pas[e]=2;
  }
  return pas;
}
function simpApplyPassive(x, pas, xmin){
  for(var e=0;e<x.length;e++){ if(pas[e]===1) x[e]=xmin; else if(pas[e]===2) x[e]=1; }
  return x;
}

/* ---------- deck builder: density field -> CalculiX .inp + worker meta ---------- */
function simpNodeId(ix, iy, iz, nely){ return 1 + ix*2*(nely+1) + iy*(nely+1) + iz; }
function simpBuildDeck(x, def){
  var nelx=def.nelx, nely=def.nely, nel=nelx*nely;
  var dx=def.L/nelx, dz=def.H/nely, b=def.b;
  var E0=def.E, Emin=def.eminRel*E0, p=def.penal, bins=def.bins||32;
  var lines=[];
  lines.push('*HEADING');
  lines.push('PF3D SIMP cantilever '+nelx+'x'+nely+' L='+def.L+' H='+def.H+' b='+b+' E='+E0+' P='+def.P);
  lines.push('*NODE');
  var coords=[]; /* [id, [x,y,z]] pairs — structured-clone safe for postMessage */
  for(var ix=0; ix<=nelx; ix++) for(var iy=0; iy<=1; iy++) for(var iz=0; iz<=nely; iz++){
    var id=simpNodeId(ix, iy, iz, nely);
    coords.push([id, [+((ix*dx).toFixed(6)), +( (iy*b).toFixed(6)), +((iz*dz).toFixed(6))]]);
    lines.push(id+', '+(ix*dx).toFixed(6)+', '+(iy*b).toFixed(6)+', '+(iz*dz).toFixed(6));
  }
  var fixed=[], loadNodes=[];
  for(var iy2=0; iy2<=1; iy2++) for(var iz2=0; iz2<=nely; iz2++)
    fixed.push(simpNodeId(0, iy2, iz2, nely));
  /* Load nodes: bottom edge (z = 0) within the load patch x-range. */
  for(var ix2=0; ix2<=nelx; ix2++){
    var lx=ix2*dx;
    if(def.loadPatch && lx>=def.loadPatch.x0-1e-9 && lx<=def.loadPatch.x1+1e-9){
      for(var iy3=0; iy3<=1; iy3++) loadNodes.push(simpNodeId(ix2, iy3, 0, nely));
    }
  }
  if(!loadNodes.length) throw new Error('SIMP deck: load patch selects no nodes (patch '+JSON.stringify(def.loadPatch)+' outside the domain)');
  var all=[];
  for(var n=1; n<=(nelx+1)*2*(nely+1); n++) all.push(n);
  function nset(name, list){ lines.push('*NSET, NSET='+name);
    for(var k=0;k<list.length;k+=8) lines.push(list.slice(k,k+8).join(', ')); }
  nset('FIXED', fixed); nset('TIP', loadNodes); nset('NALL', all);
  /* Density bins: one material + one elset per bin. Bin centre density
   * carries the bin's modulus — the deck stays small (<=32 materials) and
   * the solver still sees a density-graded structure. */
  var binOf=new Int32Array(nel), binMembers=[];
  for(var bb=0; bb<bins; bb++) binMembers.push([]);
  for(var e=0; e<nel; e++){
    var xe=Math.min(1, Math.max(def.xmin, x[e]));
    var bi=Math.min(bins-1, Math.floor(xe*bins));
    binOf[e]=bi; binMembers[bi].push(e);
  }
  var elements=[]; /* [el, {type, nodes}] pairs */
  var nn=function(a,c,d){ return simpNodeId(a,c,d,nely); };
  var elNo=0, liveBins=[];
  for(var bi2=0; bi2<bins; bi2++){
    if(!binMembers[bi2].length) continue;
    var xMid=(bi2+0.5)/bins;
    var Eb=Emin+Math.pow(xMid,p)*(E0-Emin);
    var matName='SIMP'+(bi2<10?'0':'')+bi2;
    liveBins.push(matName);
    lines.push('*ELEMENT, TYPE=C3D8, ELSET='+matName);
    for(var m=0; m<binMembers[bi2].length; m++){
      var ee=binMembers[bi2][m], ex=Math.floor(ee/nely), ez=ee%nely;
      elNo=simpElOf(ex, ez, nely);
      var ns=[nn(ex,0,ez), nn(ex+1,0,ez), nn(ex+1,1,ez), nn(ex,1,ez),
              nn(ex,0,ez+1), nn(ex+1,0,ez+1), nn(ex+1,1,ez+1), nn(ex,1,ez+1)];
      elements.push([elNo, {type:'C3D8', nodes:ns}]);
      lines.push(elNo+', '+ns.join(', '));
    }
    lines.push('*MATERIAL, NAME='+matName);
    lines.push('*ELASTIC');
    lines.push(Eb.toFixed(3)+', '+def.nu);
    lines.push('*SOLID SECTION, ELSET='+matName+', MATERIAL='+matName);
  }
  lines.push('*BOUNDARY');
  lines.push('FIXED, 1, 3');
  lines.push('*STEP');
  lines.push('*STATIC');
  lines.push('*CLOAD');
  var share=(def.P/loadNodes.length).toFixed(6);
  for(var t=0; t<loadNodes.length; t++) lines.push(loadNodes[t]+', 3, -'+share);
  lines.push('*NODE PRINT, NSET=NALL');
  lines.push('U');
  /* EL PRINT covers every live bin elset — the strain-energy densities the
   * SIMP sensitivities are built from come from these blocks. */
  for(var bi3=0; bi3<liveBins.length; bi3++){
    lines.push('*EL PRINT, ELSET='+liveBins[bi3]);
    lines.push('S, E');
  }
  lines.push('*END STEP');
  return { inp:lines.join('\n')+'\n',
    meta:{ yieldMPa:def.yieldMPa, tipNodes:loadNodes, elements:elements, coords:coords, count:nel },
    binOf:binOf, elements:elements, coords:coords, loadNodes:loadNodes, fixedNodes:fixed, nel:nel };
}

/* ---------- sensitivities from the solver's own strain energies ---------- */
function simpSensitivities(res, x, def){
  var nel=def.nelx*def.nely, E0=def.E, Emin=def.eminRel*E0, p=def.penal;
  var dc=new Float64Array(nel);
  var byEl={};
  (res.elementEnergies||[]).forEach(function(r){ byEl[r.el]=r.energy; });
  for(var e=0; e<nel; e++){
    var el=e+1, U=byEl[el];
    if(U==null || !(U>0)){ dc[e]=0; continue; }
    var xe=Math.max(def.xmin, x[e]);
    var Ee=Emin+Math.pow(xe,p)*(E0-Emin);
    dc[e]=-p*Math.pow(xe,p-1)*(E0-Emin)*2*U/Ee;
  }
  return dc;
}

/* ---------- density filter (cone, radius rmin in element units) ---------- */
function simpFilterWeights(nelx, nely, rmin){
  var nel=nelx*nely, nbrs=new Array(nel), hs=new Float64Array(nel);
  var R=Math.ceil(rmin);
  for(var ix=0; ix<nelx; ix++) for(var iz=0; iz<nely; iz++){
    var e=simpEl(ix, iz, nely), list=[];
    for(var jx=Math.max(0,ix-R); jx<=Math.min(nelx-1,ix+R); jx++)
      for(var jz=Math.max(0,iz-R); jz<=Math.min(nely-1,iz+R); jz++){
        var d=Math.sqrt((ix-jx)*(ix-jx)+(iz-jz)*(iz-jz));
        var w=Math.max(0, rmin-d);
        if(w>0){ list.push([simpEl(jx, jz, nely), w]); hs[e]+=w; }
      }
    nbrs[e]=list;
  }
  return { nbrs:nbrs, hs:hs };
}
function simpFilterDensities(x, F){
  var out=new Float64Array(x.length);
  for(var e=0; e<x.length; e++){
    var s=0, list=F.nbrs[e];
    for(var k=0;k<list.length;k++) s+=list[k][1]*x[list[k][0]];
    out[e]=F.hs[e]? s/F.hs[e] : x[e];
  }
  return out;
}
/* Chain rule for the density filter: dc/dx = H^T (dcPhys ./ Hs). */
function simpFilterSensitivities(dcPhys, F){
  var out=new Float64Array(dcPhys.length);
  for(var e=0; e<dcPhys.length; e++){
    var s=0, list=F.nbrs[e];
    for(var k=0;k<list.length;k++){ var j=list[k][0]; s+=list[k][1]*dcPhys[j]/F.hs[j]; }
    out[e]=s;
  }
  return out;
}

/* ---------- optimality-criteria update (top99-style, volume constraint) ---------- */
function simpOC(x, dc, def, pas){
  var nel=x.length, volfrac=def.volfrac, move=0.2;
  var target=volfrac*nel; /* equal-volume elements: count in elements */
  var l1=0, l2=1e9, xNew=new Float64Array(nel);
  function trial(lmid){
    var s=0;
    for(var e2=0;e2<nel;e2++){
      if(pas[e2]===1){ xNew[e2]=def.xmin; }
      else if(pas[e2]===2){ xNew[e2]=1; }
      else{
        var b=x[e2]*Math.sqrt(Math.max(0,-dc[e2])/Math.max(1e-12,lmid));
        xNew[e2]=Math.max(def.xmin, Math.min(1, Math.max(x[e2]-move, Math.min(x[e2]+move, b))));
      }
      s+=xNew[e2];
    }
    return s;
  }
  for(var it=0; it<60; it++){
    var lm=0.5*(l1+l2), s2=trial(lm);
    if(s2-target>0) l1=lm; else l2=lm;
    if((l2-l1)/(l1+l2+1e-12)<1e-9) break;
  }
  trial(0.5*(l1+l2));
  return xNew;
}

/* ---------- the SIMP loop ---------- */
/* solve(deckText, meta) -> Promise<FEA result>. hooks: {cancelled(), onIter(rec),
 * onSolveTimeout(), onProgress(msg)}. Returns a run record; never throws for
 * budget/cancel — those are statuses, not errors. Solver errors reject. */
async function simpRun(def, solve, hooks){
  hooks=hooks||{};
  var t0=Date.now();
  var nel=def.nelx*def.nely, pas=simpPassive(def);
  var F=simpFilterWeights(def.nelx, def.nely, def.rmin);
  var x=new Float64Array(nel);
  for(var e=0;e<nel;e++) x[e]=def.volfrac;
  simpApplyPassive(x, pas, def.xmin);
  var history=[], status='maxiter', it=0;
  for(it=1; it<=def.maxIter; it++){
    if(hooks.cancelled && hooks.cancelled()){ status='cancelled'; break; }
    if(Date.now()-t0 > def.timeBudgetMs){ status='budget'; break; }
    var xPhys=simpFilterDensities(x, F);
    simpApplyPassive(xPhys, pas, def.xmin);
    var deck=simpBuildDeck(xPhys, def);
    var res;
    try{
      res=await simpSolveWithTimeout(solve, deck.inp, deck.meta, def.perSolveTimeoutMs);
    }catch(err){
      if(err && err.simpTimeout){
        if(hooks.onSolveTimeout) hooks.onSolveTimeout();
        status='solve-timeout'; break;
      }
      throw err;
    }
    var dcPhys=simpSensitivities(res, xPhys, def);
    var dc=simpFilterSensitivities(dcPhys, F);
    for(var pe=0;pe<nel;pe++) if(pas[pe]) dc[pe]=0;
    var xNew=simpOC(x, dc, def, pas);
    var change=0;
    for(var ce=0;ce<nel;ce++){ var d=Math.abs(xNew[ce]-x[ce]); if(d>change) change=d; }
    x=xNew;
    var vol=0; for(var ve=0;ve<nel;ve++) vol+=x[ve];
    var rec={ iter:it, compliance:res.compliance, strainEnergy:res.strainEnergy,
      volfrac:+(vol/nel).toFixed(4), change:+change.toFixed(5),
      maxVonMises:res.maxVonMises, minSafetyFactor:res.minSafetyFactor,
      tSolveMs:res.tSolveMs||0, tLoadMs:res.tLoadMs||0 };
    history.push(rec);
    if(hooks.onIter) hooks.onIter(rec);
    if(change<def.tol){ status='converged'; break; }
  }
  var xPhysF=simpFilterDensities(x, F);
  simpApplyPassive(xPhysF, pas, def.xmin);
  return { status:status, iterations:history.length, x:Array.from(xPhysF),
    history:history, passive:Array.from(pas), elapsedMs:Date.now()-t0,
    converged:status==='converged' };
}
function simpSolveWithTimeout(solve, inp, meta, ms){
  return new Promise(function(resolve, reject){
    var done=false;
    var to=setTimeout(function(){ if(done) return; done=true;
      var err=new Error('SIMP solve exceeded '+ms+' ms'); err.simpTimeout=true; reject(err); }, ms);
    solve(inp, meta).then(function(r){ if(done) return; done=true; clearTimeout(to); resolve(r); },
      function(e){ if(done) return; done=true; clearTimeout(to); reject(e); });
  });
}

/* ---------- candidate: threshold, reconstruct, verify ---------- */
function simpThreshold(x, def, t){
  var pas=simpPassive(def), bin=new Uint8Array(x.length);
  for(var e=0;e<x.length;e++){ if(pas[e]===1) bin[e]=0; else if(pas[e]===2) bin[e]=1; else bin[e]=(x[e]>=t?1:0); }
  return bin;
}
/* Boundary faces of the solid cells, extruded through the thickness b.
 * One layer: every solid cell contributes its y=0 and y=b faces plus the
 * side faces against void/outside neighbours. Winding is outward (verified
 * in the harness by signed volume == sum of solid cell volumes). */
function simpReconstructMesh(bin, def){
  var dx=def.L/def.nelx, dz=def.H/def.nely, b=def.b, tris=[];
  /* quad(A,B,C,D): A,B,C,D in cyclic order, CCW seen from outside, so the
   * standard triangulation (A,B,C),(A,C,D) has outward normals. */
  function quad(ax,ay,az, bx,by,bz, cx,cy,cz, dx2,dy2,dz2){
    tris.push(ax,ay,az, bx,by,bz, cx,cy,cz, ax,ay,az, cx,cy,cz, dx2,dy2,dz2);
  }
  function solid(ix, iz){
    if(ix<0||ix>=def.nelx||iz<0||iz>=def.nely) return false;
    return bin[simpEl(ix, iz, def.nely)]===1;
  }
  for(var ix=0; ix<def.nelx; ix++) for(var iz=0; iz<def.nely; iz++){
    if(!solid(ix, iz)) continue;
    var x0=ix*dx, x1=(ix+1)*dx, z0=iz*dz, z1=(iz+1)*dz;
    if(!solid(ix-1, iz)) quad(x0,0,z0, x0,0,z1, x0,b,z1, x0,b,z0);           /* -X */
    if(!solid(ix+1, iz)) quad(x1,0,z0, x1,b,z0, x1,b,z1, x1,0,z1);           /* +X */
    if(!solid(ix, iz-1)) quad(x0,0,z0, x0,b,z0, x1,b,z0, x1,0,z0);           /* -Z */
    if(!solid(ix, iz+1)) quad(x0,0,z1, x1,0,z1, x1,b,z1, x0,b,z1);           /* +Z */
    quad(x0,0,z0, x1,0,z0, x1,0,z1, x0,0,z1);                               /* -Y bed */
    quad(x0,b,z0, x0,b,z1, x1,b,z1, x1,b,z0);                               /* +Y top */
  }
  return new Float32Array(tris);
}
function simpMeshStats(tris){
  var vol=0, area=0, mn=[Infinity,Infinity,Infinity], mx=[-Infinity,-Infinity,-Infinity];
  for(var i=0;i<tris.length;i+=9){
    var ax=tris[i],ay=tris[i+1],az=tris[i+2], bx=tris[i+3],by=tris[i+4],bz=tris[i+5],
        cx=tris[i+6],cy=tris[i+7],cz=tris[i+8];
    vol+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz2=ux*vy-uy*vx;
    area+=0.5*Math.sqrt(nx*nx+ny*ny+nz2*nz2);
    var pts=[[ax,ay,az],[bx,by,bz],[cx,cy,cz]];
    for(var k=0;k<3;k++) for(var a=0;a<3;a++){
      if(pts[k][a]<mn[a]) mn[a]=pts[k][a];
      if(pts[k][a]>mx[a]) mx[a]=pts[k][a];
    }
  }
  return { volumeMm3:vol, areaMm2:area, nTris:tris.length/9, mn:mn, mx:mx,
    dims:[mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]] };
}
/* Thinnest solid feature, measured on the binary field: the shortest run of
 * solid cells through any solid cell, in x or z, times the element size. */
function simpMinWall(bin, def){
  var dx=def.L/def.nelx, dz=def.H/def.nely, el=Math.min(dx, dz);
  var best=Infinity, at=null;
  function solid(ix, iz){
    if(ix<0||ix>=def.nelx||iz<0||iz>=def.nely) return false;
    return bin[simpEl(ix, iz, def.nely)]===1;
  }
  for(var ix=0; ix<def.nelx; ix++) for(var iz=0; iz<def.nely; iz++){
    if(!solid(ix, iz)) continue;
    var rx=1, k;
    for(k=ix-1; solid(k, iz); k--) rx++;
    for(k=ix+1; solid(k, iz); k++) rx++;
    var rz=1;
    for(k=iz-1; solid(ix, k); k--) rz++;
    for(k=iz+1; solid(ix, k); k++) rz++;
    var run=Math.min(rx, rz)*el;
    if(run<best){ best=run; at={ix:ix, iz:iz, runX:rx, runZ:rz}; }
  }
  return { minMm:best===Infinity?0:best, at:at, elementMm:el };
}
/* Overhang: faces whose outward normal points down beyond 45 deg from the
 * build direction, excluding the bed-contact face (the face the part sits
 * on). Same 45 deg definition Print uses. */
function simpOverhang(tris, buildDir){
  var bx=buildDir[0], by=buildDir[1], bz=buildDir[2];
  var bl=Math.sqrt(bx*bx+by*by+bz*bz)||1; bx/=bl; by/=bl; bz/=bl;
  var cos45=Math.cos(Math.PI/4), over=0, total=0, faces=0;
  var minAlong=Infinity;
  for(var i=0;i<tris.length;i+=3){
    var d=tris[i]*bx+tris[i+1]*by+tris[i+2]*bz;
    if(d<minAlong) minAlong=d;
  }
  for(var j=0;j<tris.length;j+=9){
    var ax=tris[j],ay=tris[j+1],az=tris[j+2], px=tris[j+3],py=tris[j+4],pz=tris[j+5],
        qx=tris[j+6],qy=tris[j+7],qz=tris[j+8];
    var ux=px-ax,uy=py-ay,uz=pz-az, vx=qx-ax,vy=qy-ay,vz=qz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz2=ux*vy-uy*vx;
    var len=Math.sqrt(nx*nx+ny*ny+nz2*nz2)||1, a=0.5*len;
    total+=a;
    var nd=(nx*bx+ny*by+nz2*bz)/len;
    var cAlong=((ax+px+qx)/3)*bx+((ay+py+qy)/3)*by+((az+pz+qz)/3)*bz;
    var bed=Math.abs(cAlong-minAlong)<1e-6 && nd<-0.99;
    if(nd<-cos45 && !bed){ over+=a; faces++; }
  }
  return { areaMm2:over, totalAreaMm2:total, pct:total?100*over/total:0, faces:faces };
}
function simpManufacturability(bin, tris, def, opts){
  opts=opts||{};
  var minWallReq=opts.minWallMm||1.2;
  var mw=simpMinWall(bin, def);
  var flat=simpOverhang(tris, [0,1,0]);   /* printed flat: thickness vertical */
  var upright=simpOverhang(tris, [0,0,1]); /* printed upright: height vertical */
  var violations=[];
  if(mw.minMm<minWallReq) violations.push({check:'Minimum wall',
    measured:mw.minMm.toFixed(2)+' mm at cell ('+mw.at.ix+','+mw.at.iz+')',
    limit:'>= '+minWallReq.toFixed(1)+' mm (3x nozzle)',
    text:'Thinnest feature '+mw.minMm.toFixed(2)+' mm is below the '+minWallReq.toFixed(1)+' mm minimum wall — it may not print reliably.'});
  if(upright.areaMm2>0) violations.push({check:'Overhang (upright orientation)',
    measured:upright.areaMm2.toFixed(1)+' mm² ('+upright.pct.toFixed(1)+'% of surface, '+upright.faces+' faces)',
    limit:'0 mm² without supports',
    text:'Printed upright, '+upright.areaMm2.toFixed(1)+' mm² hangs beyond 45° — use tree supports in Print, or print flat.'});
  return { minWall:{valueMm:mw.minMm, reqMm:minWallReq, pass:mw.minMm>=minWallReq, at:mw.at},
    overhangFlat:{areaMm2:flat.areaMm2, pct:flat.pct, faces:flat.faces},
    overhangUpright:{areaMm2:upright.areaMm2, pct:upright.pct, faces:upright.faces},
    violations:violations, pass:violations.length===0 };
}
/* Re-analyse a thresholded candidate with the real solver: binary deck,
 * one solve. Returns the verification evidence (mass from the mesh). */
async function simpVerifyCandidate(bin, def, solve, density){
  var nel=def.nelx*def.nely, x=new Float64Array(nel);
  for(var e=0;e<nel;e++) x[e]=bin[e]?1:def.xmin;
  var deck=simpBuildDeck(x, def);
  var res=await simpSolveWithTimeout(solve, deck.inp, deck.meta, def.perSolveTimeoutMs);
  var tris=simpReconstructMesh(bin, def), st=simpMeshStats(tris);
  return { massG:st.volumeMm3/1000*density, volumeMm3:st.volumeMm3, nTris:st.nTris,
    maxVonMises:res.maxVonMises, minSafetyFactor:res.minSafetyFactor,
    compliance:res.compliance, strainEnergy:res.strainEnergy,
    tSolveMs:res.tSolveMs||0, tLoadMs:res.tLoadMs||0 };
}
function simpLineage(inputs, result){
  return { studyId:simpStudyId(inputs), inputs:inputs, seed:inputs.seed||1,
    deterministic:'SIMP is deterministic — no random numbers are used; the seed is recorded for the lineage record only.',
    createdAt:new Date().toISOString(), result:result };
}
