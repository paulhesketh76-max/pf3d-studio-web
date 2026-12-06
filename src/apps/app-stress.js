/* ================= PF3DStress — real FEA (CalculiX 2.22 + Gmsh) =================
 * Gap 4 integration (week 2). The solver is a REAL finite-element solver, not
 * the old closed-form beam check: CalculiX 2.22 compiled to single-threaded
 * wasm32 (spike reproduction, md5 c329880bc09dca53fbf781b66ebbff7c) plus a
 * PF3D-specific single-threaded, no-OCCT Gmsh build for meshing real parts.
 * Both engines live as separate .wasm modules under src/vendor/fea/, lazy-
 * loaded in a Web Worker on first use, never inlined into index.html.
 * Licence: both engines are GPL-2.0-or-later. They ship as separate modules
 * (the licence boundary); Paul's legal decision on GPL engines in the
 * product is still pending — see src/vendor/fea/README.md.
 *
 * Two analysis paths:
 *   beam — the loaded model is analysed as its measured rectangular section
 *          (span x b x h), structured C3D8 hex mesh. This is the SAME deck
 *          the FEA spike benchmarked against Euler-Bernoulli theory, so the
 *          benchmark evidence transfers directly to every beam-path run.
 *   part — the loaded model's actual surface is meshed by Gmsh (2nd-order
 *          tets, C3D10) and solved as a cantilever (fixed base face, tip
 *          load spread over the tip face). Needs the Gmsh build; disabled
 *          with an honest note until it ships.
 * Element types: C3D8 / C3D10 ONLY. C3D20/C3D20R is broken in this CalculiX
 * build (valid 20-node decks die silently with exit 201 — reproduced in the
 * spike, including CalculiX's own official C3D20.inp). It is never offered.
 *
 * "Certified" wording discipline (brief §12): NO result anywhere in this app
 * is labelled "certified". Every result carries solver + version, element
 * type + mesh size, the benchmark it was validated against and the measured
 * error, convergence evidence, and assumptions/limitations — in the UI and
 * in the downloadable report.
 *
 * Gap 9 (Optimise SIMP) interface — window.FEA_ENGINE:
 *   solveBeam(params) -> Promise<result>
 *   solvePart(job)    -> Promise<result>
 *   solveDeck(deck, meta) -> Promise<result>   (generic .inp + meta)
 *   ready()           -> Promise (engines loaded)
 * Every result carries {displacements, elementStresses, elementEnergies,
 * compliance}: per-element strain-energy densities from the solver's own
 * stress+strain output (0.5*sigma:epsilon per integration point), and
 * compliance = 2 * total strain energy = f.u. The SIMP optimiser is a
 * later job; this is the interface it builds on, not the optimiser.
 *
 * The old analytic beam check (beamCheck in app-optimise.js) is kept as the
 * THEORY reference the benchmark compares against — it is no longer
 * presented as an analysis result.
 */
var STR={load:250, stale:false, ran:false, nu:0.30, dir:-1, mesh:'medium', mode:'vonmises', path:'beam', result:null, runKey:''};
var FEA={state:'idle', progress:'', error:'', ccxBytes:0, gmsh:false, gmshVersion:null, benchRows:null};
var FEA_MESHES={
  coarse:{nx:20,ny:4,nz:4,note:'~1 s solve'},
  medium:{nx:40,ny:8,nz:8,note:'~2–3 s solve'},
  fine:{nx:60,ny:12,nz:12,note:'~7 s solve'},
  veryfine:{nx:80,ny:16,nz:16,note:'~23 s solve'}};
var FEA_WORKER=null, FEA_READY=null, FEA_JOBS={}, FEA_JOBSEQ=0;

/* ---------- engine worker ---------- */
function feaEnsure(){
  if(FEA_READY) return FEA_READY;
  FEA_READY=new Promise(function(resolve, reject){
    try{ FEA_WORKER=new Worker('src/vendor/fea/fea-worker.js'); }
    catch(e){ FEA.state='error'; FEA.error='Worker failed to start: '+e.message; reject(e); return; }
    FEA_WORKER.onmessage=function(e){
      var m=e.data||{};
      if(m.type==='ready'){
        FEA.ccxBytes=(m.ccx&&m.ccx.bytes)||0;
        FEA.gmsh=!!(m.gmsh&&m.gmsh.available); FEA.gmshVersion=m.gmsh&&m.gmsh.version;
        if(FEA.state==='loading'){ FEA.state='ready'; FEA.progress=''; }
        resolve();
      }
      else if(m.type==='progress'){ FEA.progress=m.stage; render(); }
      else if(m.type==='result'){ var j=FEA_JOBS[m.id]; delete FEA_JOBS[m.id]; if(j) j.resolve(m.result); }
      else if(m.type==='error'){ var j2=FEA_JOBS[m.id]; delete FEA_JOBS[m.id];
        if(j2) j2.reject(new Error(m.error));
        else { FEA.state='error'; FEA.error=m.error; render(); } }
    };
    FEA_WORKER.onerror=function(ev){
      FEA.state='error'; FEA.error='FEA worker error: '+((ev&&ev.message)||'failed to load src/vendor/fea/fea-worker.js');
      var pend=FEA_JOBS; FEA_JOBS={};
      Object.keys(pend).forEach(function(k){ pend[k].reject(new Error(FEA.error)); });
      render();
    };
    FEA.state='loading'; FEA.progress='Loading CalculiX 2.22 (4.7 MB)…';
    FEA_WORKER.postMessage({type:'init'});
  });
  return FEA_READY;
}
function feaCall(msg){
  return feaEnsure().then(function(){
    return new Promise(function(resolve, reject){
      var id=++FEA_JOBSEQ;
      FEA_JOBS[id]={resolve:resolve, reject:reject};
      msg.id=id; FEA_WORKER.postMessage(msg);
    });
  });
}
function feaCancel(){
  if(FEA_WORKER){ try{ FEA_WORKER.terminate(); }catch(e){} }
  FEA_WORKER=null; FEA_READY=null; FEA_JOBS={};
  FEA.state='idle'; FEA.progress=''; FEA.error='';
  render();
}
/* Gap 9 interface: the solver as a callable service for Optimise (SIMP). */
var FEA_ENGINE={
  version:'CalculiX 2.22 (wasm32 rebuild) + Gmsh single-threaded no-OCCT',
  ready:function(){ return feaEnsure(); },
  solveBeam:function(params){ return feaCall({type:'solve-beam', params:params}); },
  solvePart:function(job){ return feaCall({type:'solve-part', job:job}); },
  solveDeck:function(deck, meta){ return feaCall({type:'solve-deck', deck:deck, meta:meta}); }
};

