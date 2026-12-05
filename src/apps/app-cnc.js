/* ================= PF3DCNC ================= */
var CNC={op:'Pocket', feed:1200, sim:0, playing:false};
function cncCycleMins(){ return null; } /* PLANNED: no toolpath engine exists yet — not priced */
function cncUnitCost(){ return null; } /* PLANNED: Manufacture labels its CNC figure an assumption until this returns a number */
RENDER.cnc=function(app){
  var step=S.step.cnc, hasM=modelLoaded();
  var rail=[{title:'PF3DCNC',items:[{id:'ops',label:'Operations (2.5D)'},{id:'sim',label:'Simulation'},{id:'post',label:'Post-processing'}]}];
  var center='', insp='';
  var setupInsp=inspSection('Setup', kv([['Model',hasM? esc(S.model.name):'—'],['Stock','Sized from the loaded model once operations exist'],['Work offset','G54 — front-left-top'],['Machine','3-axis VMC (generic post)'],['Total cycle','Not priced yet — cncCycleMins() is PLANNED']]));
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DCNC','generate 2.5D operations from it')+'<p class="small mut" style="margin-top:8px">The operation list from the sample part is hidden until a model is loaded — and stays empty afterwards until a real toolpath engine exists.</p></div>';
    insp=setupInsp; }
  else if(step==='ops'){ center='<h2 style="font-size:17px;margin-bottom:8px">Operations — '+esc(S.model.name)+'</h2><div class="card"><h3>Operation generation is not yet built</h3><p class="small" style="color:var(--ink2)">PF3DCNC has no 2.5D feature-recognition or toolpath engine in this build, so no operations are listed for your model. Listing the sample part\'s operations (facing, pocket, profile, drilling — 30.5 min) against your upload would be wrong, so the table stays empty until the engine exists. The operation vocabulary — Facing / Pocket / Profile / Drilling — and the feed default below are kept as settings.</p><div class="field" style="max-width:260px;margin-top:10px"><label>Feed override — <b class="mono" style="color:var(--ink)">'+CNC.feed+' mm/min</b></label><input type="range" min="400" max="2400" step="100" value="'+CNC.feed+'" oninput="CNC.feed=Number(this.value);render()"></div></div>';
    insp=setupInsp; }
  else if(step==='sim'){ center='<h2 style="font-size:17px;margin-bottom:8px">Simulation</h2><div class="card"><p class="small" style="color:var(--ink2)">Nothing to simulate — operation generation from uploaded models is not yet built (see Operations). Simulation returns with the toolpath engine.</p></div>';
    insp=inspSection('Checks','<p class="small mut">Gouge, collision and holder-clearance checks run against generated toolpaths; none exist yet for the loaded model.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Post-processing</h2><div class="card"><h3>Generic 3-axis post (Mach3-style)</h3><p class="small mut">No operation sheet can be posted — no operations exist for the loaded model, and this build will not export the sample part\'s sheet against your upload.</p><div class="row"><button disabled>Download operation sheet — needs generated operations</button></div></div>';
    insp=inspSection('Rule','<p class="small mut">Posted code is a manufacturing-critical output: it leaves the app only through an explicit export, with the operation sheet attached — and only once real operations exist.</p>'); }
  return wsFrame(app, rail, center, insp);
};

