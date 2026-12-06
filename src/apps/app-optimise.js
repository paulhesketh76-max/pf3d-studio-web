/* ================= PF3DOptimise =================
 * Gap 9 (week 3): real topology optimisation (SIMP) on the Stress FEA solver.
 *
 * What changed from v5.4: the parameter study no longer runs on beamCheck.
 * beamCheck (below) is Stress's analytic THEORY reference — Stress's own
 * results render calls it for the Euler-Bernoulli comparison — and Optimise
 * no longer uses it for analysis. Every Optimise response now comes from
 * FEA_ENGINE (CalculiX 2.22, the real solver): the parameter study solves
 * each section with solveBeam, and topology optimisation runs SIMP through
 * solveDeck (see app-optimise-simp.js). No duplicated-Stress maths remains
 * in this file.
 *
 * Selected SIMP candidates go back to Design as NEW BRANCHES: a Vault asset
 * carries the lineage record, the candidate mesh is stored as an IndexedDB
 * blob, and a branch body is added to Design's body list. The baseline
 * shared model (S.model) is never edited by a SIMP run.
 */
var OPT={ran:false, pts:[], studyRunning:false, studyProgress:'', studyCancel:false,
  simp:null, simpRunning:false, simpProgress:'', simpCancel:false,
  trade:null, tradeRunning:false, tradeProgress:'', tradeCancel:false, branches:[]};
var SIMPUI={ L:100, H:50, b:10, volfrac:0.5, mesh:'48x24', maxIter:40, timeBudgetS:300,
  reqSF:2, minWall:1.2, threshold:0.5, seed:1 };
function stressModel(){ var m=S.model; if(!m||!m.dims) return null;
  if(m.section) return {span:m.section.span, b:m.section.b, h:m.section.h, overridden:true};
  return {span:m.dims[0], b:m.dims[1], h:m.dims[2], overridden:false}; }
/* beamCheck — Stress's theory reference (Euler-Bernoulli). Kept because
 * PF3DStress's results render uses it for the theory comparison. Optimise
 * does NOT use it for analysis any more; see the header note. */
function beamCheck(mat, load, sec){ if(!sec) sec=stressModel(); if(!sec) return null;
  var L=sec.span, b=sec.b, h=sec.h, F=load;
  var I=b*Math.pow(h,3)/12, M=F*L, sigma=M*(h/2)/I, E=mat.modulus*1000, defl=F*Math.pow(L,3)/(3*E*I), sf=mat.yield/sigma;
  return {L:L, b:b, h:h, I:I, sigma:sigma, defl:defl, sf:sf}; }

/* ---------- parameter study: every point is a real FEA solve ---------- */
var OPT_STUDY_HFS=[0.75,0.9,1.0,1.1,1.25,1.4], OPT_STUDY_BFS=[0.85,1.0,1.15,1.3];
async function optRunStudy(){
  if(OPT.studyRunning) return;
  var m=S.model; if(!m||!m.tris||!m.dims) return;
  var mat=matById(proj().material), sm=stressModel(); if(!sm) return;
  var baseMass=m.vol/1000*mat.density;
  OPT.studyRunning=true; OPT.studyCancel=false; OPT.pts=[]; OPT.ran=false;
  OPT.studyProgress='Loading solver…'; render();
  var total=OPT_STUDY_HFS.length*OPT_STUDY_BFS.length, done=0;
  try{
    await FEA_ENGINE.ready();
    for(var hi=0; hi<OPT_STUDY_HFS.length; hi++) for(var bi=0; bi<OPT_STUDY_BFS.length; bi++){
      if(OPT.studyCancel) break;
      var hf=OPT_STUDY_HFS[hi], bf=OPT_STUDY_BFS[bi];
      done++;
      OPT.studyProgress='FEA solve '+done+'/'+total+' — section h ×'+hf+' · b ×'+bf+' (coarse mesh, ~1 s each)';
      render();
      var res=await FEA_ENGINE.solveBeam({L:sm.span, b:sm.b*bf, h:sm.h*hf, E:mat.modulus*1000,
        nu:STR.nu, P:STR.load, dir:STR.dir, nx:20, ny:4, nz:4, yieldMPa:mat.yield, matName:matDeckName(mat.id)});
      OPT.pts.push({hf:hf, bf:bf, mass:baseMass*(bf*hf), sf:res.minSafetyFactor,
        sigma:res.maxVonMises, defl:res.tipDeflection, compliance:res.compliance, tSolveMs:res.tSolveMs});
    }
    var base=null;
    OPT.pts.forEach(function(p){ if(p.hf===1&&p.bf===1) base=p; });
    if(base){ OPT.pts.forEach(function(p){ p.stiff=base.defl? 100*base.defl/p.defl : 0; });
      OPT.pts.forEach(function(p){ p.pareto=!OPT.pts.some(function(q){ return q!==p && q.mass<=p.mass && q.stiff>=p.stiff && (q.mass<p.mass || q.stiff>p.stiff); }); });
    } else { OPT.pts.forEach(function(p){ p.pareto=false; }); }
    OPT.ran=true;
    logEvent('AnalysisCompleted','Optimise: parameter study ('+OPT.pts.length+' points, each a CalculiX solveBeam at '+STR.load+' N, '+mat.name+')'+(OPT.studyCancel?' — cancelled by user':''));
  }catch(err){
    OPT.studyProgress='Study failed: '+String(err&&err.message||err);
    logEvent('AnalysisCompleted','Optimise: parameter study failed — '+String(err&&err.message||err));
  }
  OPT.studyRunning=false; render();
}
function optCancelStudy(){ OPT.studyCancel=true; OPT.studyProgress='Cancelling after the current solve…'; render(); }