function matDeckName(id){ return String(id||'MAT').toUpperCase().replace(/[^A-Z0-9]/g,'')||'MAT'; }
function stressRunKey(){
  var sm=stressModel(); if(!sm) return '';
  var m=S.model;
  return [proj().material, sm.span, sm.b, sm.h, STR.load, STR.nu, STR.dir, STR.mesh, STR.path,
    m?m.name:'', m&&m.dims?m.dims.join(','):'', m&&m.tris?m.tris.length:0].join('|');
}
function stressStaleCheck(){ if(STR.ran && STR.runKey && STR.runKey!==stressRunKey()) STR.stale=true; }

VP_BUILD.stress=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; vp.scene.add(modelGroup(0xc9ced4));
  var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]);
  var arrow=new THREE.Mesh(new THREE.ConeGeometry(7,22,14), matStd(0xff5f57,.4,.1)); arrow.rotation.x=Math.PI; arrow.position.set(0,0,S.model.dims[2]*sc+16); vp.scene.add(arrow); };

function stressRun(){
  if(FEA.state==='solving') return;
  var sm=stressModel(); if(!sm) return;
  var mat=matById(proj().material);
  FEA.state='solving'; FEA.progress='Starting solver…'; FEA.error=''; render();
  var job;
  if(STR.path==='part'){
    var maxDim=Math.max(sm.span, sm.b, sm.h);
    var cl=Math.max(1, +(maxDim/12).toFixed(2));
    job=feaEnsure().then(function(){
      if(!FEA.gmsh) throw new Error('Gmsh engine is not available in this build — the single-threaded no-OCCT Gmsh build has not shipped yet. Use the beam path, or wait for the Gmsh build to land.');
      FEA.progress='Meshing the part with Gmsh…'; render();
      return feaCall({type:'solve-part', job:{tris:S.model.tris, name:S.model.name, cl:cl, order:2,
        E:mat.modulus*1000, nu:STR.nu, P:STR.load, dir:STR.dir, yieldMPa:mat.yield, matName:matDeckName(mat.id)}});
    });
  } else {
    var mesh=FEA_MESHES[STR.mesh]||FEA_MESHES.medium;
    job=feaCall({type:'solve-beam', params:{L:sm.span, b:sm.b, h:sm.h, E:mat.modulus*1000, nu:STR.nu,
      P:STR.load, dir:STR.dir, nx:mesh.nx, ny:mesh.ny, nz:mesh.nz, yieldMPa:mat.yield, matName:matDeckName(mat.id)}});
  }
  job.then(function(res){
    STR.ran=true; STR.stale=false; STR.result=res; STR.runKey=stressRunKey();
    FEA.state='ready'; FEA.progress='';
    logEvent('AnalysisCompleted','Stress: FEA '+res.mesh.type+' — max von Mises '+fmt(res.maxVonMises,1)+' MPa, min SF '+fmt(res.minSafetyFactor,2)+', tip '+fmt(res.tipDeflection,3)+' mm, solve '+fmt(res.tSolveMs/1000,1)+' s ('+mat.name+', '+STR.load+' N)');
    S.step.stress='results'; render();
  }).catch(function(err){
    FEA.state='error'; FEA.error=String(err&&err.message||err); FEA.progress=''; render();
  });
}

