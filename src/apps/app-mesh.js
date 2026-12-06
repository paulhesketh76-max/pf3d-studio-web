/* ================= PFMesh =================
   Mesh engine UI (gap 7): QEM decimation, voxel→QEM remesh, heal, winding,
   hole fill and mesh Booleans, all through src/core/geometry-mesh.js
   (window.MESH_ENGINE). Every edit replaces the shared model's triangles
   via modelSetTris() and fires GeometryUpdated — the source file is never
   edited. No smoothing in this build: Laplacian smoothing was measured
   destructive on CAD meshes (spike 2.5) and is not wired to any control.
   No quad output (triangles only, v1); no adaptive remesh (unproven). */
var MSH={decimate:50, remeshRes:96, remeshKeep:50, boolOp:'union', boolName:'', boolTris:null, lastOp:'', lastHeal:'', _validityKey:'', _validity:null, _meshoptState:'idle', _meshoptError:''};
function meshDegenerateCount(tris){ if(!tris) return 0; var n=0;
  for(var i=0;i<tris.length;i+=9){ var ax=tris[i],ay=tris[i+1],az=tris[i+2], bx=tris[i+3],by=tris[i+4],bz=tris[i+5], cx=tris[i+6],cy=tris[i+7],cz=tris[i+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12) n++; }
  return n; }
/* Strict engine validity, cached per model revision (analyze is O(n) —
   ~2 s at the 600k-triangle viewport cap, so never re-run it per render).
   Falls back to the legacy S.model.closed flag only when the engine is
   unavailable, and says so. */
function meshValidityCached(){ var m=S.model; if(!m||!m.tris) return null;
  var key=(m.checksum||'model')+'-e'+(m.editRev||0)+'-'+m.nTris;
  if(MSH._validityKey===key && MSH._validity) return MSH._validity;
  var v;
  if(typeof MESH_ENGINE!=='undefined' && MESH_ENGINE.meshValidity) v=MESH_ENGINE.meshValidity(m.tris);
  else v={valid:false, reason:'mesh engine not loaded', engine:false};
  if(!v.engine){ v.fallbackClosed=m.closed; v.fallbackNote='Engine verdict unavailable — showing the legacy closed flag (boundary edges only).'; v.reasons=[v.reason||'engine unavailable']; }
  MSH._validityKey=key; MSH._validity=v; return v; }
function meshMeshoptReady(){ return (typeof MESH_MESHOPT!=='undefined' && MESH_MESHOPT) || (typeof window!=='undefined' && window.MeshoptSimplifier); }
/* Kick off the lazy meshoptimizer load (vendored separate file
   src/vendor/meshoptimizer.js, NOT inlined into index.html). Fire once
   per session; the op buttons re-check readiness on click. */
function meshEnsureMeshopt(){ if(meshMeshoptReady()){ MSH._meshoptState='ready'; return; }
  if(MSH._meshoptState==='loading'||MSH._meshoptState==='ready') return;
  if(typeof meshMeshoptInit!=='function'){ MSH._meshoptState='failed'; MSH._meshoptError='mesh engine not loaded'; return; }
  MSH._meshoptState='loading';
  meshMeshoptInit().then(function(){ MSH._meshoptState='ready'; }).catch(function(e){ MSH._meshoptState='failed'; MSH._meshoptError=String((e&&e.message)||e); }); }
function meshWithMeshopt(fn){ var mo=meshMeshoptReady();
  if(mo){ fn(mo); return; }
  toast('Loading meshoptimizer…');
  if(typeof meshMeshoptInit!=='function'){ toast('Mesh engine not loaded — meshoptimizer unavailable.'); return; }
  MSH._meshoptState='loading';
  meshMeshoptInit().then(function(m2){ MSH._meshoptState='ready'; fn(m2); }).catch(function(e){ MSH._meshoptState='failed'; MSH._meshoptError=String((e&&e.message)||e); toast('meshoptimizer failed to load: '+MSH._meshoptError); }); }
/* Hausdorff + volume error of an op vs the pre-op mesh (the numbers the
   gap-7 acceptance criteria are judged by). Skipped above 120k triangles:
   the sampler is O(samples x tris) and would stall the UI thread there —
   use Inspect for deviation on very large meshes. */