/* ---------- SIMP topology optimisation ---------- */
function optSimpDef(ui, mat){
  var mm=String(ui.mesh||'48x24').split('x');
  var nelx=Math.max(8, parseInt(mm[0],10)||48), nely=Math.max(8, parseInt(mm[1],10)||24);
  var L=ui.L, H=ui.H, b=ui.b;
  /* Bracket keep-outs / load patch scale with the domain (fractions of the
   * canonical 100 x 50 bracket in SIMP_BRACKET). */
  var fx=L/100, fz=H/50;
  return { nelx:nelx, nely:nely, L:L, H:H, b:b, E:mat.modulus*1000, nu:STR.nu, P:STR.load,
    yieldMPa:mat.yield, matName:matDeckName(mat.id), penal:SIMP_DEF.penal, rmin:SIMP_DEF.rmin,
    maxIter:ui.maxIter, tol:SIMP_DEF.tol, timeBudgetMs:ui.timeBudgetS*1000,
    perSolveTimeoutMs:SIMP_DEF.perSolveTimeoutMs, eminRel:SIMP_DEF.eminRel,
    bins:SIMP_DEF.bins, xmin:SIMP_DEF.xmin, seed:ui.seed, volfrac:ui.volfrac,
    keepOuts:SIMP_BRACKET.keepOuts.map(function(ko){ return {cx:ko.cx*fx, cz:ko.cz*fz, r:ko.r*Math.min(fx,fz)}; }),
    loadPatch:{x0:L-8*fx, x1:L, z0:0, z1:8*fz} };
}
function optSimpSolve(inp, meta){ return FEA_ENGINE.solveDeck(inp, meta); }
function optSimpEstSeconds(def){
  /* Measured on the harness (CalculiX 2.22 wasm32): ~1.2 s solve + ~0.4 s
   * module load per iteration at 512 elements; ~2 s at 1,152. Scale roughly
   * with element count; the estimate is labelled as such. */
  var per=def.nelx*def.nely<=600?1.6 : def.nelx*def.nely<=1500?2.0 : 3.5;
  return Math.round(def.maxIter*per);
}
async function optRunSimp(){
  if(OPT.simpRunning) return;
  var m=S.model; if(!m||!m.dims) return;
  var mat=matById(proj().material);
  var def=optSimpDef(SIMPUI, mat);
  OPT.simpRunning=true; OPT.simpCancel=false; OPT.simpProgress='Loading solver…';
  OPT.simp=null; render();
  var t0=Date.now(), baseline=null, run=null, verify=null, verifyErr='';
  try{
    await FEA_ENGINE.ready();
    /* Baseline: the solid domain, one solve — the reference every claim
     * below is measured against. */
    OPT.simpProgress='Baseline solve — solid domain ('+def.nelx+'×'+def.nely+' C3D8)…'; render();
    var nel=def.nelx*def.nely, xs=new Float64Array(nel);
    for(var e=0;e<nel;e++) xs[e]=1;
    simpApplyPassive(xs, simpPassive(def), def.xmin);
    var dk0=simpBuildDeck(xs, def);
    var r0=await FEA_ENGINE.solveDeck(dk0.inp, dk0.meta);
    baseline={ massG:(def.L*def.H*def.b/1000)*mat.density, maxVonMises:r0.maxVonMises,
      minSafetyFactor:r0.minSafetyFactor, compliance:r0.compliance, tipDeflection:r0.tipDeflection,
      tSolveMs:r0.tSolveMs||0 };
    var hooks={ cancelled:function(){ return OPT.simpCancel; },
      onIter:function(rec){ OPT.simpProgress='Iteration '+rec.iter+'/'+def.maxIter+' — compliance '+fmt(rec.compliance,1)+' N·mm · change '+fmt(rec.change,4)+' · SF '+fmt(rec.minSafetyFactor,2)+' · '+Math.round((Date.now()-t0)/1000)+' s elapsed'; render(); },
      onSolveTimeout:function(){ if(typeof feaCancel==='function') feaCancel(); } };
    run=await simpRun(def, optSimpSolve, hooks);
    OPT.simpProgress='Run '+run.status+' after '+run.iterations+' iterations — thresholding and re-solving the candidate…'; render();
    var bin=simpThreshold(run.x, def, SIMPUI.threshold);
    var tris=simpReconstructMesh(bin, def);
    var st=simpMeshStats(tris);
    try{
      verify=await simpVerifyCandidate(bin, def, optSimpSolve, mat.density);
    }catch(ve){ verifyErr=String(ve&&ve.message||ve); }
    var mfg=simpManufacturability(bin, tris, def, {minWallMm:SIMPUI.minWall});
    var inputs={ domain:{L:def.L,H:def.H,b:def.b}, material:mat.id, loadN:STR.load, nu:STR.nu,
      volfrac:def.volfrac, mesh:def.nelx+'x'+def.nely, penal:def.penal, rmin:def.rmin,
      maxIter:def.maxIter, tol:def.tol, timeBudgetS:SIMPUI.timeBudgetS,
      reqSF:SIMPUI.reqSF, minWallMm:SIMPUI.minWall, threshold:SIMPUI.threshold, seed:SIMPUI.seed,
      keepOuts:def.keepOuts, loadPatch:def.loadPatch };
    var lineage=simpLineage(inputs, {status:run.status, iterations:run.iterations,
      baseline:baseline, verify:verify, verifyErr:verifyErr, manufacturability:mfg});
    OPT.simp={ def:def, inputs:inputs, studyId:lineage.studyId, baseline:baseline, run:run,
      bin:Array.from(bin), tris:tris, stats:st, verify:verify, verifyErr:verifyErr,
      mfg:mfg, lineage:lineage, elapsedMs:Date.now()-t0 };
    var verdict=verify && verify.minSafetyFactor>=SIMPUI.reqSF ? 'PASS (SF '+fmt(verify.minSafetyFactor,2)+' ≥ '+SIMPUI.reqSF+')'
      : verify ? 'FAIL — SF '+fmt(verify.minSafetyFactor,2)+' < required '+SIMPUI.reqSF
      : 'verification solve failed: '+verifyErr;
    logEvent('AnalysisCompleted','Optimise: SIMP bracket — '+run.status+' after '+run.iterations+' iterations, '+
      fmt(baseline.massG,1)+' g → '+fmt(verify?verify.massG:0,1)+' g, SF '+fmt(baseline.minSafetyFactor,2)+' → '+fmt(verify?verify.minSafetyFactor:0,2)+' — '+verdict);
  }catch(err){
    OPT.simpProgress='SIMP run failed: '+String(err&&err.message||err);
    logEvent('AnalysisCompleted','Optimise: SIMP run failed — '+String(err&&err.message||err));
  }
  OPT.simpRunning=false; render();
}
function optCancelSimp(){ OPT.simpCancel=true; OPT.simpProgress='Cancelling after the current solve…'; render(); }