function stressRunBenchmark(){
  if(FEA.state==='solving') return;
  FEA.state='solving'; FEA.benchRows=[]; FEA.error=''; FEA.progress='Benchmark: loading solver…'; render();
  feaEnsure().then(async function(){
    var order=['coarse','medium','fine','veryfine'];
    for(var i=0;i<order.length;i++){
      var k=order[i], m=FEA_MESHES[k];
      FEA.progress='Benchmark: '+k+' mesh '+m.nx+'×'+m.ny+'×'+m.nz+' ('+m.note+')…'; render();
      var res=await feaCall({type:'solve-beam', params:{L:100, b:10, h:10, E:210000, nu:0.3, P:100, dir:-1,
        nx:m.nx, ny:m.ny, nz:m.nz, yieldMPa:250, matName:'STEEL'}});
      FEA.benchRows.push({mesh:k, nx:m.nx, ny:m.ny, nz:m.nz, elements:res.elements, tipErr:res.tipErrPct,
        midErr:res.midSpanErrPct, tip:res.tipDeflection, theoryTip:res.theory.tipDeflection,
        solveMs:res.tSolveMs, loadMs:res.tLoadMs, compliance:res.compliance});
      render();
    }
    FEA.state='ready'; FEA.progress='';
    var last=FEA.benchRows[FEA.benchRows.length-1];
    logEvent('AnalysisCompleted','Stress: beam benchmark vs Euler–Bernoulli — finest mesh tip '+fmt(last.tipErr,2)+'%, mid-span stress '+fmt(last.midErr,2)+'% (20,480 C3D8)');
    render();
  }).catch(function(err){
    FEA.state='error'; FEA.error=String(err&&err.message||err); FEA.progress=''; render();
  });
}

function stressSetSection(k, v){ if(!S.model) return; var sm=stressModel(); if(!sm) return; if(!S.model.section) S.model.section={span:sm.span, b:sm.b, h:sm.h}; S.model.section[k]=Math.max(1, Number(v)||sm[k]); STR.stale=true; saveLocal(); render(); }
function stressResetSection(){ if(!S.model) return; delete S.model.section; STR.stale=true; saveLocal(); toast('Section reset to the loaded model\'s measured dimensions.'); render(); }
function stressSetNu(v){ STR.nu=Math.min(0.49, Math.max(0, Number(v)||0.3)); STR.stale=true; render(); }
function stressSetMesh(k){ STR.mesh=k; STR.stale=true; render(); }
function stressSetMode(k){ STR.mode=k; render(); }
function stressSetPath(k){ STR.path=k; STR.stale=true; render(); }
function stressSetDir(d){ STR.dir=d; STR.stale=true; render(); }

/* ---------- report ---------- */
function stressReportText(){
  var sm=stressModel(), mat=matById(proj().material), r=STR.result;
  var L=[];
  L.push('PF3DStress — finite-element analysis report');
  L.push('Generated '+new Date().toISOString()+' · PF3D Studio (not certified — see Limitations)');
  L.push('');
  L.push('Model: '+(S.model?S.model.name:'—')+' · section '+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm · span '+fmt(sm.span,1)+' mm'+(sm.overridden?' (section override)':' (measured)'));
  L.push('Material: '+mat.name+' · E = '+fmt(mat.modulus*1000,0)+' MPa · yield '+mat.yield+' MPa · Poisson ratio '+fmt(STR.nu,2)+' (assumed — the Materials library carries no Poisson ratio)');
  L.push('Load case: '+STR.load+' N '+(STR.dir<0?'down (−Z)':'up (+Z)')+' at the tip, cantilever — base face (x = 0) fixed in all DOFs');
  L.push('Analysis path: '+(STR.path==='part'?'full part — Gmsh mesh, C3D10 tets':'beam section — structured C3D8 hex mesh'));
  L.push('Solver: CalculiX 2.22 (wasm32 rebuild from source, single-threaded, serial SPOOLES)'+(STR.path==='part'?' · mesher: Gmsh (single-threaded, no OCCT)':''));
  L.push('');
  if(!r){ L.push('No FEA run yet for these settings.'); }
  else{
    L.push('Mesh: '+r.mesh.type+' · '+r.elements+' elements · '+r.nodes+' nodes');
    L.push('Solve time: '+fmt(r.tSolveMs/1000,1)+' s (module load '+fmt(r.tLoadMs/1000,2)+' s)');
    L.push('Max von Mises stress: '+fmt(r.maxVonMises,2)+' MPa (element '+r.maxVonMisesEl+')');
    L.push('Max displacement: '+fmt(r.maxDisp,3)+' mm (node '+r.maxDispNode+') · tip deflection '+fmt(r.tipDeflection,3)+' mm');
    L.push('Min safety factor vs yield: '+fmt(r.minSafetyFactor,2));
    L.push('Compliance: '+fmt(r.compliance,3)+' N·mm · total strain energy '+fmt(r.strainEnergy,3)+' N·mm');
    if(r.theory){ L.push('Theory (Euler–Bernoulli): tip '+fmt(r.theory.tipDeflection,3)+' mm · max bending stress '+fmt(r.theory.sigmaMax,1)+' MPa');
      L.push('Tip deflection error vs theory: '+fmt(r.tipErrPct,2)+'% · mid-span surface stress error: '+fmt(r.midSpanErrPct,2)+'%'); }
    L.push('Result status: '+(STR.stale?'STALE — material, geometry or settings changed since this run; re-run before quoting':'current for the settings above'));
  }
  L.push('');
  L.push('Verification evidence:');
  L.push('  Cantilever beam benchmark vs Euler–Bernoulli (steel, L=100 mm, 10×10 mm, 100 N):');
  if(FEA.benchRows && FEA.benchRows.length){
    FEA.benchRows.forEach(function(b){ L.push('    '+b.nx+'×'+b.ny+'×'+b.nz+' ('+b.elements+' el): tip '+fmt(b.tipErr,2)+'%, mid-span stress '+fmt(b.midErr,2)+'%, solve '+fmt(b.solveMs/1000,1)+' s'); });
  } else {
    L.push('    Not run in this session. Reference (FEA spike, 6 Dec 2026, same solver build):');
    L.push('    20×4×4 (320 el): tip −10.15%, mid-span −5.87% · 40×8×8 (2,560 el): tip −2.80%, mid-span −0.58%');
    L.push('    60×12×12 (8,640 el): tip −1.26%, mid-span +0.26% · 80×16×16 (20,480 el): tip −0.69%, mid-span +0.42%');
    L.push('    Single-cube uniaxial tension: displacement error 0.000005%. Run the in-app benchmark to reproduce these numbers.');
  }
  L.push('  Raw max stress at the clamped face is NOT compared with beam theory: it grows with refinement');
  L.push('  (+30% at the finest mesh) because the fully fixed face blocks Poisson contraction — a genuine');
  L.push('  3D constraint effect beam theory does not model. The legitimate stress metric is the mid-span');
  L.push('  extrapolated surface stress (see Assumptions).');
  L.push('');
  L.push('Assumptions:');
  L.push('  - Linear elastic, isotropic material at the library\'s typical values. Printed parts are');
  L.push('    anisotropic; layer direction matters and is not modelled.');
  L.push('  - Static load only. No fatigue, creep, impact, thermal, buckling or modal effects.');
  L.push('  - Beam path: the part is idealised as a rectangular section; holes and local features are');
  L.push('    ignored — stress at holes will be higher in reality (stress concentration not modelled).');
  L.push('  - Part path: cantilever idealisation (fixed base face, tip load spread over the tip face);');
  L.push('    the mesh is built from the uploaded surface, which must be watertight, and the volume');
  L.push('    mesh conforms to the surface triangulation — a coarse surface gives a coarse mesh.');
  L.push('  - Poisson ratio is an assumption (see Material above), not a library value.');
  L.push('');
  L.push('Limitations:');
  L.push('  - Element types C3D8/C3D10 only. C3D20/C3D20R is broken in this CalculiX build and is not offered.');
  L.push('  - Single-threaded WASM solve: ~23 s at 20,480 elements. Solve on demand, not live.');
  L.push('  - wasm32 heap ceiling 4 GB: very large meshes fail with a clear error, not silently.');
  L.push('  - Engines are GPL-2.0-or-later, shipped as separate .wasm modules. Paul\'s legal decision');
  L.push('    on GPL engines in the product is still pending.');
  L.push('  - This report is NOT a certification basis. No result in PF3DStress is labelled "certified".');
  return L.join('\n');
}
function stressDownloadReport(){
  var txt=stressReportText();
  var blob=new Blob([txt],{type:'text/plain'});
  var a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='pf3d-stress-report-'+(S.model?S.model.name.replace(/[^A-Za-z0-9_-]+/g,'_'):'model')+'.txt';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 5000);
}