function meshOpReport(beforeTris, afterTris, label){ var txt=label+' — '+(afterTris.length/9).toLocaleString()+' tris';
  if(beforeTris.length/9<=120000 && typeof MESH_ENGINE!=='undefined'){
    try{ var h=MESH_ENGINE.hausdorffApprox(beforeTris, afterTris, 600);
      var mb=MESH_ENGINE.measureSoup(beforeTris), ma=MESH_ENGINE.measureSoup(afterTris);
      var ve=mb.vol? ((ma.vol-mb.vol)/mb.vol*100):0;
      txt+=' · Hausdorff mean '+fmt(h.mean,3)+' mm, p95 '+fmt(h.p95,3)+', max '+fmt(h.max,3)+' · volume '+(ve>=0?'+':'')+fmt(ve,2)+'%';
    }catch(e){ txt+=' (error measurement unavailable: '+((e&&e.message)||e)+')'; } }
  else txt+=' (error measurement skipped — mesh over 120k triangles)';
  MSH.lastOp=txt; return txt; }
function meshDecimateRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var target=Math.max(24, Math.round(m.nTris*MSH.decimate/100));
  var before=m.tris;
  meshWithMeshopt(function(meshopt){ var t0=Date.now(), r;
    try{ r=MESH_ENGINE.qemSimplify(before, target, meshopt, {targetError:0.01}); }
    catch(e){ toast('QEM decimation failed: '+((e&&e.message)||e)); return; }
    if(!r.tris || r.tris.length>=before.length){ toast('Decimation made no change at this setting — the model is already coarser than the target.'); return; }
    var rep=meshOpReport(before, r.tris, 'QEM decimation to '+MSH.decimate+'% ('+Math.round(Date.now()-t0)+' ms)');
    modelSetTris(r.tris, 'QEM decimation to '+MSH.decimate+'%');
    logEvent('GeometryUpdated','Mesh: '+rep);
    toast('Decimated to '+(r.tris.length/9).toLocaleString()+' triangles by QEM (target '+target.toLocaleString()+') — written back as a new revision of the shared model.');
    render(); }); }
/* A/B fallback for one version (spike section 4): the old vertex-clustering
   decimator, kept so its error can still be compared against QEM. Delete
   after the comparison is no longer needed — QEM is the quality path. */
function meshDecimateClusterOld(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var target=Math.max(24, Math.round(m.nTris*MSH.decimate/100));
  var before=m.tris;
  var t=before, mn=m.mn, mx=m.mx, dx=(mx[0]-mn[0])||1, dy=(mx[1]-mn[1])||1, dz=(mx[2]-mn[2])||1;
  function cluster(div){ var rep={};
    function repOf(x,y,z){ var k=Math.floor((x-mn[0])/dx*div)+','+Math.floor((y-mn[1])/dy*div)+','+Math.floor((z-mn[2])/dz*div); if(!(k in rep)) rep[k]=[x,y,z]; return rep[k]; }
    var out=[];
    for(var i=0;i<t.length;i+=9){ var a=repOf(t[i],t[i+1],t[i+2]), b=repOf(t[i+3],t[i+4],t[i+5]), c=repOf(t[i+6],t[i+7],t[i+8]);
      if(a===b||b===c||a===c) continue;
      out.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]); }
    return out; }
  var div=16, out=cluster(div), guard=0;
  while(out.length/9>target*1.5 && div>3 && guard++<8){ div=Math.max(3, Math.floor(div*0.7)); out=cluster(div); }
  guard=0;
  while(out.length/9<target*0.55 && div<1024 && guard++<8){ div=Math.ceil(div*1.45); out=cluster(div); }
  if(out.length>=t.length){ toast('Decimation made no change at this setting — the model is already coarser than the target.'); return; }
  var after=new Float32Array(out);
  var rep=meshOpReport(before, after, 'Vertex-clustering decimation to '+MSH.decimate+'% (legacy A/B path)');
  modelSetTris(after, 'decimated by vertex clustering (legacy A/B)');
  logEvent('GeometryUpdated','Mesh: '+rep);
  toast('Decimated to '+(out.length/9).toLocaleString()+' triangles (vertex clustering, legacy A/B path) — written back as a new revision of the shared model.');
  render(); }
function meshRemeshRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var target=Math.max(24, Math.round(m.nTris*MSH.remeshKeep/100));
  var before=m.tris, res=MSH.remeshRes;
  meshWithMeshopt(function(meshopt){ var t0=Date.now(), r;
    try{ r=MESH_ENGINE.meshRemeshPipeline(before, res, target, meshopt); }
    catch(e){ toast('Remesh failed: '+((e&&e.message)||e)); return; }
    var rep=meshOpReport(before, r.tris, 'Remesh voxel '+res+' → QEM '+MSH.remeshKeep+'% ('+Math.round(Date.now()-t0)+' ms)');
    modelSetTris(r.tris, 'remeshed (voxel '+res+' → QEM '+MSH.remeshKeep+'%)');
    logEvent('GeometryUpdated','Mesh: '+rep+' · voxel stage '+r.voxelTris.toLocaleString()+' tris');
    toast('Remeshed: voxel '+res+' → QEM to '+(r.tris.length/9).toLocaleString()+' triangles — written back as a new revision.');
    render(); }); }
function meshHealRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var before=m.tris, t0=Date.now(), h;
  try{ h=MESH_ENGINE.heal(before); }catch(e){ toast('Heal failed: '+((e&&e.message)||e)); return; }
  var verdict=h.after.watertight?'watertight after heal':'STILL INVALID after heal: '+(h.after.boundaryEdges||0)+' boundary, '+(h.after.nonManifoldEdges||0)+' non-manifold, '+(h.after.inconsistentEdges||0)+' inconsistent-winding, '+(h.after.degenerate||0)+' degenerate';
  MSH.lastHeal=(h.steps.length? h.steps.join('; ') : 'No defects found — mesh already validates clean.')+' · '+verdict+' · '+Math.round(Date.now()-t0)+' ms';
  if(!h.steps.length){ toast('No defects found — the mesh already validates clean.'); render(); return; }
  modelSetTris(h.tris, 'mesh heal ('+h.steps.length+' step'+(h.steps.length===1?'':'s')+')');
  logEvent('GeometryUpdated','Mesh heal: '+MSH.lastHeal);
  toast('Heal complete — '+MSH.lastHeal);
  render(); }
/* Back-compat name: the old degenerate-only button now runs the full heal
   (degenerate removal is its first step). Repair keeps its own silent
   degenerate-only path in app-repair.js. */
function meshRemoveDegenerate(){ meshHealRun(); }
function meshUnifyWindingRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var idx=MESH_ENGINE.soupToIndexed(m.tris);
  var uw=MESH_ENGINE.unifyWinding(idx.positions, idx.indices);
  if(!uw.flipped){ toast('Winding is already consistent — nothing to unify.'); return; }
  var soup=MESH_ENGINE.indexedToSoup(idx.positions, uw.indices);
  modelSetTris(soup, 'winding unification ('+uw.flipped+' triangle(s) re-oriented)');
  logEvent('GeometryUpdated','Mesh: winding unification re-oriented '+uw.flipped+' triangle(s)');
  toast('Unified winding — re-oriented '+uw.flipped.toLocaleString()+' triangle(s).'); render(); }
function meshFillHolesRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var a=MESH_ENGINE.analyze(m.tris);
  if(!a._loops.length){ toast('No boundary loops — nothing to fill.'); return; }
  var idx=MESH_ENGINE.soupToIndexed(m.tris);
  var fill=MESH_ENGINE.fillBoundaryLoops(idx.positions, idx.indices, a._loops);
  if(!fill.filled){ toast('Could not fill any of the '+a._loops.length+' boundary loop(s) — non-simple or non-triangulable loops are reported, never silently approximated.'); return; }
  var soup=MESH_ENGINE.indexedToSoup(idx.positions, fill.indices);
  modelSetTris(soup, 'filled '+fill.filled+' boundary loop(s)');
  logEvent('GeometryUpdated','Mesh: filled '+fill.filled+' boundary loop(s)'+(fill.skipped? ', '+fill.skipped+' loop(s) left open (non-triangulable)':'')+' · max loop non-planarity '+fmt(fill.maxDeviation,3)+' mm');
  toast('Filled '+fill.filled+' boundary loop(s)'+(fill.skipped?' — '+fill.skipped+' loop(s) could not be filled and were left open':'')+'.'); render(); }
function meshBoolFilePicked(input){ var f=input && input.files && input.files[0]; if(!f) return;
  var name=f.name.toLowerCase();
  var rd=new FileReader();
  rd.onload=function(){ try{
    var res;
    if(/\.stl$/.test(name)) res=parseSTLBuf(rd.result);
    else if(/\.obj$/.test(name)) res=parseOBJTxt(new TextDecoder().decode(rd.result));
    else if(/\.ply$/.test(name)) res=parsePLYBuf(rd.result);
    else { toast('Boolean operand must be STL, OBJ or PLY.'); return; }
    if(!res.tris || !res.tris.length) throw new Error('no triangles parsed');
    MSH.boolTris=res.tris; MSH.boolName=f.name;
    toast('Boolean operand loaded: '+f.name+' — '+(res.tris.length/9).toLocaleString()+' triangles ('+res.kind+').');
    render();
  }catch(e){ toast('Could not parse '+f.name+' as a Boolean operand: '+((e&&e.message)||e)); } };
  rd.onerror=function(){ toast('Could not read '+f.name+'.'); };
  rd.readAsArrayBuffer(f); }
function meshBooleanRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  if(!MSH.boolTris){ toast('Load a second solid first (STL / OBJ / PLY) — the Boolean runs the loaded model '+MSH.boolOp+' that solid.'); return; }
  var before=m.tris, op=MSH.boolOp, bname=MSH.boolName;
  Promise.resolve(typeof meshManifoldInit==='function'? meshManifoldInit() : null).then(function(mod){
    if(!mod){ toast('manifold-3d engine failed to load — Boolean unavailable.'); return; }
    var r;
    try{ r=MESH_ENGINE.manifoldBoolean(mod, op, before, MSH.boolTris); }
    catch(e){ toast('Boolean failed: '+((e&&e.message)||e)); return; }
    if(r.error){ toast('Boolean '+op+' failed: '+r.error); return; }
    var v=MESH_ENGINE.meshValidity(r.tris);
    modelSetTris(r.tris, 'mesh Boolean '+op+' with '+bname);
    logEvent('GeometryUpdated','Mesh Boolean '+op+' vs '+bname+': '+(r.nTris||r.tris.length/9).toLocaleString()+' tris, volume '+fmt(r.volume/1000,2)+' cm³ · result '+(v.valid?'watertight (engine verdict)':'INVALID: '+v.reasons.join('; ')));
    toast('Boolean '+op+' complete — '+(r.nTris||r.tris.length/9).toLocaleString()+' triangles, volume '+fmt(r.volume/1000,2)+' cm³ · '+(v.valid?'result validates watertight.':'WARNING: result is NOT watertight — '+v.reasons.join('; ')));
    render();
  }); }