/* Weight-vs-strength trade-off: the same SIMP run at three volume fractions,
 * each re-solved for its factor of safety. Sequential, cancellable. */
async function optRunTrade(){
  if(OPT.tradeRunning || OPT.simpRunning) return;
  var m=S.model; if(!m||!m.dims) return;
  var mat=matById(proj().material);
  OPT.tradeRunning=true; OPT.tradeCancel=false; OPT.trade=null;
  OPT.tradeProgress='Loading solver…'; render();
  var t0=Date.now(), runs=[];
  try{
    await FEA_ENGINE.ready();
    var vfs=[0.35, 0.5, 0.65];
    for(var vi=0; vi<vfs.length; vi++){
      if(OPT.tradeCancel) break;
      var def=optSimpDef(SIMPUI, mat); def.volfrac=vfs[vi]; def.maxIter=25;
      OPT.tradeProgress='Sweep '+ (vi+1) +'/3 — volume fraction '+vfs[vi]+'…'; render();
      var run=await simpRun(def, optSimpSolve, { cancelled:function(){ return OPT.tradeCancel; },
        onSolveTimeout:function(){ if(typeof feaCancel==='function') feaCancel(); } });
      var bin=simpThreshold(run.x, def, SIMPUI.threshold);
      var verify=null, verr='';
      try{ verify=await simpVerifyCandidate(bin, def, optSimpSolve, mat.density); }
      catch(ve){ verr=String(ve&&ve.message||ve); }
      runs.push({ volfrac:vfs[vi], status:run.status, iterations:run.iterations,
        massG:verify?verify.massG:null, minSafetyFactor:verify?verify.minSafetyFactor:null,
        compliance:verify?verify.compliance:null, verifyErr:verr });
      OPT.trade={ runs:runs, elapsedMs:Date.now()-t0 };
      render();
    }
    logEvent('AnalysisCompleted','Optimise: weight-vs-strength sweep — '+runs.map(function(r){ return 'vf '+r.volfrac+': '+fmt(r.massG||0,1)+' g, SF '+fmt(r.minSafetyFactor||0,2); }).join(' · '));
  }catch(err){
    OPT.tradeProgress='Sweep failed: '+String(err&&err.message||err);
  }
  OPT.tradeRunning=false; render();
}
function optCancelTrade(){ OPT.tradeCancel=true; OPT.tradeProgress='Cancelling…'; render(); }

/* ---------- candidate branches: Design handoff, baseline untouched ---------- */
var OPT_BRANCH_SEQ=0;
function optBranchesDurable(){
  var out=[];
  (S.vault||[]).forEach(function(v){ if(v.optBranch) out.push(v.optBranch); });
  return out;
}
function optCreateBranch(){
  var rec=OPT.simp; if(!rec||!rec.verify) return null;
  var m=S.model;
  OPT_BRANCH_SEQ++;
  var id='OPTB-'+OPT_BRANCH_SEQ+'-'+rec.studyId.slice(5);
  var name='Bracket SIMP vf '+SIMPUI.volfrac+' — '+fmt(rec.verify.massG,1)+' g (SF '+fmt(rec.verify.minSafetyFactor,2)+')';
  var branch={ id:id, name:name, createdAt:new Date().toISOString(), source:'PF3DOptimise SIMP',
    parent:{ name:m.name, checksum:m.checksum, editRev:m.editRev||0, dims:m.dims.slice(),
      volumeMm3:m.vol, section:stressModel() },
    objective:{ type:'minimise compliance', volfrac:SIMPUI.volfrac, mesh:rec.def.nelx+'x'+rec.def.nely,
      iterations:rec.run.iterations, status:rec.run.status, converged:rec.run.converged },
    constraints:{ reqSF:SIMPUI.reqSF, minWallMm:SIMPUI.minWall, threshold:SIMPUI.threshold,
      loadN:STR.load, material:proj().material, keepOuts:rec.def.keepOuts, loadPatch:rec.def.loadPatch },
    evidence:{ baseline:rec.baseline, candidate:{ massG:rec.verify.massG, volumeMm3:rec.verify.volumeMm3,
        maxVonMises:rec.verify.maxVonMises, minSafetyFactor:rec.verify.minSafetyFactor,
        compliance:rec.verify.compliance, tSolveMs:rec.verify.tSolveMs },
      history:rec.run.history, manufacturability:rec.mfg, studyId:rec.studyId, seed:SIMPUI.seed },
    blobKey:'opt-branch-'+id, nTris:rec.stats.nTris, volumeMm3:rec.stats.volumeMm3, massG:rec.verify.massG };
  if(typeof modelSaveBlob==='function') modelSaveBlob(branch.blobKey, rec.tris);
  if(typeof vaultRegisterAsset==='function'){
    var va=vaultRegisterAsset(name, 'Optimise candidate',
      { note:'SIMP branch from '+m.name+' (parent rev '+(m.editRev||0)+', '+m.checksum+') — '+fmt(rec.verify.massG,1)+' g, SF '+fmt(rec.verify.minSafetyFactor,2)+' vs required '+SIMPUI.reqSF+'. Baseline untouched.',
        tags:'optimise,simp,branch' });
    if(va&&va.asset){ va.asset.optBranch=branch; }
    branch.vaultId=va&&va.asset? va.asset.id : null;
    branch.vaultRev=va&&va.rev? va.rev.letter : null;
  }
  if(typeof saveLocal==='function') saveLocal();
  OPT.branches.push(branch);
  optAddBranchBody(branch, rec.tris);
  logEvent('GeometryUpdated','Optimise: branch '+id+' created from '+m.name+' — candidate '+fmt(rec.verify.massG,1)+' g, SF '+fmt(rec.verify.minSafetyFactor,2)+', parent revision '+(m.editRev||0)+' untouched'+(branch.vaultId?' · Vault '+branch.vaultId+' rev '+branch.vaultRev:''));
  return branch;
}
function optAddBranchBody(branch, tris){
  if(typeof DSN==='undefined'||!DSN||!DSN.bodies) return;
  DSN.bodies=DSN.bodies.filter(function(b){ return b.id!==('OPT-branch-'+branch.id); });
  var st=simpMeshStats(tris);
  DSN.bodies.push({ id:'OPT-branch-'+branch.id, name:branch.name+' (Optimise branch)',
    file:branch.name, kind:'SIMP candidate branch', note:'Parent: '+branch.parent.name+' rev '+(branch.parent.editRev||0)+' — baseline untouched. Study '+branch.evidence.studyId+'.',
    tris:tris, wires:null, nTris:st.nTris, vol:st.volumeMm3, area:st.areaMm2, mn:st.mn, mx:st.mx,
    closed:true, badEdges:0, openEdges:0, contactEdges:0, nonManifold:0, verts:0,
    on:true, scale:100, profiles:null, depth:0 });
}
function optSendBranchToDesign(){
  var b=optCreateBranch();
  if(!b){ toast('No verified candidate to send — run a SIMP study first.'); return; }
  toast('Branch '+b.id+' created — opening Design. The baseline model is untouched.');
  openApp('design');
}
function optOpenBranch(id){
  var all=OPT.branches.concat(optBranchesDurable()), b=null;
  all.forEach(function(x){ if(x.id===id) b=x; });
  if(!b){ toast('Branch '+id+' not found.'); return; }
  if(typeof modelLoadBlob==='function'){
    modelLoadBlob(b.blobKey).then(function(buf){
      if(!buf){ toast('Branch geometry is no longer in this browser\'s storage — the Vault record (lineage + evidence) is still there.'); return; }
      optAddBranchBody(b, new Float32Array(buf));
      if(typeof DSN!=='undefined'&&DSN) DSN.sel='IB:OPT-branch-'+b.id;
      openApp('design');
    });
  } else { openApp('design'); }
}

