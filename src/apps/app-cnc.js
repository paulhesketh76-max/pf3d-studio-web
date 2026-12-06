/* ================= PF3DCNC =================
   2.5D toolpath engine (sprint week 3, gap 3). Real toolpaths via the
   CAM engine in src/vendor/cam/cam-engine.js (clipper2-wasm 0.4.0
   offsets + validated generic 3-axis VMC post). Cycle time and unit
   cost are computed from the toolpath move ledger — never estimated.
   3D surfacing is NOT in this slice (stretch, after 2.5D). No tabs on
   the profile cut yet; no rest machining; no boring. Tool-library
   feeds/speeds exist for Alu 6082 only — other materials refuse
   generation with a named message rather than invented feeds. */
var CNC={op:'Pocket', feed:900, sim:0, playing:false,
  mat:'Alu 6082', job:null, engineState:'idle', engineError:null, clashTest:null,
  params:{pocketOn:true, pocketW:40, pocketH:20, pocketR:4, pocketDepth:6, holesOn:true, holeDia:5, holeX:30, holeY:20}};

/* ---- Cycle time / unit cost: real numbers from the toolpath ledger.
   Manufacture prices CNC from these; null until a fresh job exists, so
   Manufacture keeps labelling its figure an assumption (correctly). ---- */
function cncModelKey(){
  if(!S.model) return '';
  var d=S.model.dims||[];
  return (S.model.checksum||'')+'|e'+(S.model.editRev||0)+'|'+d.join('x');
}
function cncIsStale(){
  if(!CNC.job) return true;
  if(CNC.job.stale) return true;
  if(CNC.job.modelKey!==cncModelKey()){ CNC.job.stale=true; return true; }
  return false;
}
function cncCycleMins(){
  if(!CNC.job || cncIsStale()) return null;
  return CNC.job.cycleMins;
}
function cncUnitCost(){
  var m=cncCycleMins(); if(m==null) return null;
  /* Machine £42/hr + £6.20 tool wear + £1.80 setup — the same constants
     Manufacture's CNC assumption uses (app-manufacture.js); the cycle
     time multiplying them is now computed, not the assumed 30.5 min.
     Per-tool wear and stock cost arrive with Materials (gap 12). */
  return m*42/60+6.20+1.80;
}
function cncEngine(){ return (typeof window!=='undefined' && window.CAMENGINE) || (typeof CAMENGINE!=='undefined' ? CAMENGINE : null); }
function cncSetJobForTest(job, key){ CNC.job=job; job.modelKey=key; job.stale=false; return job; } /* harness hook only */
function cncMarkStale(){ if(CNC.job) CNC.job.stale=true; }
function cncParam(key, val){ CNC.params[key]=val; cncMarkStale(); render(); }

/* ---- Engine lazy-load (same pattern as Mesh's meshoptimizer loader):
   vendor files stay separate under src/vendor/cam/, loaded on first
   Generate only. Assembler must ship cam-engine.js, clipper2z.js and
   clipper2z.wasm there; nothing is inlined into index.html. ---- */