VP_BUILD.mesh=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; var g=modelGroup(0xb9bec6); if(S.step.mesh==='wire') g.traverse(function(o){ if(o.isMesh) o.material.wireframe=true; }); vp.scene.add(g); };
RENDER.mesh=function(app){
  var step=S.step.mesh, hasM=modelLoaded(), m=S.model;
  var rail=[{title:'PFMesh',items:[{id:'inspect',label:'Inspect topology'},{id:'wire',label:'Wireframe'},{id:'optimise',label:'Optimise'}]}];
  var center='', insp='';
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DMesh','inspect its topology')+'</div>';
    insp=inspSection('Topology', kv([['Triangles','—'],['Vertices','—'],['Edges','—'],['Validity','—'],['Boundary edges','—'],['Non-manifold edges','—'],['Degenerate faces','—'],['Normals','—']]));
    return wsFrame(app, rail, center, insp); }
  meshEnsureMeshopt();
  var deg=meshDegenerateCount(m.tris);
  var v=meshValidityCached();
  var edges=Math.round((3*m.nTris+(m.openEdges||0))/2);
  var validity=v.engine? (v.valid? 'Watertight — strict engine verdict' : 'INVALID — '+v.reasons.join('; ')) : 'Engine unavailable — '+(v.reason||'');
  var stats=kv([['Triangles',m.nTris.toLocaleString()],['Vertices',(m.verts||0).toLocaleString()],['Edges',edges.toLocaleString()+' (derived)'],['Validity (engine)',validity],['Boundary edges',(v.boundaryEdges!=null?v.boundaryEdges:(m.openEdges||0)).toLocaleString()],['Non-manifold edges',(v.nonManifoldEdges!=null?v.nonManifoldEdges:(m.nonManifold||0)).toLocaleString()],['Inconsistent-winding edges',(v.inconsistentEdges!=null?v.inconsistentEdges:(m.badEdges||0)).toLocaleString()],['Degenerate faces',deg.toLocaleString()],['Components',(v.components!=null?v.components:'—')],['Boundary loops',(v.boundaryLoops&&v.boundaryLoops.length? v.boundaryLoops.length+' loop(s): '+v.boundaryLoops.join(', ')+' edges':'none')],['Legacy closed flag',(m.closed?'Yes':'No')+' — boundary edges only; NOT a watertight verdict']]);
  insp=inspSection('Topology — '+esc(m.name), stats);
  center='<div class="vp" data-vp="mesh" style="height:330px"><div class="vphint">'+(step==='wire'?'Wireframe display':'Shaded, flat facets')+' — '+esc(m.name)+' · '+m.nTris.toLocaleString()+' triangles (measured)</div></div>';
  if(step==='optimise'){ center+='<div class="card" style="margin-top:12px"><h3>Optimise — edits write back to the shared model</h3><p class="small mut">Every edit here replaces the shared model\'s triangles and fires GeometryUpdated, so Stress, Print, Split and the rest of the suite read the edited revision immediately. Decimation is QEM (meshoptimizer 1.3.0) — the old vertex-clustering decimator stays as an A/B comparison only. Remesh is voxel → QEM to the target count. Heal repairs degenerate faces, duplicates, winding and holes, and reports each step. No smoothing in this build — Laplacian smoothing was measured destructive on CAD meshes. No quad output (triangles only).</p>'
    +'<div class="field"><label>QEM decimation — keep <b class="mono" style="color:var(--ink)">'+MSH.decimate+'%</b> of triangles (≈ '+Math.max(24,Math.round(m.nTris*MSH.decimate/100)).toLocaleString()+' of '+m.nTris.toLocaleString()+')</label><input type="range" min="5" max="95" step="5" value="'+MSH.decimate+'" oninput="MSH.decimate=Number(this.value);render()"></div><div class="row"><button class="primary" onclick="meshDecimateRun()">Apply QEM decimation</button><button onclick="meshDecimateClusterOld()">A/B: old vertex clustering</button></div>'
    +'<div class="field" style="margin-top:12px"><label>Remesh — voxel resolution <b class="mono" style="color:var(--ink)">'+MSH.remeshRes+'</b>, then QEM to <b class="mono" style="color:var(--ink)">'+MSH.remeshKeep+'%</b> (≈ '+Math.max(24,Math.round(m.nTris*MSH.remeshKeep/100)).toLocaleString()+' tris)</label><input type="range" min="32" max="144" step="16" value="'+MSH.remeshRes+'" oninput="MSH.remeshRes=Number(this.value);render()"><input type="range" min="5" max="95" step="5" value="'+MSH.remeshKeep+'" oninput="MSH.remeshKeep=Number(this.value);render()"></div><div class="row"><button class="primary" onclick="meshRemeshRun()">Apply remesh</button></div>'
    +'<div class="field" style="margin-top:12px"><label>Heal</label></div><div class="row"><button class="primary" onclick="meshHealRun()">Heal mesh</button><button onclick="meshUnifyWindingRun()">Unify winding</button><button onclick="meshFillHolesRun()">Fill holes</button></div>'+(MSH.lastHeal?'<p class="small" style="margin-top:8px">Last heal: '+esc(MSH.lastHeal)+'</p>':'')
    +'<div class="field" style="margin-top:12px"><label>Mesh Boolean — loaded model <select onchange="MSH.boolOp=this.value;render()"><option value="union"'+(MSH.boolOp==='union'?' selected':'')+'>union</option><option value="subtract"'+(MSH.boolOp==='subtract'?' selected':'')+'>subtract</option><option value="intersect"'+(MSH.boolOp==='intersect'?' selected':'')+'>intersect</option></select> second solid</label><input type="file" accept=".stl,.obj,.ply" onchange="meshBoolFilePicked(this)"></div><div class="row"><button class="primary" onclick="meshBooleanRun()"'+(MSH.boolTris?'':' disabled')+'>Apply Boolean</button></div>'+(MSH.boolTris?'<p class="small mut" style="margin-top:8px">Second solid: '+esc(MSH.boolName)+' — '+(MSH.boolTris.length/9).toLocaleString()+' triangles.</p>':'<p class="small mut" style="margin-top:8px">Load a second solid (STL / OBJ / PLY) to enable the Boolean. The result is validated with the engine verdict before it is written back.</p>')
    +(MSH.lastOp?'<p class="small" style="margin-top:12px">Last operation: '+esc(MSH.lastOp)+'</p>':'')
    +'<p class="small mut" style="margin-top:8px">The source file is never edited on disk — edits live in the shared model and its IndexedDB blob, keyed by checksum + edit revision.</p></div>'; }
  else { center+='<div class="card" style="margin-top:12px"><h3>Inspection summary</h3><p class="small" style="color:var(--ink2)">Topology-aware checks on the loaded model, measured by the Mesh engine (analyze): '+m.nTris.toLocaleString()+' triangles, '+(v.valid?'watertight under the strict verdict':'INVALID — '+esc(v.reasons.join('; ')))+'. The legacy closed flag only counts boundary edges — it is shown in the inspector for reference, not as a verdict. The same measurements drive PF3DReverse qualification and Print\'s slicing gate.</p><div class="row" style="margin-top:8px"><button onclick="meshHealRun()">Heal mesh</button><button onclick="setStep(\'mesh\',\'optimise\')">Open decimation / remesh</button></div></div>'; }
  return wsFrame(app, rail, center, insp);
};