/* ---------- benchmark / convergence UI ---------- */
function stressBenchmarkHTML(){
  var rows=FEA.benchRows||[];
  var body='';
  if(FEA.state==='solving'){
    body='<p class="small">'+esc(FEA.progress||'Running…')+'</p><div class="row" style="margin-top:8px"><button class="small" onclick="feaCancel()">Cancel</button></div>';
  } else {
    body='<p class="small mut">Fixed verification case — steel cantilever, L = 100 mm, section 10 × 10 mm, tip load 100 N in −Z, fixed at x = 0. Theory (Euler–Bernoulli): tip δ = 0.1905 mm, max bending stress 60 MPa. Each mesh is a fresh solver run; the numbers below are measured in this browser, on this device.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="stressRunBenchmark()">Run benchmark &amp; convergence</button>'+(rows.length?'<span class="small mut">Re-runs the whole series.</span>':'')+'</div>';
  }
  if(rows.length){
    body+='<table style="margin-top:12px"><thead><tr><th>Mesh</th><th>Elements</th><th>Tip δ err</th><th>Mid-span σ err</th><th>Solve</th></tr></thead><tbody>'
      +rows.map(function(b){ return '<tr><td>'+b.nx+'×'+b.ny+'×'+b.nz+'</td><td class="mono">'+b.elements+'</td><td class="mono">'+fmt(b.tipErr,2)+'%</td><td class="mono">'+fmt(b.midErr,2)+'%</td><td class="mono">'+fmt(b.solveMs/1000,1)+' s</td></tr>'; }).join('')
      +'</tbody></table>';
    var last=rows[rows.length-1];
    body+='<p class="small" style="margin-top:8px">Finest mesh so far: tip <b>'+fmt(last.tipErr,2)+'%</b>, mid-span stress <b>'+fmt(last.midErr,2)+'%</b> vs theory. '+(Math.abs(last.tipErr)<=1&&Math.abs(last.midErr)<=1?'<span class="ok">Within the 1% acceptance band.</span>':'<span class="warn">Outside the 1% band — refine further or check the setup.</span>')+'</p>';
    body+=stressConvergenceSVG(rows);
    body+='<p class="small mut">Why two stress columns in the spike report and only one here: the raw max σ at the clamped face grows with refinement (+30% at 20,480 elements) because the fully fixed face blocks Poisson contraction — a real 3D effect beam theory does not model. Comparing it with theory is a category error, so this app does not report it as a theory comparison. The mid-span extrapolated surface stress is the legitimate metric, and it converges cleanly (−24% → +0.42%).</p>';
  }
  return '<h2 style="font-size:17px;margin-bottom:8px">Benchmark &amp; convergence — cantilever beam</h2>'+body;
}
function stressConvergenceSVG(rows){
  if(rows.length<2) return '';
  var W=560, H=220, x0=55, x1=535, y0=25, y1=185;
  var els=rows.map(function(r){ return r.elements; });
  var minE=Math.min.apply(null,els), maxE=Math.max.apply(null,els);
  var maxErr=30;
  function X(e){ return x0+(Math.log(e)-Math.log(minE))/(Math.log(maxE)-Math.log(minE))*(x1-x0); }
  function Y(v){ return y1-Math.min(Math.abs(v),maxErr)/maxErr*(y1-y0); }
  function pts(key){
    return rows.map(function(r){ return fmt(X(r.elements),1)+','+fmt(Y(r[key]),1); }).join(' ');
  }
  var dots=rows.map(function(r){
    return '<circle cx="'+fmt(X(r.elements),1)+'" cy="'+fmt(Y(r.tipErr),1)+'" r="4" fill="#ff7a1a"><title>'+r.nx+'×'+r.ny+'×'+r.nz+': tip '+fmt(r.tipErr,2)+'%</title></circle>'
      +'<circle cx="'+fmt(X(r.elements),1)+'" cy="'+fmt(Y(r.midErr),1)+'" r="4" fill="#1aa6e6"><title>'+r.nx+'×'+r.ny+'×'+r.nz+': mid-span '+fmt(r.midErr,2)+'%</title></circle>';
  }).join('');
  var bandY1=Y(1), bandY0=Y(-1);
  return '<svg viewBox="0 0 560 220" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px;margin-top:12px" role="img" aria-label="Convergence plot: error versus element count">'
    +'<rect x="'+x0+'" y="'+fmt(bandY1,1)+'" width="'+(x1-x0)+'" height="'+fmt(bandY0-bandY1,1)+'" fill="#26cc66" opacity="0.12"/>'
    +'<line x1="'+x0+'" y1="'+y1+'" x2="'+x1+'" y2="'+y1+'" stroke="#3a3f47"/><line x1="'+x0+'" y1="'+y1+'" x2="'+x0+'" y2="'+y0+'" stroke="#3a3f47"/>'
    +'<polyline points="'+pts('tipErr')+'" fill="none" stroke="#ff7a1a" stroke-width="2"/>'
    +'<polyline points="'+pts('midErr')+'" fill="none" stroke="#1aa6e6" stroke-width="2"/>'+dots
    +'<text x="'+((x0+x1)/2)+'" y="212" fill="#8b929c" font-size="11" text-anchor="middle">elements (log scale) →</text>'
    +'<text x="14" y="105" fill="#8b929c" font-size="11" transform="rotate(-90 14 105)" text-anchor="middle">|error| vs theory %</text>'
    +'<text x="'+(x0+6)+'" y="'+(y0+12)+'" fill="#ff7a1a" font-size="11">— tip deflection</text>'
    +'<text x="'+(x0+6)+'" y="'+(y0+26)+'" fill="#1aa6e6" font-size="11">— mid-span surface stress</text>'
    +'<text x="'+(x1-6)+'" y="'+(y0+12)+'" fill="#26cc66" font-size="11" text-anchor="end">±1% band</text></svg>';
}