var CNC_LIB=null, CNC_LIB_PROMISE=null;
function cncLoadScript(src){
  return new Promise(function(res, rej){
    var s=document.createElement('script'); s.src=src;
    s.onload=function(){ res(); };
    s.onerror=function(){ rej(new Error('could not load '+src)); };
    document.head.appendChild(s);
  });
}
function cncEngineInit(){
  if(typeof window==='undefined') return Promise.reject(new Error('CAM engine needs a browser window'));
  if(CNC_LIB) return Promise.resolve(CNC_LIB);
  if(CNC_LIB_PROMISE) return CNC_LIB_PROMISE;
  CNC_LIB_PROMISE=(cncEngine()? Promise.resolve() : cncLoadScript('src/vendor/cam/cam-engine.js'))
    .then(function(){
      if(!cncEngine()) throw new Error('cam-engine.js loaded but window.CAMENGINE is missing');
      return (typeof window.Clipper2ZFactory==='function') ? Promise.resolve() : cncLoadScript('src/vendor/cam/clipper2z.js');
    })
    .then(function(){
      if(typeof window.Clipper2ZFactory!=='function') throw new Error('clipper2z.js loaded but window.Clipper2ZFactory is missing');
      return window.Clipper2ZFactory({locateFile:function(f){ return 'src/vendor/cam/'+f; }});
    })
    .then(function(lib){ CNC_LIB=lib; return lib; })
    .catch(function(e){ CNC_LIB_PROMISE=null; CNC.engineError=String((e&&e.message)||e); throw e; });
  return CNC_LIB_PROMISE;
}
function cncGenerateFromLib(lib){
  var eng=cncEngine(); if(!eng) throw new Error('CAM engine not loaded');
  if(!modelLoaded() || !S.model.dims) throw new Error('No model dimensions — upload a model first');
  var d=S.model.dims, p=CNC.params;
  var spec={ partW:d[0], partH:d[1], cornerR:Math.min(5, Math.min(d[0], d[1])/4), partThick:d[2], material:CNC.mat,
    feedOverride:CNC.feed,
    pocket: p.pocketOn? {w:p.pocketW, h:p.pocketH, r:p.pocketR, depth:p.pocketDepth} : null,
    holes: p.holesOn? [{x:p.holeX, y:p.holeY, dia:p.holeDia}, {x:-p.holeX, y:p.holeY, dia:p.holeDia}, {x:-p.holeX, y:-p.holeY, dia:p.holeDia}, {x:p.holeX, y:-p.holeY, dia:p.holeDia}] : [] };
  var job=eng.generateJob(lib, spec);
  job.modelKey=cncModelKey(); job.stale=false;
  CNC.job=job; CNC.clashTest=null; CNC.engineState='ready'; CNC.engineError=null;
  return job;
}
function cncGenerate(){
  CNC.engineState='loading'; CNC.engineError=null; render();
  cncEngineInit().then(function(lib){
    try { cncGenerateFromLib(lib); }
    catch(e){ CNC.engineState='error'; CNC.engineError=String((e&&e.message)||e); }
    render();
  }).catch(function(e){ CNC.engineState='error'; CNC.engineError=String((e&&e.message)||e); render(); });
}
function cncTestClash(){
  /* Proof the collision check works: put a toe clamp across the profile
     path and ask the checker to find it. The real job is untouched. */
  var eng=cncEngine();
  if(!CNC.job || !eng){ toast('Generate toolpaths first'); return; }
  var fixtures=CNC.job.fixtures.concat([{id:'CLAMP-TEST', kind:'hard', x0:38, x1:46, y0:-7, y1:7, z0:-12, z1:-2}]);
  CNC.clashTest=eng.checkCollisions(CNC.job, fixtures);
  render();
}
function cncSimSvg(){
  var sim=CNC.job.sim, h=sim.heights, nx=sim.nx, ny=sim.ny;
  var cols=45, rows=35, cw=10, ch=10, out=['<svg width="'+(cols*cw)+'" height="'+(rows*ch)+'" viewBox="0 0 '+(cols*cw)+' '+(rows*ch)+'" style="max-width:100%;border:1px solid var(--line);display:block">'];
  function shade(z){
    if(z<=-11.9) return '#1a1a1a';
    var t=Math.max(0, Math.min(1, (z+12)/12));
    var v=Math.round(26+ (216-26)*t);
    return 'rgb('+v+','+v+','+v+')';
  }
  for(var r=0;r<rows;r++) for(var c=0;c<cols;c++){
    var ix=Math.floor((c+0.5)*nx/cols), iy=Math.floor((r+0.5)*ny/rows);
    out.push('<rect x="'+(c*cw)+'" y="'+(r*ch)+'" width="'+cw+'" height="'+ch+'" fill="'+shade(h[iy*nx+ix])+'"/>');
  }
  out.push('</svg>');
  return out.join('');
}
RENDER.cnc=function(app){
  var step=S.step.cnc, hasM=modelLoaded();
  var rail=[{title:'PF3DCNC',items:[{id:'ops',label:'Operations (2.5D)'},{id:'sim',label:'Simulation'},{id:'post',label:'Post-processing'}]}];
  var center='', insp='';
  var cyc=cncCycleMins(), unit=cncUnitCost();
  var stockTxt=CNC.job? CNC.job.stock.x+' × '+CNC.job.stock.y+' × '+(CNC.job.stock.zTop-CNC.job.stock.zBot)+' mm (from the part)' : 'Sized from the loaded model on generation';
  var setupInsp=inspSection('Setup', kv([['Model',hasM? esc(S.model.name):'—'],['Stock',stockTxt],['Work offset','G54 — front-left-top'],['Machine','3-axis VMC (generic post)'],['Total cycle', cyc==null? 'Not priced yet — generate toolpaths' : fmt(cyc,2)+' min (computed from toolpath)'],['Unit cost', unit==null? '—' : '£'+fmt(unit,2)]]));
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DCNC','generate 2.5D operations from it')+'<p class="small mut" style="margin-top:8px">Operations, simulation and posting all need a loaded model.</p></div>';
    insp=setupInsp; }
  else if(step==='ops'){
    var p=CNC.params, d=S.model.dims||[];
    var stale=CNC.job && cncIsStale();
    var opsHtml='';
    if(CNC.job){
      opsHtml='<table style="margin-top:12px"><thead><tr><th>Op</th><th>Tool</th><th>Spindle</th><th>Feed cut</th><th>Feed plunge</th><th>Passes</th><th>Depth</th><th>Notes</th></tr></thead><tbody>'
        +CNC.job.ops.map(function(o,i){ return '<tr><td><b>OP'+(i+1)+' '+o.type+'</b></td><td class="mono">'+o.tool+'</td><td class="mono">S'+o.spindle+'</td><td class="mono">'+o.feedCut+'</td><td class="mono">'+o.feedPlunge+'</td><td class="mono">'+o.passes+'</td><td class="mono">Z'+o.z+'</td><td class="small">'+esc(o.note)+'</td></tr>'; }).join('')+'</tbody></table>'
        +'<dl class="kv" style="margin-top:12px"><dt>Cycle time (computed)</dt><dd>'+fmt(CNC.job.cycleMins,2)+' min — cut '+Math.round(CNC.job.ledger.cutLen)+' mm, rapid '+Math.round(CNC.job.ledger.rapidLen)+' mm, plunge '+Math.round(CNC.job.ledger.plungeLen)+' mm, '+CNC.job.ledger.toolChanges+' tool change(s)</dd><dt>G-code</dt><dd>'+CNC.job.lines.length+' lines, post '+(CNC.job.validation.valid? 'VALIDATED' : 'REJECTED')+' for the generic 3-axis VMC</dd><dt>Unit cost</dt><dd>'+(unit==null? '—' : '£'+fmt(unit,2))+'</dd></dl>';
    }
    center='<h2 style="font-size:17px;margin-bottom:8px">Operations — '+esc(S.model.name)+'</h2>'
      +(stale? '<div class="note" style="margin-bottom:10px"><b>Toolpaths stale.</b> The Design model (or the operation settings) changed since these toolpaths were generated — regenerate before simulating or posting.</div>' : '')
      +(CNC.engineError? '<div class="note" style="margin-bottom:10px"><b>Engine error:</b> '+esc(CNC.engineError)+'</div>' : '')
      +'<div class="card"><h3>2.5D operation set</h3><p class="small" style="color:var(--ink2)">Stock is sized from the loaded model ('+(d.length? d[0]+' × '+d[1]+' × '+d[2]+' mm' : '—')+', 5 mm margin, 1 mm facing stock). The outline is the model footprint; pocket and hole features are entered below — automatic feature recognition arrives with the Design kernel (gap 2), so these are user-entered, not recognised.</p>'
      +'<div class="grid g2" style="margin-top:10px">'
      +'<div class="field"><label>Material — feeds/speeds from the tool library</label><select onchange="CNC.mat=this.value;cncMarkStale();render()"><option'+(CNC.mat==='Alu 6082'?' selected':'')+'>Alu 6082</option></select><p class="tiny mut">Alu 6082 only in this slice — other materials need Materials (gap 12) data; generation refuses rather than inventing feeds.</p></div>'
      +'<div class="field"><label>Feed override — <b class="mono" style="color:var(--ink)">'+CNC.feed+' mm/min</b> (library: 900)</label><input type="range" min="400" max="2400" step="100" value="'+CNC.feed+'" oninput="CNC.feed=Number(this.value);cncMarkStale();render()"></div>'
      +'<div class="field"><label><input type="checkbox" '+(p.pocketOn?'checked':'')+' onchange="cncParam(\'pocketOn\',this.checked)"> Pocket</label><div class="row"><input type="number" style="width:70px" value="'+p.pocketW+'" onchange="cncParam(\'pocketW\',Number(this.value))" title="Pocket width mm"> × <input type="number" style="width:70px" value="'+p.pocketH+'" onchange="cncParam(\'pocketH\',Number(this.value))" title="Pocket height mm"> R<input type="number" style="width:60px" value="'+p.pocketR+'" onchange="cncParam(\'pocketR\',Number(this.value))" title="Corner radius mm"> × <input type="number" style="width:60px" value="'+p.pocketDepth+'" onchange="cncParam(\'pocketDepth\',Number(this.value))" title="Depth mm"> deep</div></div>'
      +'<div class="field"><label><input type="checkbox" '+(p.holesOn?'checked':'')+' onchange="cncParam(\'holesOn\',this.checked)"> Drilled holes (4×, rectangular pattern)</label><div class="row">Ø<input type="number" style="width:60px" value="'+p.holeDia+'" onchange="cncParam(\'holeDia\',Number(this.value))" title="Hole diameter mm"> at ±<input type="number" style="width:60px" value="'+p.holeX+'" onchange="cncParam(\'holeX\',Number(this.value))" title="Half-spacing X mm"> × ±<input type="number" style="width:60px" value="'+p.holeY+'" onchange="cncParam(\'holeY\',Number(this.value))" title="Half-spacing Y mm"></div></div>'
      +'</div><div class="row" style="margin-top:12px"><button class="primary" onclick="cncGenerate()">'+(CNC.engineState==='loading'? 'Loading CAM engine…' : (CNC.job? 'Regenerate toolpaths' : 'Generate toolpaths'))+'</button>'+(CNC.job? '<span class="small mut">Engine: clipper2-wasm 0.4.0 offsets, generic 3-axis VMC post</span>' : '<span class="small mut">Engine loads on first use (clipper2-wasm, ~95 KB gz)</span>')+'</div>'
      +opsHtml+'</div>';
    insp=setupInsp+inspSection('Tool library', '<p class="small">T1 — Ø6 3-flute flat end mill, S12000, F900 cut / F300 plunge.<br>T2 — Ø5 2-flute twist drill, S12000, F150 (G81).<br>Feeds/speeds are per material; Alu 6082 only in this slice.</p>');
  }
  else if(step==='sim'){
    if(!CNC.job){ center='<h2 style="font-size:17px;margin-bottom:8px">Simulation</h2><div class="card"><p class="small" style="color:var(--ink2)">Nothing to simulate yet — generate toolpaths in Operations first.</p></div>'; }
    else {
      var sim=CNC.job.sim, col=CNC.job.collisions;
      center='<h2 style="font-size:17px;margin-bottom:8px">Simulation — remaining stock vs part</h2>'
        +(cncIsStale()? '<div class="note" style="margin-bottom:10px"><b>Toolpaths stale.</b> Regenerate in Operations — this simulation is for the previous model.</div>' : '')
        +'<div class="card"><h3>Stock removal (heightfield, '+sim.cellMm+' mm grid)</h3>'+cncSimSvg()
        +'<p class="small mut" style="margin-top:8px">Dark = cut through to Z−12, mid-grey = pocket floor Z−6, light = faced top Z0. Top view, stock '+CNC.job.stock.x+' × '+CNC.job.stock.y+' mm.</p>'
        +'<dl class="kv" style="margin-top:10px"><dt>Result</dt><dd><b>'+(sim.pass? 'PASS' : 'FAIL')+'</b> — max deviation '+sim.maxDevMm+' mm vs tolerance '+sim.toleranceMm+' mm over '+sim.cellsChecked.toLocaleString()+' cells</dd><dt>Pocket floor</dt><dd>max deviation '+sim.pocketDevMm+' mm over '+sim.pocketCells+' cells</dd><dt>Material removed</dt><dd>'+sim.removedVolMm3.toLocaleString()+' mm³ of '+sim.stockVolMm3.toLocaleString()+' mm³ stock</dd></dl></div>'
        +'<div class="card" style="margin-top:12px"><h3>Collision check — tool &amp; holder vs fixtures</h3>'
        +(col.length===0? '<p class="small"><b>PASS</b> — no tool/fixture clash on the default fixtures (spoil board + vacuum plate).</p>' : '<p class="small"><b>FAIL — '+col.length+' clash(es):</b> '+col.map(function(c){ return esc(c.kind+' vs '+c.fixture+' at ('+c.x+','+c.y+') in '+c.op); }).join('; ')+'</p>')
        +'<div class="row" style="margin-top:8px"><button onclick="cncTestClash()">Test clash detection (introduce a clamp across the profile path)</button></div>'
        +(CNC.clashTest? (CNC.clashTest.length? '<p class="small" style="margin-top:8px"><b>Test clash caught:</b> '+CNC.clashTest.length+' clash(es) — first: '+esc(CNC.clashTest[0].kind+' vs '+CNC.clashTest[0].fixture+' at ('+CNC.clashTest[0].x+','+CNC.clashTest[0].y+') in '+CNC.clashTest[0].op)+'. The checker works; the real job is unchanged.</p>' : '<p class="small" style="margin-top:8px"><b>Test clash NOT caught</b> — the checker failed to find the introduced clamp. Do not post this job.</p>') : '')
        +'</div>';
    }
    insp=inspSection('Checks','<p class="small mut">Gouge, collision and holder-clearance checks run against generated toolpaths. '+(CNC.job? (CNC.job.collisions.length===0? 'No clashes on the current job.' : CNC.job.collisions.length+' clash(es) — see Simulation.') : 'No toolpaths yet.')+'</p>');
  }
  else {
    if(!CNC.job){ center='<h2 style="font-size:17px;margin-bottom:8px">Post-processing</h2><div class="card"><h3>Generic 3-axis post (Fanuc-style)</h3><p class="small mut">No operation sheet can be posted — generate toolpaths in Operations first. Machine code leaves the app only through the validated post-processor.</p></div>'; }
    else {
      var v=CNC.job.validation;
      center='<h2 style="font-size:17px;margin-bottom:8px">Post-processing</h2>'
        +(cncIsStale()? '<div class="note" style="margin-bottom:10px"><b>Toolpaths stale.</b> This NC code is for the previous model — regenerate before posting.</div>' : '')
        +'<div class="card"><h3>Generic 3-axis VMC post '+(v.valid? '<span class="chip st-Tested">VALIDATED</span>' : '<span class="chip st-Failed">REJECTED</span>')+'</h3>'
        +(v.valid? '<p class="small">Post validation passed: '+v.lines+' lines, Z '+v.zMin+'…'+v.zMax+', '+v.toolChanges+' tool change(s), G21/G17/G90/G54 present, M30 present, no rapid below safe Z.</p>' : '<p class="small"><b>Validation errors:</b> '+v.errors.map(esc).join('; ')+'</p>')
        +(v.warnings.length? '<p class="small mut">Warnings: '+v.warnings.map(esc).join('; ')+'</p>' : '')
        +'<pre style="max-height:220px;overflow:auto;background:var(--bg2);padding:10px;border:1px solid var(--line);border-radius:8px;font-size:11px">'+esc(CNC.job.lines.slice(0,60).join('\n'))+'\n… ('+CNC.job.lines.length+' lines total)</pre>'
        +'<div class="row" style="margin-top:10px"><button class="primary" '+(v.valid && !cncIsStale()? '' : 'disabled')+' onclick="download(\'bracket.nc\', CNC.job.gcode, \'text/plain\')">Download NC code (.nc)</button><button onclick="download(\'bracket-setup-sheet.txt\', CNC.job.setupSheet, \'text/plain\')">Download setup sheet</button></div>'
        +(!v.valid? '<p class="small mut" style="margin-top:8px">Download is disabled: the post did not validate.</p>' : '')
        +'</div><div class="card" style="margin-top:12px"><h3>Setup sheet</h3><pre style="white-space:pre-wrap;font-size:12px">'+esc(CNC.job.setupSheet)+'</pre></div>';
    }
    insp=inspSection('Rule','<p class="small mut">Posted code is a manufacturing-critical output: it leaves the app only through an explicit export, with the operation sheet attached — and only once the post validates and the toolpaths are fresh.</p>');
  }
  return wsFrame(app, rail, center, insp);
};