/* ---------- rendering ---------- */
function optParetoChart(pts){
  pts=pts.filter(function(p){ return isFinite(p.stiff); });
  if(!pts.length) return '';
  var mMin=Math.min.apply(null,pts.map(function(p){return p.mass;})), mMax=Math.max.apply(null,pts.map(function(p){return p.mass;}));
  var sMin=Math.min.apply(null,pts.map(function(p){return p.stiff;})), sMax=Math.max.apply(null,pts.map(function(p){return p.stiff;}));
  var mPad=(mMax-mMin)*0.15||1, sPad=(sMax-sMin)*0.15||1;
  return '<svg viewBox="0 0 560 300" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Pareto scatter: mass versus stiffness">'
    +'<line x1="55" y1="255" x2="535" y2="255" stroke="#3a3f47"/><line x1="55" y1="255" x2="55" y2="25" stroke="#3a3f47"/>'
    +'<text x="295" y="285" fill="#8b929c" font-size="12" text-anchor="middle">Mass (g) →</text><text x="18" y="140" fill="#8b929c" font-size="12" transform="rotate(-90 18 140)" text-anchor="middle">Stiffness index →</text>'
    + pts.map(function(p){ var cx=55+(p.mass-(mMin-mPad))/((mMax+mPad)-(mMin-mPad))*460, cy=255-(p.stiff-(sMin-sPad))/((sMax+sPad)-(sMin-sPad))*215; return '<circle cx="'+fmt(cx,0)+'" cy="'+fmt(cy,0)+'" r="'+(p.pareto?6:4)+'" fill="'+(p.pareto?'#ff7a1a':'#5a6068')+'" '+(p.pareto?'stroke="#ffb03a" stroke-width="1.5"':'')+'><title>section h ×'+p.hf+' · b ×'+p.bf+' · '+fmt(p.mass,1)+' g · stiffness '+fmt(p.stiff,0)+' · SF '+fmt(p.sf,2)+'</title></circle>'; }).join('')+'</svg>';
}
function optConvergenceChart(history){
  if(!history||history.length<2) return '<p class="small mut">Convergence plot needs at least 2 iterations.</p>';
  var cMin=Math.min.apply(null,history.map(function(h){return h.compliance;})),
      cMax=Math.max.apply(null,history.map(function(h){return h.compliance;}));
  var pad=(cMax-cMin)*0.1||1, w=560, h=220, x0=55, y0=15, x1=535, y1=185;
  var pts=history.map(function(r,i){
    var cx=x0+(history.length===1?0.5:i/(history.length-1))*(x1-x0);
    var cy=y1-(r.compliance-(cMin-pad))/((cMax+pad)-(cMin-pad))*(y1-y0);
    return {x:cx, y:cy, r:r}; });
  var line=pts.map(function(p,i){ return (i?'L':'M')+fmt(p.x,1)+' '+fmt(p.y,1); }).join(' ');
  return '<svg viewBox="0 0 560 220" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Convergence: compliance versus iteration">'
    +'<line x1="55" y1="185" x2="535" y2="185" stroke="#3a3f47"/><line x1="55" y1="185" x2="55" y2="15" stroke="#3a3f47"/>'
    +'<text x="295" y="210" fill="#8b929c" font-size="12" text-anchor="middle">Iteration →</text>'
    +'<text x="18" y="100" fill="#8b929c" font-size="12" transform="rotate(-90 18 100)" text-anchor="middle">Compliance (N·mm) →</text>'
    +'<path d="'+line+'" fill="none" stroke="#ff7a1a" stroke-width="2"/>'
    +pts.map(function(p){ return '<circle cx="'+fmt(p.x,1)+'" cy="'+fmt(p.y,1)+'" r="3.5" fill="#ff7a1a"><title>iter '+p.r.iter+' · compliance '+fmt(p.compliance,2)+' · SF '+fmt(p.r.minSafetyFactor,2)+' · change '+fmt(p.r.change,4)+'</title></circle>'; }).join('')
    +'<text x="535" y="12" fill="#8b929c" font-size="11" text-anchor="end">final '+fmt(history[history.length-1].compliance,1)+' N·mm</text></svg>';
}
function optDensitySVG(x, def){
  var cw=560/def.nelx, ch=200/def.nely;
  var cells='';
  for(var ix=0; ix<def.nelx; ix++) for(var iz=0; iz<def.nely; iz++){
    var v=x[ix*def.nely+iz];
    if(v<0.02) continue;
    var y=(def.nely-1-iz)*ch;
    cells+='<rect x="'+fmt(ix*cw,1)+'" y="'+fmt(y,1)+'" width="'+fmt(cw+0.5,1)+'" height="'+fmt(ch+0.5,1)+'" fill="#ff7a1a" fill-opacity="'+fmt(0.15+0.85*v,2)+'"/>';
  }
  return '<svg viewBox="0 0 560 200" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Optimised density field: orange is material kept"><rect x="0" y="0" width="560" height="200" fill="none"/>'+cells+'</svg><p class="tiny mut">Density field (orange = material kept, blank = removed). Left edge is the fixed wall; load at the bottom-right corner. Two pale circles near the wall are the bolt-hole keep-outs.</p>';
}
function optTradeSVG(trade, baseline){
  if(!trade||!trade.runs.length) return '';
  var pts=[];
  if(baseline) pts.push({mass:baseline.massG, sf:baseline.minSafetyFactor, label:'Solid baseline'});
  trade.runs.forEach(function(r){ if(r.massG!=null) pts.push({mass:r.massG, sf:r.minSafetyFactor, label:'vf '+r.volfrac}); });
  if(pts.length<2) return '';
  var mMin=Math.min.apply(null,pts.map(function(p){return p.mass;})), mMax=Math.max.apply(null,pts.map(function(p){return p.mass;}));
  var sMin=0, sMax=Math.max.apply(null,pts.map(function(p){return p.sf;}))*1.15||1;
  var mPad=(mMax-mMin)*0.15||1;
  var reqY=185-(SIMPUI.reqSF-sMin)/(sMax-sMin)*160;
  return '<svg viewBox="0 0 560 220" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Weight versus strength trade-off: mass versus factor of safety">'
    +'<line x1="55" y1="185" x2="535" y2="185" stroke="#3a3f47"/><line x1="55" y1="185" x2="55" y2="25" stroke="#3a3f47"/>'
    +'<text x="295" y="210" fill="#8b929c" font-size="12" text-anchor="middle">Mass (g) →</text><text x="18" y="105" fill="#8b929c" font-size="12" transform="rotate(-90 18 105)" text-anchor="middle">Factor of safety →</text>'
    +'<line x1="55" y1="'+fmt(reqY,1)+'" x2="535" y2="'+fmt(reqY,1)+'" stroke="#ff5f57" stroke-dasharray="5 4"/><text x="530" y="'+fmt(reqY-5,1)+'" fill="#ff5f57" font-size="11" text-anchor="end">required SF '+SIMPUI.reqSF+'</text>'
    +pts.map(function(p){ var cx=55+(p.mass-(mMin-mPad))/((mMax+mPad)-(mMin-mPad))*460, cy=185-(p.sf-sMin)/(sMax-sMin)*160;
      return '<circle cx="'+fmt(cx,1)+'" cy="'+fmt(cy,1)+'" r="6" fill="#ff7a1a"><title>'+esc(p.label)+' · '+fmt(p.mass,1)+' g · SF '+fmt(p.sf,2)+'</title></circle><text x="'+fmt(cx+9,1)+'" y="'+fmt(cy+4,1)+'" fill="#8b929c" font-size="11">'+esc(p.label)+'</text>'; }).join('')+'</svg>';
}
RENDER.optimise=function(app){
  var rail=[{title:'PF3DOptimise',items:[{id:'study',label:'Parameter study'},{id:'pareto',label:'Pareto front'},{id:'topology',label:'Topology (SIMP)'},{id:'candidates',label:'Candidates'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DOptimise','run a study or a topology optimisation on it')+'</div>';
    insp=inspSection('Study','<p class="small mut">No model loaded — Optimise needs the shared model, the project material and Stress\'s solver.</p>'+modelUploadBtn());
    return wsFrame(app, rail, center, insp); }
  var mat=matById(proj().material), sm=stressModel();
  var step=S.step.optimise||'study';
  if(step==='study'){
    var chart=optParetoChart(OPT.pts);
    var statusLine=OPT.studyRunning
      ? '<p class="small">'+esc(OPT.studyProgress||'Running…')+'</p><div class="row" style="margin-top:8px"><button class="small" onclick="optCancelStudy()">Cancel</button></div>'
      : OPT.ran
      ? '<p class="small ok">'+OPT.pts.length+' points — each one a real CalculiX solveBeam (coarse mesh) at '+STR.load+' N. Papaya points = Pareto-optimal (no lighter-and-stiffer rival).</p>'
      : '<p class="small mut">Not run yet. The study solves '+OPT_STUDY_HFS.length*OPT_STUDY_BFS.length+' sections through Stress\'s FEA solver (solveBeam, coarse mesh, ~1 s each — about 35 s total), so every response is a solver result, not a closed-form estimate. Change the load in PF3DStress and re-run: the safety factors move with it.</p>';
    center='<h2 style="font-size:17px;margin-bottom:8px">Parameter study — '+esc(S.model.name)+'</h2><p class="small mut">Variables: the beam section Stress actually uses — section height ×0.75–1.4 and width ×0.85–1.3 on the measured section ('+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm, span '+fmt(sm.span,1)+' mm). Wall thickness is not a variable: an uploaded mesh has no measured wall feature, so the study varies the section instead of pretending otherwise. Mass scales the loaded model\'s measured mass by the section-area ratio — a study estimate, not a re-mesh.</p>'
      +chart+statusLine
      +'<div class="row" style="margin-top:10px"><button class="primary" onclick="optRunStudy()"'+(OPT.studyRunning?' disabled':'')+'>'+(OPT.ran?'Re-run study':'Run study')+'</button><span class="small mut">24 FEA solves · progress shown · cancellable</span></div>';
    var bestSF=OPT.pts.filter(function(p){return p.pareto;}).slice().sort(function(a,b){return b.sf-a.sf;})[0];
    insp=inspSection('Sensitivity','<p class="small">Section height dominates stiffness (I ∝ b·h³). '+(bestSF? 'Strongest Pareto point: h ×'+bestSF.hf+', b ×'+bestSF.bf+' → SF '+fmt(bestSF.sf,2)+' at '+STR.load+' N, '+fmt(bestSF.mass,1)+' g. Applying it (Pareto step) writes a section override into the shared model — Stress reads it immediately.':'Run the study to see the sensitivity.')+'</p>')
      +inspSection('Method','<p class="small mut">Each point is FEA_ENGINE.solveBeam on the section at '+STR.load+' N ('+mat.name+'). No closed-form beam maths is used for the study responses — the analytic beam check survives only as Stress\'s theory reference for its benchmark.</p>')
      +inspSection('Scope','<p class="small mut">Parameter studies + sensitivity here; full topology optimisation is on the Topology step.</p>');
  }
  else if(step==='pareto'){
    var par=OPT.pts.filter(function(p){return p.pareto;});
    center='<h2 style="font-size:17px;margin-bottom:8px">Pareto front — '+esc(S.model.name)+'</h2>'
      +(OPT.pts.length
        ? '<table><thead><tr><th>Section h ×</th><th>Section b ×</th><th>Mass g (est.)</th><th>Stiffness</th><th>Safety factor</th><th></th></tr></thead><tbody>'+par.map(function(p,i){ return '<tr><td class="mono">'+p.hf+'</td><td class="mono">'+p.bf+'</td><td class="mono">'+fmt(p.mass,1)+'</td><td class="mono">'+(isFinite(p.stiff)?fmt(p.stiff,0):'—')+'</td><td class="mono">'+fmt(p.sf,2)+'</td><td><button class="small" onclick="optApply('+i+')">Apply section h ×'+p.hf+' · b ×'+p.bf+'</button></td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Applying a Pareto point writes a section override into the shared model (S.model.section) and emits a GeometryUpdated event — PF3DStress reads the new section at once, and downstream results go stale until re-run.</p>'
        : '<p class="small mut">No study yet — run the parameter study first.</p><div class="row"><button class="primary" onclick="S.step.optimise=\'study\';render()">Go to Parameter study</button></div>');
    insp=inspSection('Reading the front','<p class="small mut">Every point on the front is a legitimate trade-off; the app presents them, the engineer chooses. There is no single “optimum” without a stated objective weighting.</p>');
  }
  else if(step==='topology'){
    var estDef=optSimpDef(SIMPUI, mat), estS=optSimpEstSeconds(estDef);
    var runHtml='';
    if(OPT.simpRunning){
      runHtml='<p class="small">'+esc(OPT.simpProgress||'Running…')+'</p><div class="row" style="margin-top:8px"><button class="small" onclick="optCancelSimp()">Cancel (stops after the current solve)</button></div>';
    } else if(OPT.simp){
      var r=OPT.simp, v=r.verify;
      var verdict=v
        ? (v.minSafetyFactor>=SIMPUI.reqSF
          ? '<span class="ok">PASS — SF '+fmt(v.minSafetyFactor,2)+' ≥ required '+SIMPUI.reqSF+'</span>'
          : '<span class="bad">FAIL — SF '+fmt(v.minSafetyFactor,2)+' &lt; required '+SIMPUI.reqSF+' — raise the volume fraction or the section and re-run</span>')
        : '<span class="bad">Verification solve failed: '+esc(r.verifyErr||'unknown error')+'</span>';
      runHtml='<h3 style="margin-top:14px">Result — '+esc(r.run.status)+' after '+r.run.iterations+' iterations ('+Math.round(r.elapsedMs/1000)+' s)</h3>'
        +'<table><thead><tr><th></th><th>Mass</th><th>Max von Mises</th><th>Factor of safety</th><th>Compliance</th></tr></thead><tbody>'
        +'<tr><td><b>Solid baseline</b></td><td class="mono">'+fmt(r.baseline.massG,1)+' g</td><td class="mono">'+fmt(r.baseline.maxVonMises,1)+' MPa</td><td class="mono">'+fmt(r.baseline.minSafetyFactor,2)+'</td><td class="mono">'+fmt(r.baseline.compliance,1)+' N·mm</td></tr>'
        +(v? '<tr><td><b>Optimised candidate</b></td><td class="mono">'+fmt(v.massG,1)+' g ('+fmt(100*(1-v.massG/r.baseline.massG),0)+'% lighter)</td><td class="mono">'+fmt(v.maxVonMises,1)+' MPa</td><td class="mono">'+fmt(v.minSafetyFactor,2)+'</td><td class="mono">'+fmt(v.compliance,1)+' N·mm</td></tr>':'')
        +'</tbody></table><p class="small" style="margin-top:6px">Verdict: '+verdict+'</p>'
        +optDensitySVG(r.run.x, r.def)
        +'<h3 style="margin-top:14px">Convergence — objective vs iteration</h3>'+optConvergenceChart(r.run.history)
        +'<h3 style="margin-top:14px">Manufacturability</h3><table><tbody>'
        +'<tr><td><b>Minimum wall</b></td><td class="mono">'+fmt(r.mfg.minWall.valueMm,2)+' mm (required ≥ '+fmt(r.mfg.minWall.reqMm,1)+' mm)</td><td>'+(r.mfg.minWall.pass?'<span class="ok">Pass</span>':'<span class="bad">Violation</span>')+'</td></tr>'
        +'<tr><td><b>Overhang, printed flat</b></td><td class="mono">'+fmt(r.mfg.overhangFlat.areaMm2,1)+' mm² ('+fmt(r.mfg.overhangFlat.pct,1)+'% of surface)</td><td>'+(r.mfg.overhangFlat.areaMm2===0?'<span class="ok">Pass</span>':'<span class="warn">See violations</span>')+'</td></tr>'
        +'<tr><td><b>Overhang, printed upright</b></td><td class="mono">'+fmt(r.mfg.overhangUpright.areaMm2,1)+' mm² ('+fmt(r.mfg.overhangUpright.pct,1)+'% of surface)</td><td>'+(r.mfg.overhangUpright.areaMm2===0?'<span class="ok">Pass</span>':'<span class="warn">See violations</span>')+'</td></tr>'
        +'</tbody></table>'
        +(r.mfg.violations.length
          ? '<p class="small" style="margin-top:6px"><b>Violations listed (not honoured):</b></p><ul class="small" style="line-height:1.6;padding-left:18px">'+r.mfg.violations.map(function(vi){ return '<li><b>'+esc(vi.check)+':</b> '+esc(vi.text)+' Measured '+esc(vi.measured)+'; limit '+esc(vi.limit)+'.</li>'; }).join('')+'</ul>'
          : '<p class="small ok" style="margin-top:6px">No manufacturability violations at the stated limits.</p>')
        +'<p class="small mut" style="margin-top:6px">CNC machining access and Mold constraints are not checked by this build — they are listed as not yet honoured, not assumed. Print\'s own orientation/support check in PF3DPrint remains the sign-off before a job is released.</p>'
        +'<h3 style="margin-top:14px">Weight vs strength</h3>'
        +(OPT.trade&&OPT.trade.runs.length? optTradeSVG(OPT.trade, r.baseline)+'<table style="margin-top:6px"><tbody>'+OPT.trade.runs.map(function(tr){ return '<tr><td class="mono">vf '+tr.volfrac+'</td><td class="mono">'+(tr.massG!=null?fmt(tr.massG,1)+' g':'—')+'</td><td class="mono">'+(tr.minSafetyFactor!=null?'SF '+fmt(tr.minSafetyFactor,2):esc(tr.verifyErr||tr.status))+'</td><td class="mono">'+tr.iterations+' iters · '+esc(tr.status)+'</td></tr>'; }).join('')+'</tbody></table>'
          : '<p class="small mut">No sweep yet — run it below to see the weight-vs-strength trade-off at volume fractions 0.35 / 0.5 / 0.65.</p>')
        +(OPT.tradeRunning? '<p class="small">'+esc(OPT.tradeProgress||'Running…')+'</p><div class="row"><button class="small" onclick="optCancelTrade()">Cancel sweep</button></div>'
          : '<div class="row" style="margin-top:8px"><button onclick="optRunTrade()"'+(OPT.simpRunning?' disabled':'')+'>Run weight-vs-strength sweep</button><span class="small mut">3 SIMP runs · ~'+(estS*3)+' s · cancellable</span></div>')
        +'<h3 style="margin-top:14px">Lineage (reproducibility)</h3><dl class="kv"><dt>Study ID</dt><dd class="mono">'+esc(r.studyId)+'</dd><dt>Seed</dt><dd class="mono">'+SIMPUI.seed+' (SIMP is deterministic — no random numbers are used; the seed is recorded only)</dd><dt>Inputs</dt><dd class="mono small">'+esc(JSON.stringify(r.inputs))+'</dd><dt>Volume fraction achieved</dt><dd class="mono">'+fmt(r.run.history.length?r.run.history[r.run.history.length-1].volfrac:0,3)+'</dd></dl>'
        +'<div class="row" style="margin-top:10px"><button class="primary" onclick="optSendBranchToDesign()"'+(v?'':' disabled')+'>Send candidate to Design as new branch</button><span class="small mut">Baseline untouched — the candidate arrives as a new branch with this evidence attached.</span></div>';
    } else if(OPT.simpProgress){
      runHtml='<p class="small">'+esc(OPT.simpProgress)+'</p>';
    }
    center='<h2 style="font-size:17px;margin-bottom:8px">Topology optimisation (SIMP) — '+esc(S.model.name)+'</h2>'
      +'<p class="small mut">SIMP density method on the Stress solver: the domain is a cantilever plate (length × height × thickness) meshed with one layer of C3D8 hexes; every iteration builds a CalculiX deck from the density field and solves it through FEA_ENGINE.solveDeck. Sensitivities come from the solver\'s own per-element strain-energy densities — nothing is re-derived in JS and no beam maths is used. 2D only in this build; a full 3D SIMP is a later phase.</p>'
      +'<div class="card" style="margin-top:10px"><h3 style="margin-top:0">Bracket study — setup</h3>'
      +'<div class="row"><div class="field"><label>Length L (mm)</label><input type="number" min="20" max="500" value="'+SIMPUI.L+'" onchange="SIMPUI.L=Math.max(20,Number(this.value)||100);render()"></div>'
      +'<div class="field"><label>Height H (mm)</label><input type="number" min="10" max="300" value="'+SIMPUI.H+'" onchange="SIMPUI.H=Math.max(10,Number(this.value)||50);render()"></div>'
      +'<div class="field"><label>Thickness b (mm)</label><input type="number" min="2" max="100" value="'+SIMPUI.b+'" onchange="SIMPUI.b=Math.max(2,Number(this.value)||10);render()"></div></div>'
      +'<div class="row"><div class="field"><label>Volume fraction</label><input type="number" min="0.2" max="0.8" step="0.05" value="'+SIMPUI.volfrac+'" onchange="SIMPUI.volfrac=Math.min(0.8,Math.max(0.2,Number(this.value)||0.5));render()"></div>'
      +'<div class="field"><label>Mesh (elements)</label><select onchange="SIMPUI.mesh=this.value;render()"><option value="32x16"'+(SIMPUI.mesh==='32x16'?' selected':'')+'>32 × 16 — coarse, fast</option><option value="48x24"'+(SIMPUI.mesh==='48x24'?' selected':'')+'>48 × 24 — default</option><option value="64x32"'+(SIMPUI.mesh==='64x32'?' selected':'')+'>64 × 32 — fine, slower</option></select></div>'
      +'<div class="field"><label>Max iterations</label><input type="number" min="5" max="100" value="'+SIMPUI.maxIter+'" onchange="SIMPUI.maxIter=Math.min(100,Math.max(5,Number(this.value)||40));render()"></div></div>'
      +'<div class="row"><div class="field"><label>Time budget (s)</label><input type="number" min="30" max="1200" value="'+SIMPUI.timeBudgetS+'" onchange="SIMPUI.timeBudgetS=Math.min(1200,Math.max(30,Number(this.value)||300));render()"></div>'
      +'<div class="field"><label>Required factor of safety</label><input type="number" min="1" max="5" step="0.5" value="'+SIMPUI.reqSF+'" onchange="SIMPUI.reqSF=Math.min(5,Math.max(1,Number(this.value)||2));render()"></div>'
      +'<div class="field"><label>Min wall (mm)</label><input type="number" min="0.4" max="5" step="0.2" value="'+SIMPUI.minWall+'" onchange="SIMPUI.minWall=Math.min(5,Math.max(0.4,Number(this.value)||1.2));render()"></div></div>'
      +'<p class="small mut">Load '+STR.load+' N down at the tip bottom corner · fixed at the wall (x = 0) · two bolt-hole keep-outs (r 6 mm) near the wall · material '+esc(mat.name)+' (E '+fmt(mat.modulus*1000,0)+' MPa, yield '+mat.yield+' MPa). Load patch and keep-outs scale with L and H.</p>'
      +'<p class="small"><b>Resource budget:</b> '+estDef.nelx+'×'+estDef.nely+' = '+fmt(estDef.nelx*estDef.nely,0)+' C3D8 elements, up to '+SIMPUI.maxIter+' iterations, '+SIMPUI.timeBudgetS+' s wall-clock cap — estimated run ≈ '+estS+' s (one CalculiX solve per iteration, ~'+(estDef.nelx*estDef.nely<=600?'1.6':estDef.nelx*estDef.nely<=1500?'2':'3.5')+' s each, measured). The run stops at the budget and reports the partial result; it never hangs. Cancel any time — it stops after the current solve.</p>'
      +'<div class="row"><button class="primary" onclick="optRunSimp()"'+(OPT.simpRunning?' disabled':'')+'>Run SIMP optimisation</button><button onclick="SIMPUI.L=100;SIMPUI.H=50;SIMPUI.b=10;SIMPUI.volfrac=0.5;SIMPUI.mesh=\'48x24\';SIMPUI.maxIter=40;SIMPUI.timeBudgetS=300;SIMPUI.reqSF=2;SIMPUI.minWall=1.2;render()">Reset to the acceptance bracket</button></div></div>'
      +runHtml;
    insp=inspSection('How it works','<p class="small">Density filter (radius '+SIMP_DEF.rmin+' elements) stops checkerboarding; the OC update enforces the volume fraction; convergence is max density change &lt; '+SIMP_DEF.tol+'. Densities are binned into '+SIMP_DEF.bins+' materials per deck so the solver sees a graded structure.</p>')
      +inspSection('Honest limits','<p class="small mut">2D SIMP (one hex layer, extruded) — not full 3D. The candidate is a stepped voxel solid: Design receives real triangles, but a smoothed / re-modelled solid is a later phase. The verification solve re-uses the raw clamped-face max stress, which is conservative (see Stress assumptions).</p>');
  }
  else if(step==='candidates'){
    var brs=OPT.branches.concat(optBranchesDurable().filter(function(b){ return !OPT.branches.some(function(x){ return x.id===b.id; }); }));
    center='<h2 style="font-size:17px;margin-bottom:8px">Candidates — SIMP branches</h2>'
      +(brs.length
        ? '<table><thead><tr><th>Branch</th><th>Parent</th><th>Mass</th><th>SF (req.)</th><th>Status</th><th></th></tr></thead><tbody>'+brs.map(function(b){ return '<tr><td><b>'+esc(b.name)+'</b><div class="tiny mut mono">'+esc(b.id)+' · study '+esc(b.evidence.studyId)+'</div></td><td class="mono">'+esc(b.parent.name)+' rev '+(b.parent.editRev||0)+'</td><td class="mono">'+fmt(b.massG,1)+' g</td><td class="mono">'+fmt(b.evidence.candidate.minSafetyFactor,2)+' ('+b.constraints.reqSF+')</td><td class="mono">'+esc(b.objective.status)+(b.objective.converged?' · converged':'')+'</td><td><button class="small" onclick="optOpenBranch(\''+esc(b.id)+'\')">Open in Design</button></td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Branches are stored as Vault assets (lineage + evidence) with the candidate mesh as a stored blob. Opening one adds it to Design as a new body — the baseline shared model is never edited.</p>'
        : '<p class="small mut">No candidates yet — run a SIMP optimisation on the Topology step and send the candidate to Design as a new branch.</p>');
    insp=inspSection('Lineage','<p class="small mut">Every branch records its parent revision, objective, constraints and analysis evidence, plus the study ID and seed that reproduce it. Same inputs + seed reproduce the same candidate — SIMP uses no random numbers.</p>');
  }
  return wsFrame(app, rail, center, insp);
};
function optApply(i){ var par=OPT.pts.filter(function(p){return p.pareto;}); var p=par[i]; if(!p||!S.model) return; var sm=stressModel(); if(!sm) return;
  S.model.section={span:sm.span, b:sm.b*p.bf, h:sm.h*p.hf}; S.model.editRev=(S.model.editRev||0)+1;
  if(typeof STR!=='undefined') STR.stale=true;
  saveLocal(); logEvent('GeometryUpdated','Optimise: section override applied — b '+fmt(S.model.section.b,1)+' mm · h '+fmt(S.model.section.h,1)+' mm (Pareto point h ×'+p.hf+', b ×'+p.bf+', SF '+fmt(p.sf,2)+')');
  toast('Section override applied to the shared model — open PF3DStress and it uses the new section.'); openApp('stress'); }