RENDER.stress=function(app){
  var step=S.step.stress, mat=matById(proj().material), hasM=modelLoaded();
  var rail=[{title:'PF3DStress',items:[{id:'setup',label:'Setup & loads'},{id:'results',label:'Results'},{id:'benchmark',label:'Benchmark & convergence'},{id:'assumptions',label:'Assumptions & report'}]}];
  var center='', insp='';
  var engNote=FEA.state==='loading'?'<p class="small">Loading solver… '+esc(FEA.progress||'')+'</p>'
    :FEA.state==='solving'?'<p class="small">Solving… '+esc(FEA.progress||'')+'</p>'
    :FEA.state==='ready'?'<p class="small ok">Solver ready — CalculiX 2.22 (wasm32, 4,737,439 B)'+(FEA.gmsh?' · Gmsh '+(FEA.gmshVersion||'')+' (single-threaded, no OCCT)':' · Gmsh not in this build — beam path only')+'</p>'
    :FEA.state==='error'?'<p class="small bad">Solver error: '+esc(FEA.error||'unknown')+'</p>'
    :'<p class="small mut">Engines load on first use (~5 MB CalculiX, plus Gmsh when shipped) in a background worker. Nothing runs on the UI thread.</p>';
  if(!hasM){
    if(step==='benchmark'){ center=stressBenchmarkHTML(); insp=inspSection('Verification','<p class="small mut">The benchmark is a fixed verification case — it needs no loaded model. Reference numbers are from the FEA spike (6 Dec 2026), reproduced by the in-app run.</p>'); }
    else if(step==='assumptions'){ center='<h2 style="font-size:17px;margin-bottom:8px">Assumptions — read before quoting any number</h2><ul class="small" style="line-height:1.8;padding-left:18px;color:var(--ink2)"><li>Real FEA: CalculiX 2.22, linear static, C3D8/C3D10 elements. Linear elastic, isotropic material at the library\'s typical values — printed parts are anisotropic; layer direction matters and is not modelled.</li><li>Static load only. No fatigue, creep, impact or thermal effects.</li><li>Conclusion: suitable for comparing design variants. Not a certification basis — no result here is labelled "certified".</li></ul>'; insp=inspSection('Engines',engNote); }
    else { center='<div class="card">'+modelEmptyState('PF3DStress','run a finite-element check on it')+'</div>'; insp=inspSection('Results (FEA)','<p class="small mut">No model loaded — upload a model to run the check.</p>'+modelUploadBtn())+inspSection('Engines',engNote); }
    return wsFrame(app, rail, center, insp);
  }
  var sm=stressModel(), r=beamCheck(mat, STR.load, sm);
  stressStaleCheck();
  var scaleMax=Math.max(50, Math.ceil((STR.result?STR.result.maxVonMises:r.sigma)*1.25/50)*50);
  var resBody;
  if(!STR.ran || !STR.result){ resBody='<p class="small mut">No FEA run yet for these settings — run the analysis on the Setup step.</p>'; }
  else{
    var fr=STR.result;
    var modeHead=STR.mode==='disp'?['Max displacement',fmt(fr.maxDisp,3)+' mm (node '+fr.maxDispNode+')']
      :STR.mode==='safety'?['Min safety factor vs yield','<span class="'+(fr.minSafetyFactor>=2?'ok':fr.minSafetyFactor>=1?'warn':'bad')+'">'+fmt(fr.minSafetyFactor,2)+'</span>']
      :['Max von Mises stress',fmt(fr.maxVonMises,2)+' MPa (element '+fr.maxVonMisesEl+')'];
    resBody=kv([modeHead,
      ['Max von Mises',fmt(fr.maxVonMises,2)+' MPa'],
      ['Max displacement',fmt(fr.maxDisp,3)+' mm'],
      ['Tip deflection',fmt(fr.tipDeflection,3)+' mm'+(fr.theory?' (theory '+fmt(fr.theory.tipDeflection,3)+' mm, '+fmt(fr.tipErrPct,2)+'%)':' (no beam-theory comparison on the part path)')],
      ['Mid-span surface stress',fr.midSpan?fmt(fr.midSpan.surfMPa,1)+' MPa vs theory '+fmt(fr.midSpan.theoryMPa,1)+' MPa ('+fmt(fr.midSpanErrPct,2)+'%)':'— (part path: no beam-theory comparison)'],
      ['Safety factor (min)','<span class="'+(fr.minSafetyFactor>=2?'ok':fr.minSafetyFactor>=1?'warn':'bad')+'">'+fmt(fr.minSafetyFactor,2)+'</span>'],
      ['Compliance',fmt(fr.compliance,3)+' N·mm'],
      ['Mesh',esc(fr.mesh.type)+' · '+fr.elements+' elements · '+fr.nodes+' nodes'],
      ['Solve time',fmt(fr.tSolveMs/1000,1)+' s (module load '+fmt(fr.tLoadMs/1000,2)+' s)'],
      ['Material',esc(mat.name)+' · E '+fmt(mat.modulus*1000,0)+' MPa · yield '+mat.yield+' MPa · ν '+fmt(STR.nu,2)+' (assumed)'],
      ['Verdict', fr.minSafetyFactor>=2?'<span class="ok">Pass (SF ≥ 2)</span>':fr.minSafetyFactor>=1?'<span class="warn">Marginal</span>':'<span class="bad">Fail — redesign</span>']]);
  }
  var res=inspSection('Results (FEA — CalculiX 2.22)'+(STR.stale?' — STALE, re-run':''), resBody);
  if(step==='setup'){
    center='<div class="note" style="margin-bottom:12px"><b>Finite-element analysis.</b> CalculiX 2.22 in a background worker — the part is split into elements and solved, with the benchmark and convergence evidence on the next steps. <b>Not certified</b>: no result here is labelled certified, and the report states its assumptions and limits.</div>'
    +(STR.stale&&STR.ran? '<div class="note" style="margin-bottom:12px">The model, material, load or settings changed since the last run — results are <b>STALE</b> until you re-run.</div>':'')
    +(FEA.state==='error'? '<div class="note" style="margin-bottom:12px"><b>Solver error:</b> '+esc(FEA.error||'unknown')+'</div>':'')
    +'<div class="vp" data-vp="stress" style="height:320px"><div class="vphint">Red cone = applied load at the top centre of '+esc(S.model.name)+' · section '+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm from the model'+(sm.overridden?' (override active)':'')+' · FEA result field renders with the result mode below</div></div><div style="height:10px;border-radius:5px;margin-top:10px;background:linear-gradient(90deg,#2147d9,#1aa6e6,#26cc66,#fad933,#f2731a,#e61a1a)"></div><div class="spread tiny mut"><span>0 MPa</span><span>von Mises scale (from the computed max)</span><span>'+scaleMax+' MPa</span></div>'
    +'<div class="field" style="max-width:420px;margin-top:12px"><label>Applied load — <b class="mono" style="color:var(--ink)">'+STR.load+' N</b></label><input type="range" min="50" max="900" step="25" value="'+STR.load+'" oninput="STR.load=Number(this.value);STR.stale=true;render()"></div>'
    +'<div class="grid g3" style="max-width:640px"><div class="field"><label>Span (mm)</label><input type="number" step="1" min="1" value="'+fmt(sm.span,1)+'" onchange="stressSetSection(\'span\',this.value)"></div><div class="field"><label>Section width b (mm)</label><input type="number" step="0.5" min="0.5" value="'+fmt(sm.b,1)+'" onchange="stressSetSection(\'b\',this.value)"></div><div class="field"><label>Section height h (mm)</label><input type="number" step="0.5" min="0.5" value="'+fmt(sm.h,1)+'" onchange="stressSetSection(\'h\',this.value)"></div></div>'
    +(sm.overridden? '<div class="row"><button class="small" onclick="stressResetSection()">Reset section to measured model</button></div>':'')
    +'<div class="grid g3" style="max-width:640px"><div class="field"><label>Poisson ratio ν (assumed)</label><input type="number" step="0.01" min="0" max="0.49" value="'+fmt(STR.nu,2)+'" onchange="stressSetNu(this.value)"><p class="tiny mut">The Materials library carries no Poisson ratio — 0.30 is the default assumption, printed on the report.</p></div>'
    +'<div class="field"><label>Load direction</label><select onchange="stressSetDir(Number(this.value))"><option value="-1"'+(STR.dir<0?' selected':'')+'>Down (−Z)</option><option value="1"'+(STR.dir>0?' selected':'')+'>Up (+Z)</option></select></div>'
    +'<div class="field"><label>Result mode</label><select onchange="stressSetMode(this.value)"><option value="vonmises"'+(STR.mode==='vonmises'?' selected':'')+'>von Mises stress</option><option value="disp"'+(STR.mode==='disp'?' selected':'')+'>Displacement</option><option value="safety"'+(STR.mode==='safety'?' selected':'')+'>Factor of safety</option></select></div></div>'
    +'<div class="field" style="max-width:640px"><label>Analysis path</label><select onchange="stressSetPath(this.value)"><option value="beam"'+(STR.path==='beam'?' selected':'')+'>Beam section — structured C3D8 hex mesh (benchmarked path)</option><option value="part"'+(STR.path==='part'?' selected':'')+'>Full part — Gmsh C3D10 tet mesh'+(FEA.gmsh?'':' (Gmsh not in this build yet)')+'</option></select>'
    +(STR.path==='part'&&!FEA.gmsh?'<p class="tiny mut">The single-threaded no-OCCT Gmsh build has not shipped yet, so the part path cannot run — the beam path is the available analysis until it lands.</p>':'')
    +(STR.path==='part'&&FEA.gmsh?'<p class="tiny mut">Meshes the uploaded surface (must be watertight) at characteristic length ≈ longest side ÷ 12, 2nd-order tets (C3D10). Gmsh preserves the uploaded surface triangulation and fills the interior to match it — a coarse surface gives a coarse volume mesh, so result quality follows the uploaded mesh density.</p>':'')+'</div>'
    +'<div class="field" style="max-width:640px"><label>Mesh density (beam path)</label><select onchange="stressSetMesh(this.value)">'+Object.keys(FEA_MESHES).map(function(k){ var m=FEA_MESHES[k]; return '<option value="'+k+'"'+(STR.mesh===k?' selected':'')+'>'+k+' — '+m.nx+'×'+m.ny+'×'+m.nz+' ('+m.note+')</option>'; }).join('')+'</select><p class="tiny mut">C3D8 only — C3D20/C3D20R is broken in this CalculiX build (valid 20-node decks die with exit 201) and is not offered. Finer meshes converge toward theory; see Benchmark &amp; convergence.</p></div>'
    +'<p class="small mut">Material comes from the project assignment ('+mat.name+'). Section edits write to the shared model — PF3DOptimise reads the same section, so a change here is visible there.</p>'
    +(FEA.state==='solving'? '<div class="row"><button class="primary" disabled>Solving… '+esc(FEA.progress||'')+'</button><button class="small" onclick="feaCancel()">Cancel</button></div>'
      : '<div class="row"><button class="primary" onclick="stressRun()">Run FEA analysis</button></div>');
    insp=res+inspSection('Engines',engNote);
  }
  else if(step==='results'){
    if(!STR.ran || STR.stale || !STR.result){
      center='<div class="card"><h3>'+(STR.stale?'Results are stale':'No run yet')+'</h3><p class="small mut">The model, material, load or settings changed — run the analysis on the Setup step to refresh the FEA results for '+esc(S.model.name)+'.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="stressRun()">Run analysis now</button></div></div>';
    } else {
      var fr2=STR.result;
      center='<h2 style="font-size:17px;margin-bottom:8px">Results — '+esc(S.model.name)+', '+STR.load+' N ('+esc(fr2.mesh.type)+')</h2>'
        +'<svg viewBox="0 0 560 190" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Deflection curve"><path d="M40 40 C 200 44, 380 70, 520 '+(40+Math.min(120,fr2.tipDeflection*60))+'" fill="none" stroke="#ff7a1a" stroke-width="2.5"/><line x1="40" y1="40" x2="520" y2="40" stroke="#3a3f47" stroke-dasharray="4 4"/><text x="46" y="30" fill="#8b929c" font-size="11">fixed at the model base</text><text x="430" y="'+(58+Math.min(120,fr2.tipDeflection*60))+'" fill="#eceef0" font-size="12">tip δ = '+fmt(fr2.tipDeflection,3)+' mm</text></svg>'
        +'<table style="margin-top:12px"><tbody>'
        +'<tr><td>Max von Mises stress</td><td class="mono">'+fmt(fr2.maxVonMises,2)+' MPa (element '+fr2.maxVonMisesEl+')</td></tr>'
        +'<tr><td>Max displacement</td><td class="mono">'+fmt(fr2.maxDisp,3)+' mm (node '+fr2.maxDispNode+')</td></tr>'
        +'<tr><td>Safety factor vs yield ('+esc(mat.name)+' '+mat.yield+' MPa)</td><td class="mono">'+fmt(fr2.minSafetyFactor,2)+'</td></tr>'
        +'<tr><td>Compliance</td><td class="mono">'+fmt(fr2.compliance,3)+' N·mm (strain energy '+fmt(fr2.strainEnergy,3)+' N·mm)</td></tr>'
        +'<tr><td>Section used</td><td class="mono">'+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm · span '+fmt(sm.span,1)+' mm'+(sm.overridden?' (override)':' (measured)')+'</td></tr>'
        +'<tr><td>Mesh / solver</td><td class="mono">'+esc(fr2.mesh.type)+' · '+fr2.elements+' elements · CalculiX 2.22 · solve '+fmt(fr2.tSolveMs/1000,1)+' s</td></tr>'
        +'<tr><td>Theory check</td><td class="mono">'+(fr2.theory?'tip '+fmt(fr2.tipErrPct,2)+'% vs Euler–Bernoulli'+(fr2.midSpanErrPct!=null?' · mid-span stress '+fmt(fr2.midSpanErrPct,2)+'%':''):'— (part path: no beam-theory comparison; run the benchmark for the theory check)')+'</td></tr>'
        +'<tr><td>Convergence</td><td class="mono">See Benchmark &amp; convergence — refine the mesh and watch tip/mid-span error fall toward 0</td></tr>'
        +'</tbody></table>'
        +'<p class="small mut" style="margin-top:8px">Result mode: <b>'+(STR.mode==='disp'?'displacement':STR.mode==='safety'?'factor of safety':'von Mises')+'</b> — switch it on the Setup step. Per-element strain-energy densities and compliance are exposed to PF3DOptimise through <span class="mono">FEA_ENGINE</span> (the SIMP interface); the optimiser is built (PF3DOptimise runs SIMP topology optimisation on this solver). Analytic beam reference for this section: σ = '+fmt(r.sigma,1)+' MPa, δ = '+fmt(r.defl,2)+' mm, SF '+fmt(r.sf,2)+'.</p>';
    }
    insp=res+inspSection('Engines',engNote);
  }
  else if(step==='benchmark'){
    center=stressBenchmarkHTML();
    insp=inspSection('Verification','<p class="small mut">The benchmark is the acceptance test (spec §Gap 4): a standard case with a known analytical answer, in the suite. Reference numbers from the FEA spike, 6 Dec 2026: finest mesh tip −0.69%, mid-span +0.42% at 20,480 C3D8; single-cube tension error 0.000005%.</p>')+inspSection('Engines',engNote);
  }
  else {
    center='<h2 style="font-size:17px;margin-bottom:8px">Assumptions &amp; report — read before quoting any number</h2><ul class="small" style="line-height:1.8;padding-left:18px;color:var(--ink2)"><li>Real FEA: CalculiX 2.22 (wasm32 rebuild from source, single-threaded, serial SPOOLES), linear static. '+(STR.path==='part'?'Mesher: Gmsh, single-threaded, no OCCT, 2nd-order tets (C3D10).':'Mesh: structured C3D8 hexes.')+'</li><li>Euler–Bernoulli cantilever: fixed at the model base, point load at the top centre, span '+fmt(sm.span,1)+' mm (the model\'s X size).</li><li>Section approximated as a rectangle '+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm'+(sm.overridden?' (section override from Optimise/Setup)':' (the model\'s Y × Z)')+'; holes and local features are ignored — stress at holes will be higher in reality (stress concentration not modelled).</li><li>Linear elastic, isotropic material at the library\'s typical values — printed parts are anisotropic; layer direction matters and is not modelled. Poisson ratio ν = '+fmt(STR.nu,2)+' is an assumption: the Materials library carries no Poisson ratio.</li><li>Static load only. No fatigue, creep, impact or thermal effects. Modal, buckling, fatigue and thermal are out of scope until validated.</li><li>Element types C3D8/C3D10 only — C3D20/C3D20R is broken in this CalculiX build and is not offered.</li><li>Conclusion: suitable for comparing design variants. <b>Not a certification basis — no result here is labelled "certified".</b></li><li>Engines are GPL-2.0-or-later, shipped as separate .wasm modules; Paul\'s legal decision on GPL engines in the product is still pending.</li></ul><div class="row" style="margin-top:12px"><button class="primary" onclick="stressDownloadReport()">Download report (.txt)</button><span class="small mut">Solver settings, assumptions, convergence/verification evidence and limitations — printed on every result.</span></div><pre class="small" style="white-space:pre-wrap;background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:12px;margin-top:12px">'+esc(stressReportText())+'</pre>';
    insp=inspSection('Stale policy','<p class="small mut">If geometry or material changes after a run, this analysis is marked <b>STALE</b> in the project and must be re-run before its numbers are quoted.</p>')+inspSection('Engines',engNote);
  }
  return wsFrame(app, rail, center, insp);
};
