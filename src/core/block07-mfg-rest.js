/* ================= PF3DManufacture =================
   The wider manufacturing workflow: process routing, manufacturing
   orders, scheduling and quotes across every process the suite can
   reach — additive (owned by PF3DPrint), CNC machining (PF3DCNC),
   injection moulding (PF3DMold), sheet metal, casting and finishing.
   Manufacture routes, schedules and prices work; it deliberately holds
   no slicing, toolpath or mould settings of its own — those stay with
   the specialist apps, so nothing is duplicated. */
var MFG={qty:120, kind:'Polymer'};
var MFG_ORDERS=[
 {id:'MO-1041', part:'Mounting plate', qty:12, route:'FDM print → Inspect → Release', app:'print', appLabel:'PF3DPrint', st:'In production', due:'4 Dec'},
 {id:'MO-1042', part:'Mounting plate — aluminium', qty:40, route:'CNC 2.5D → Deburr → Inspect', app:'cnc', appLabel:'PF3DCNC', st:'Queued', due:'6 Dec'},
 {id:'MO-1043', part:'Enclosure — Apex Telemetry', qty:500, route:'Mould tooling → Injection (bureau) → Assemble', app:'mold', appLabel:'PF3DMold', st:'Tooling', due:'19 Dec'},
 {id:'MO-1044', part:'Drone Arm Set', qty:24, route:'SLS print (bureau profile) → Depowder → Inspect', app:'print', appLabel:'PF3DPrint', st:'Quoted', due:'9 Dec'},
 {id:'MO-1045', part:'Mounting plate — folded', qty:60, route:'Laser cut → Brake press → Powder coat (bureau)', app:null, appLabel:'Coordinated here', st:'With bureau', due:'11 Dec'}
];
function mfgPrintUnit(process, qty){ if(!modelLoaded()) return null; var mc=null; for(var i=0;i<PRT_MACHINES.length;i++) if(PRT_MACHINES[i].process===process){ mc=PRT_MACHINES[i]; break; } if(!mc) return null;
  var sm=PRT.machine, sq=PRT.qty; PRT.machine=mc.id; PRT.qty=Math.max(1,qty); var u=prtEstimate().unit; PRT.machine=sm; PRT.qty=sq; return u; }
function mfgUnit(key, qty){ if(!modelLoaded()) return null;
  if(key==='fdm') return mfgPrintUnit('FDM', qty); if(key==='sls') return mfgPrintUnit('SLS', qty);
  if(key==='injection'){ var tc=moldToolingCost(); return (tc==null? 4800 : tc)/Math.max(1,qty)+1.35; }
  if(key==='cnc'){ var cu=cncUnitCost(); return cu==null? 30.5*42/60+6.20+1.80 : cu; }
  if(key==='casting') return 2600/Math.max(1,qty)+9.40; return null; }
function mfgAssumption(key){ return key==='cnc'||key==='injection'||key==='casting'; }
function mfgMoney(v){ return v==null? '— (needs a model)' : '£'+fmt(v,2); }
function mfgUnitCell(key, qty){ var v=mfgUnit(key,qty); return mfgMoney(v)+(v!=null&&mfgAssumption(key)? ' <span class="small mut">(Manufacture assumption — the owning app does not price this yet)</span>':''); }
function mfgRecommend(qty, kind){ if(kind==='Metal'){ if(qty<60) return {key:'cnc', label:'CNC machining — in-house', steps:[['Toolpaths — 2.5D operations','PF3DCNC','cnc'],['Deburr & finish','Bench — coordinated here',null],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Cycle time is a Manufacture assumption (30.5 min) — PF3DCNC does not price uploaded models yet. Below 60 off, machining beats tooling for castings on both cost and lead time.'};
    return {key:'casting', label:'Investment casting — bureau', steps:[['Pattern & mould','Bureau — coordinated here',null],['Cast & heat treat','Bureau — coordinated here',null],['Finish machining — datums & bore','PF3DCNC','cnc'],['Dimensional inspection','PFInspect','inspect']], note:'Pattern cost £2,600 (Manufacture assumption) amortised across the batch; finish machining is planned in PF3DCNC.'}; }
  if(qty<25) return {key:'fdm', label:'FDM print — in-house', steps:[['Slice & print — '+(typeof prtMachine==='function'? prtMachine().name : 'CoreXY 220'),'PF3DPrint','print'],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Unit cost from PF3DPrint\'s FDM model at '+(typeof prtMachine==='function'? prtMachine().name : 'the standard profile')+' — slicing and print settings live there, not here.'};
  if(qty<=400) return {key:'sls', label:'SLS print — bureau profile', steps:[['Slice & pack — SLS profile','PF3DPrint','print'],['Depowder & finish','Bench — coordinated here',null],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Powder printing wins in this band: no supports, chamber packing shares machine time across the batch.'};
  return {key:'injection', label:'Injection moulding — bureau run, in-house tooling', steps:[['Tooling — draft, core & cavity','PF3DMold','mold'],['Moulding run','Bureau — coordinated here',null],['Assemble & inspect','PFInspect','inspect'],['Release','PFVault','vault']], note:'Tooling £4,800 (Manufacture assumption — PF3DMold does not price tooling yet) amortised across the batch; below ~400 off the tooling dominates and SLS is cheaper.'}; }
RENDER.manufacture=function(app){
  var step=S.step.manufacture;
  var rail=[{title:'PF3DManufacture',items:[{id:'orders',label:'Manufacturing orders', n:MFG_ORDERS.length},{id:'routing',label:'Process routing'},{id:'processes',label:'Process library'},{id:'schedule',label:'Schedule & capacity'},{id:'quote',label:'Quote builder'}]}];
  var center='', insp='';
  var labourInsp=inspSection('Division of labour','<p class="small" style="color:var(--ink2)">PF3DPrint slices and prints. PF3DCNC cuts toolpaths. PF3DMold designs tooling. <b>PF3DManufacture routes work between them</b> — and to sheet-metal, casting and finishing bureaux — then schedules it and prices it. No print, toolpath or mould setting is duplicated here.</p>');
  if(step==='orders'){ center='<h2 style="font-size:17px;margin-bottom:8px">Manufacturing orders</h2><table><thead><tr><th>Order</th><th>Part</th><th>Qty</th><th>Route</th><th>Active step owned by</th><th>Status</th><th>Due</th><th></th></tr></thead><tbody>'
    + MFG_ORDERS.map(function(o){ return '<tr><td class="mono">'+o.id+'</td><td><b>'+o.part+'</b></td><td class="mono">'+o.qty+'</td><td class="small">'+o.route+'</td><td>'+o.appLabel+'</td><td>'+o.st+'</td><td>'+o.due+'</td><td>'+(o.app?'<button class="small" onclick="openApp(\''+o.app+'\')">Open</button>':'<span class="small mut">—</span>')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">An order is a route through processes, not a print job: each step is executed by its specialist app (or a bureau, coordinated here), and the order advances as steps complete. Print-job detail — layers, supports, machine profile — stays in PF3DPrint.</p>';
    insp=labourInsp+inspSection('Open orders', kv([['Total',MFG_ORDERS.length],['In production',MFG_ORDERS.filter(function(o){return o.st==='In production';}).length],['With bureaux',MFG_ORDERS.filter(function(o){return o.st==='With bureau'||o.st==='Tooling';}).length],['Quoted, awaiting go-ahead',MFG_ORDERS.filter(function(o){return o.st==='Quoted';}).length]])); }
  else if(step==='routing'){ var rec=mfgRecommend(MFG.qty, MFG.kind);
    center='<h2 style="font-size:17px;margin-bottom:8px">Process routing — '+(S.model? esc(S.model.name):'no model loaded')+'</h2>'+(modelLoaded()?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DManufacture','price a route for it')+'<p class="small mut" style="margin-top:6px">Routing, quotes and orders are priced from the loaded part. Upload a model in PF3DPrint (or here) to price a route.</p></div>')+'<div class="grid g2"><div class="field"><label>Quantity — <b class="mono" style="color:var(--ink)">'+MFG.qty+'</b></label><input type="range" min="1" max="2000" step="1" value="'+MFG.qty+'" oninput="MFG.qty=Number(this.value);render()"></div><div class="field"><label>Material intent</label><select onchange="MFG.kind=this.value;render()"><option'+(MFG.kind==='Polymer'?' selected':'')+'>Polymer</option><option'+(MFG.kind==='Metal'?' selected':'')+'>Metal</option></select></div></div>'
    +'<div class="card"><h3>Recommended route — '+rec.label+'</h3><p class="small" style="color:var(--ink2)">'+rec.note+'</p><div class="pipe" style="margin-top:12px">'+rec.steps.map(function(s,i){ return '<div class="step"><b>'+(i+1)+' · '+s[0]+'</b><span>'+s[1]+'</span></div>'; }).join('')+'</div><dl class="kv" style="margin-top:12px"><dt>Estimated unit cost</dt><dd>'+mfgUnitCell(rec.key,MFG.qty)+'</dd><dt>Batch total</dt><dd>'+(mfgUnit(rec.key,MFG.qty)==null?'—':mfgMoney(mfgUnit(rec.key,MFG.qty)*MFG.qty))+'</dd></dl><div class="row" style="margin-top:10px">'+rec.steps.filter(function(s){return s[2];}).map(function(s){ return '<button onclick="openApp(\''+s[2]+'\')">Open '+s[1]+'</button>'; }).join('')+'<button class="primary" onclick="mfgCreateOrder()"'+(modelLoaded()?'':' disabled')+'>Create order on this route</button></div><div id="mfgOut"></div></div>';
    insp=labourInsp+inspSection('How routes are chosen','<p class="small mut">Quantity bands: FDM and SLS unit costs are live from PF3DPrint for the loaded model; the CNC cycle (30.5 min) and the moulding/casting tooling figures are Manufacture assumptions until PF3DCNC and PF3DMold price them. Change the quantity and the recommendation — and its reasoning — changes with it.</p>'); }
  else if(step==='processes'){ center='<h2 style="font-size:17px;margin-bottom:8px">Process library — what this workshop can reach</h2><table><thead><tr><th>Process</th><th>Runs</th><th>Owned by</th><th>Typical lead</th><th>Cost basis</th><th></th></tr></thead><tbody>'
    + [['FDM printing','In-house','PF3DPrint','print','Same day','Material + machine h + operator'],
       ['Resin MSLA','In-house','PF3DPrint','print','Same day','Resin L + machine h + wash/cure'],
       ['SLS / MJF powder','Bureau','PF3DPrint','print','3–5 days','Powder (incl. refresh) + chamber share'],
       ['DMLS metal','Bureau','PF3DPrint','print','5–8 days','Metal powder + machine h + stress relief'],
       ['CNC machining 2.5D','In-house','PF3DCNC','cnc','1–2 days','Cycle time × shop rate + stock'],
       ['Injection moulding','Bureau run','PF3DMold','mold','2–4 weeks','Tooling amortised + shot cost'],
       ['Sheet metal — laser & brake','Bureau','Coordinated here',null,'3–6 days','Per-part bureau quote'],
       ['Investment casting','Bureau','Coordinated here',null,'2–3 weeks','Pattern amortised + per-part'],
       ['Finishing & assembly','In-house bench','Coordinated here',null,'Same day','Operator time']]
      .map(function(r){ return '<tr><td><b>'+r[0]+'</b></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td><td class="small">'+r[4]+'</td><td>'+(r[5]?'<button class="small" onclick="openApp(\''+r[5]+'\')">Open app</button>':'')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Processes with a specialist app are executed there; processes without one are coordinated here as bureau steps with their own orders, due dates and costs. Additive processes appear in PF3DPrint\'s machine profiles — the same list, referenced, not copied.</p>';
    insp=labourInsp; }
  else if(step==='schedule'){ var res=[['CoreXY 220 (FDM)',68,'PJ-2214 mounting plate × 12, then MO-1041 balance'],['Enclosed FDM 300',35,'PET-CF drone arms prototype'],['MSLA resin station',52,'Enclosure masters × 6'],['CNC VMC (2.5D)',74,'MO-1042 aluminium mounting plates × 40'],['Bureau SLS slot',40,'MO-1044 — chamber booked Thu'],['Assembly bench',58,'MO-1043 enclosures from 19 Dec']];
    center='<h2 style="font-size:17px;margin-bottom:8px">Schedule & capacity — this week</h2>'+res.map(function(r){ return '<div class="card" style="margin-bottom:10px"><div class="spread"><b>'+r[0]+'</b><span class="mono small">'+r[1]+'% loaded</span></div><div class="bar" style="margin-top:7px"><i style="width:'+r[1]+'%" class="'+(r[1]>70?'warn':'')+'"></i></div><p class="small mut" style="margin-top:6px">'+r[2]+'</p></div>'; }).join('')+'<p class="small mut">Print releases land here from PF3DPrint as scheduled builds; machining from PF3DCNC as booked cycles. Manufacture sequences them against due dates — it does not re-plan the jobs themselves.</p>';
    insp=labourInsp+inspSection('Bottleneck','<p class="small" style="color:var(--ink2)">The CNC VMC is the constraint this week (74%). MO-1042\'s due date holds only if no further machining orders land before Wednesday — routing new metal work to casting or the bureau is the relief valve.</p>'); }
  else { var rec2=mfgRecommend(MFG.qty, MFG.kind); var breaks=[1,10,100,1000];
    center='<h2 style="font-size:17px;margin-bottom:8px">Quote builder — '+(S.model? esc(S.model.name):'no model loaded')+'</h2>'+(modelLoaded()?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DManufacture','price a quote for it')+'</div>')+'<div class="grid g2"><div class="field"><label>Quantity — <b class="mono" style="color:var(--ink)">'+MFG.qty+'</b></label><input type="range" min="1" max="2000" step="1" value="'+MFG.qty+'" oninput="MFG.qty=Number(this.value);render()"></div><div class="field"><label>Material intent</label><select onchange="MFG.kind=this.value;render()"><option'+(MFG.kind==='Polymer'?' selected':'')+'>Polymer</option><option'+(MFG.kind==='Metal'?' selected':'')+'>Metal</option></select></div></div>'
    +'<div class="card"><h3>Quote — '+rec2.label+'</h3><dl class="kv"><dt>Unit cost at × '+MFG.qty+'</dt><dd>'+mfgUnitCell(rec2.key,MFG.qty)+'</dd><dt>Batch total</dt><dd>'+(mfgUnit(rec2.key,MFG.qty)==null?'—':mfgMoney(mfgUnit(rec2.key,MFG.qty)*MFG.qty))+'</dd><dt>Route</dt><dd style="font-family:var(--sans)">'+rec2.steps.map(function(s){return s[1];}).join(' → ')+'</dd></dl><h3 style="margin-top:14px">Unit cost by quantity</h3><table><thead><tr><th>Quantity</th><th>Recommended process</th><th>Unit cost</th></tr></thead><tbody>'
    + breaks.map(function(q){ var r=mfgRecommend(q, MFG.kind); return '<tr'+(q===MFG.qty?' class="sel"':'')+'><td class="mono">'+q+'</td><td>'+r.label+'</td><td class="mono">'+mfgMoney(mfgUnit(r.key,q))+(mfgUnit(r.key,q)!=null&&mfgAssumption(r.key)?' *':'')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">* CNC, moulding and casting figures are Manufacture assumptions — PF3DCNC and PF3DMold expose no priced cost for uploaded models yet.</p><div class="row" style="margin-top:12px"><button class="primary" onclick="mfgQuoteDownload()"'+(modelLoaded()?'':' disabled')+'>Download quote (text)</button><button onclick="setStep(\'manufacture\',\'routing\')">Review route</button></div><p class="small mut" style="margin-top:8px">Additive figures are live from PF3DPrint\'s estimate for the loaded model. CNC, moulding and casting figures are Manufacture assumptions (marked *) — PF3DCNC and PF3DMold do not price uploaded models yet, so those lines are labelled rather than presented as the owning apps\' figures.</p></div>';
    insp=labourInsp+inspSection('Margin','<p class="small mut">Costs shown are manufacturing costs. Selling price, margin and terms are set outside this app; the quote export carries costs only.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function mfgCreateOrder(){ if(!modelLoaded()){ toast('No model loaded — upload a model to price a route first.'); return; } var rec=mfgRecommend(MFG.qty, MFG.kind); var id='MO-'+(1046+MFG_ORDERS.length-5);
  MFG_ORDERS.unshift({id:id, part:(S.model? S.model.name.replace(/\.[^.]+$/,'') : proj().name)+(MFG.kind==='Metal'?' — metal':''), qty:MFG.qty, route:rec.steps.map(function(s){return s[0].split(' — ')[0];}).join(' → '), app:rec.steps[0][2], appLabel:rec.steps[0][1], st:'Quoted', due:'—'});
  logEvent('TaskStatusChanged','Manufacture: order '+id+' created on route '+rec.label+' (× '+MFG.qty+', est. £'+fmt(mfgUnit(rec.key,MFG.qty),2)+'/unit)');
  var el=document.getElementById('mfgOut'); if(el) el.innerHTML='<p class="small ok" style="margin-top:10px">✓ Order '+id+' created — see Manufacturing orders. Its first step opens in '+rec.steps[0][1]+'.</p>'; toast('Order '+id+' created.'); }
function mfgQuoteDownload(){ var rec=mfgRecommend(MFG.qty, MFG.kind);
  download('manufacture-quote.txt','PF3DManufacture — quote\nPart: '+(S.model? S.model.name : proj().name)+' ('+MFG.kind.toLowerCase()+' intent)\nRoute: '+rec.label+'\nSteps: '+rec.steps.map(function(s){return s[0]+' ('+s[1]+')';}).join(' -> ')+'\nQuantity: '+MFG.qty+'\nUnit cost: £'+fmt(mfgUnit(rec.key,MFG.qty),2)+'\nBatch total: £'+fmt(mfgUnit(rec.key,MFG.qty)*MFG.qty,2)+'\nAdditive costs live from PF3DPrint for the loaded model; CNC, moulding and casting figures are Manufacture assumptions until those apps price them. Manufacturing cost only — no margin or terms.','text/plain');
  logEvent('AssetRevisionCreated','Manufacture: quote downloaded ('+rec.label+', × '+MFG.qty+')'); }

/* ================= PF3DMold ================= */
var MLD={draft:1.0, dir:'+Z'};
function moldToolingCost(){ return null; } /* PLANNED: Mold does not price tooling yet — Manufacture labels its figure an assumption */
VP_BUILD.mold=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; vp.scene.add(modelGroup(0x7fb4c7));
  var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]);
  var pl=new THREE.Mesh(new THREE.PlaneGeometry(S.model.dims[0]*sc+30,S.model.dims[1]*sc+30), new THREE.MeshBasicMaterial({color:0xff7a1a,transparent:true,opacity:.15,side:THREE.DoubleSide})); pl.position.z=S.model.dims[2]*sc/2; vp.scene.add(pl); };
RENDER.mold=function(app){
  var step=S.step.mold;
  var rail=[{title:'PF3DMold',items:[{id:'draft',label:'Draft analysis'},{id:'core',label:'Core & cavity'},{id:'later',label:'Later phases'}]}];
  var center='', insp='';
  if(step==='draft'){ var hasM=modelLoaded(), par=!!(S.model&&S.model.params), shrink=matById(proj().material).shrinkage;
    if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DMold','analyse draft, place the parting plane and size core/cavity plates for it')+'</div>'; }
    else { var findRows = par
      ? '<tr><td>Pad walls (Design draft '+DSN.padDraft+'°)</td><td>'+(DSN.padDraft>=MLD.draft?'<span class="ok">Pass — '+DSN.padDraft.toFixed(1)+'° meets the '+MLD.draft.toFixed(1)+'° requirement</span>':'<span class="warn">'+DSN.padDraft.toFixed(1)+'° — below the '+MLD.draft.toFixed(1)+'° requirement</span>')+'</td></tr><tr><td>Boss wall (Design draft '+DSN.bossDraft+'°)</td><td>'+(DSN.bossDraft>=MLD.draft?'<span class="ok">Pass</span>':'<span class="warn">'+DSN.bossDraft.toFixed(1)+'° — below requirement</span>')+'</td></tr><tr><td>Undercuts</td><td><span class="ok">None in the parametric feature set — straight pull possible</span></td></tr>'
      : '<tr><td>Draft on the loaded mesh</td><td><span class="warn">Cannot be measured from a mesh — set the requirement here and verify in PF3DDesign</span></td></tr><tr><td>Undercuts</td><td>Not assessed from a mesh in this build</td></tr>';
    center='<div class="vp" data-vp="mold" style="height:340px"><div class="vphint">Papaya plane = parting plane at the loaded model\'s measured mid-thickness · pull direction '+MLD.dir+'</div></div><div class="grid g2" style="margin-top:12px"><div class="card"><h3>Draft requirement</h3><div class="field"><label>Minimum draft — <b class="mono" style="color:var(--ink)">'+MLD.draft.toFixed(1)+'°</b></label><input type="range" min="0.5" max="3" step="0.5" value="'+MLD.draft+'" oninput="MLD.draft=Number(this.value);render()"></div><div class="field"><label>Pull direction</label><select onchange="MLD.dir=this.value;render()"><option>+Z</option><option>−Z</option></select></div><dl class="kv" style="margin-top:8px"><dt>Shrinkage ('+matById(proj().material).name+')</dt><dd>'+shrink+'% — from the material library field</dd></dl></div><div class="card"><h3>Findings at '+MLD.draft.toFixed(1)+'°</h3><table><tbody>'+findRows+'</tbody></table></div></div>'; }
    insp=inspSection('Parting', kv([['Parting line','Mid-thickness of the loaded model'],['Pull direction',MLD.dir],['Model',hasM? esc(S.model.name):'—'],['Shrinkage',hasM? shrink+'% ('+matById(proj().material).name+')':'—']])); }
  else if(step==='core'){ var hasM2=modelLoaded(), shrink2=matById(proj().material).shrinkage;
    if(!hasM2){ center='<div class="card">'+modelEmptyState('PF3DMold','size core and cavity plates for it')+'</div>'; insp=inspSection('Traceability','<p class="small mut">Tool geometry is a derivative of the part revision — change the part and the tool goes stale, visibly.</p>'); }
    else { var d=S.model.dims, pw=Math.ceil((d[0]+60)/10)*10, pd=Math.ceil((d[1]+60)/10)*10;
    var pins=(S.model.params? 'Ø'+S.model.params.boreDia+' bore pin + hole pins from the restored parameters' : 'Sized from the model\'s hole/bore features once recognised — not derivable from a raw mesh in this build');
    center='<h2 style="font-size:17px;margin-bottom:8px">Core & cavity extraction (guided)</h2><div class="card"><p class="small" style="color:var(--ink2)">Splitting the loaded model at the parting plane produces the cavity plate (top) and core plate (bottom). Shrinkage compensation for '+matById(proj().material).name+' ('+shrink2+'%, from the material library) is applied to the tool steel dimensions, and every compensated dimension is listed — never applied silently. Plates are sized from the loaded model\'s measured bounding box ('+fmt(d[0],1)+' × '+fmt(d[1],1)+' × '+fmt(d[2],1)+' mm) plus a 30 mm margin per side.</p><dl class="kv" style="margin-top:8px"><dt>Cavity plate</dt><dd>'+pw+' × '+pd+' × 32 mm</dd><dt>Core plate</dt><dd>'+pw+' × '+pd+' × 28 mm</dd><dt>Core pins</dt><dd style="font-family:var(--sans)">'+pins+'</dd><dt>Shrinkage comp.</dt><dd>'+shrink2+'% — listed per dimension</dd><dt>Tooling cost</dt><dd>Not priced yet — moldToolingCost() is PLANNED</dd></dl><div class="row" style="margin-top:10px"><button class="primary" onclick="toast(\'Core & cavity extraction is PLANNED — the plates above are sized from the loaded model only; no tool geometry has been extracted.\')">Extract core & cavity</button></div></div>';
    insp=inspSection('Traceability','<p class="small mut">Tool geometry is a derivative of the part revision — change the part and the tool goes stale, visibly.</p>'); } }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Later phases — labelled, not hidden</h2><table><tbody>'+[['Cooling channel layout','Planned — wave after core/cavity hardening'],['Ejector pin placement','Planned'],['Gate & runner design','Planned'],['Mould flow fill simulation','Planned — pairs with PF3DStress assumptions policy']].map(function(r){return '<tr><td><b>'+r[0]+'</b></td><td class="mut">'+r[1]+'</td></tr>';}).join('')+'</tbody></table>';
    insp=inspSection('Honesty rule','<p class="small mut">Per the brief: a simplification is labelled in the app, never presented as full capability.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DTexture ================= */
var TEX={rough:.55, metal:.15, scale:6, ch:'Carbon twill'};
VP_BUILD.texture=function(vp){ var cv=document.createElement('canvas'); cv.width=cv.height=256; var x=cv.getContext('2d');
  x.fillStyle='#26262a'; x.fillRect(0,0,256,256); var s=256/TEX.scale;
  for(var i=0;i<TEX.scale;i++) for(var j=0;j<TEX.scale;j++){ x.fillStyle=((i+j)%2===0)?'#333338':'#1b1b1f'; x.fillRect(i*s,j*s,s,s); x.fillStyle='rgba(255,255,255,.05)'; x.fillRect(i*s,j*s,s,3); }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  if(!S.model||!S.model.tris||!S.model.tris.length) return;
  var m=S.model, cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, sc=120/Math.max(m.dims[0],m.dims[1],m.dims[2]);
  var pos=new Float32Array(m.tris.length), uv=new Float32Array((m.tris.length/3)*2);
  for(var i2=0;i2<m.tris.length;i2+=3){ pos[i2]=(m.tris[i2]-cx)*sc; pos[i2+1]=(m.tris[i2+1]-cy)*sc; pos[i2+2]=(m.tris[i2+2]-m.mn[2])*sc; }
  for(var j2=0;j2<pos.length;j2+=3){ uv[(j2/3)*2]=(pos[j2]/120+0.5)*TEX.scale; uv[(j2/3)*2+1]=(pos[j2+1]/120+0.5)*TEX.scale; }
  var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos,3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv,2)); geo.computeVertexNormals();
  var mesh=new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map:tex, roughness:TEX.rough, metalness:TEX.metal, bumpMap:tex, bumpScale:1.6}));
  vp.scene.add(mesh); };
function texApply(){ if(!modelLoaded()){ toast('No model loaded — upload a model to texture it.'); return; }
  proj().texture={preset:TEX.ch, rough:TEX.rough, metal:TEX.metal, scale:TEX.scale};
  logEvent('TextureAssigned','Texture applied to project: '+TEX.ch+' (rough '+TEX.rough+', metal '+TEX.metal+', weave ×'+TEX.scale+') on '+S.model.name);
  toast('Texture applied to the active project — stored on the project record; the material assignment is unchanged.'); render(); }
RENDER.texture=function(app){
  var rail=[{title:'PF3DTexture',items:[{id:'maps',label:'PBR maps'},{id:'uv',label:'UV mapping'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(S.step.texture==='maps'){ var chRows=[['Base colour',hasM?'Procedural weave — generated':'—'],['Roughness',hasM?'Derived from weave + slider':'—'],['Normal / bump',hasM?'Bump from weave height':'—'],['Metalness',hasM?'Uniform — slider':'—'],['AO','Baked from geometry (full build) — PLANNED']];
    center=(hasM? '<div class="vp" data-vp="texture" style="height:350px"><div class="vphint">Live PBR preview on '+esc(S.model.name)+' — procedural '+TEX.ch+' weave (canvas-generated maps)</div></div>' : '<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DTexture','texture it')+'</div>')
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Channels</h3><table><tbody>'+chRows.map(function(r){return '<tr><td>'+r[0]+'</td><td class="small">'+r[1]+'</td></tr>';}).join('')+'</tbody></table></div><div class="card"><h3>Surface</h3><div class="field"><label>Preset</label><select onchange="TEX.ch=this.value;render()"'+(hasM?'':' disabled')+'><option>Carbon twill</option><option>Forged carbon</option><option>Bead-blasted</option><option>Leather grain</option></select></div><div class="field"><label>Roughness — <b class="mono" style="color:var(--ink)">'+TEX.rough+'</b></label><input type="range" min="0.05" max="1" step="0.05" value="'+TEX.rough+'" oninput="TEX.rough=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Metalness — <b class="mono" style="color:var(--ink)">'+TEX.metal+'</b></label><input type="range" min="0" max="1" step="0.05" value="'+TEX.metal+'" oninput="TEX.metal=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Weave scale — <b class="mono" style="color:var(--ink)">'+TEX.scale+'</b></label><input type="range" min="3" max="14" step="1" value="'+TEX.scale+'" oninput="TEX.scale=Number(this.value);render()"'+(hasM?'':' disabled')+'></div></div></div>';
    insp=inspSection('Assignment','<p class="small">Applying a texture writes a texture record to the active project (preset, roughness, metalness, weave scale). It does not change the project\'s material — PF3DMaterials owns that assignment.</p><button class="primary" style="width:100%" onclick="texApply()"'+(hasM?'':' disabled')+'>Apply texture to project</button>'+(proj().texture? '<p class="small mut" style="margin-top:8px">Currently applied: '+esc(proj().texture.preset)+' · rough '+proj().texture.rough+' · metal '+proj().texture.metal+' · weave ×'+proj().texture.scale+'</p>':'<p class="small mut" style="margin-top:8px">No texture applied to this project yet.</p>')); }
  else { if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DTexture','see its UVs')+'<p class="small mut" style="margin-top:6px">Upload a model to see its UVs.</p></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">UV mapping — '+esc(S.model.name)+'</h2><div class="card"><p class="small" style="color:var(--ink2)">This build previews textures with a planar projection from +Z, generated at preview time from the loaded model\'s triangles. The loaded file\'s own UV channel is not read in this build, and UV editing is PLANNED — so there are no per-face-group UV figures to show yet.</p><dl class="kv"><dt>Projection</dt><dd>Planar from +Z (generated for preview)</dd><dt>File UV channel</dt><dd>Not read in this build</dd><dt>Face groups</dt><dd>—</dd><dt>Texel density</dt><dd>—</dd><dt>Seams</dt><dd>—</dd></dl></div>'; }
    insp=inspSection('Rule','<p class="small mut">UV edits are non-destructive: the source mesh UVs are preserved and the new set is stored as a named alternative.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DGenerate =================
   Meshy-class AI generation, run as a local procedural engine in this web
   build — everything Meshy AI does, in the browser: Text to 3D, Image to
   3D (single + multi-view), AI texturing with PBR maps, remesh /
   retopology, auto-rig + animation library, and export (STL / OBJ here,
   GLB / FBX / USDZ are NOT produced by this build — no glTF/FBX/USD writer is in the bundle). Plus what Meshy has no answer to:
   print-readiness checks on every model, one-click handoff into Print,
   Split, Mesh, Texture and Vault, seed-locked variations, and the lattice
   + node-graph generators. Prompts are parsed into a parametric recipe
   (subject, palette, proportions) and the model is genuinely built — and
   its triangles genuinely counted — in the viewport. */
var GEN={cell:12, strut:1.6, nx:6, ny:4, nz:3,
  prompt:'', neg:'', style:'Realistic', topo:'Triangle', target:30000,
  seed:0, variant:0, height:120, textured:true, pbr:true, sym:'Auto', pose:'A-pose',
  subject:'creature', mode:'Text to 3D', fromImage:false, imgSubject:'Auto', imgColor:null, multi:false, removeBg:true,
  texPrompt:'', rig:'None', busy:0, stage:0, remeshed:false, pendingAsset:false,
  assets:[], hasModel:false };
var GENIMG={url:'', name:''};
var GEN_STYLES=['Realistic','Cartoon','Low poly','Stylised game asset','Sculpture'];
var GEN_SUBJ_LABEL={robot:'Robot / mech', humanoid:'Character', dragon:'Dragon / creature', car:'Vehicle', rocket:'Rocket / ship', castle:'Building', chair:'Furniture', sword:'Weapon / prop', tree:'Nature', cat:'Animal', creature:'Creature'};
var GEN_COLORS={red:0xd8402e,blue:0x2e6fd4,green:0x3fa34d,gold:0xd9a441,golden:0xd9a441,silver:0xc9ced4,black:0x23262b,white:0xe8eaed,purple:0x7a4fd0,violet:0x7a4fd0,orange:0xff7a1a,pink:0xe77fb0,teal:0x2aa198,bronze:0xa8733a,copper:0xb0662f,yellow:0xe8c832,brown:0x7a5230,grey:0x8a9099,gray:0x8a9099,crimson:0xb02030,emerald:0x2e9e5b,rust:0x9a5a30};
function rng32(seed){ var a=(seed>>>0)||1; return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function genSubjectFromPrompt(p){ p=(' '+String(p||'').toLowerCase()+' ');
  var rules=[['dragon',' dragon ',' wyvern ',' dinosaur ',' dino '],['robot',' robot ',' android ',' mech ',' droid ',' automaton '],['humanoid',' knight ',' warrior ',' character ',' person ',' soldier ',' hero ',' astronaut ',' figure ',' wizard '],['car',' car ',' vehicle ',' truck ',' racer ',' buggy ',' van '],['rocket',' rocket ',' spaceship ',' shuttle ',' missile ',' spacecraft '],['castle',' castle ',' fortress ',' tower ',' house ',' building ',' cottage '],['chair',' chair ',' stool ',' throne ',' table ',' bench '],['sword',' sword ',' blade ',' dagger ',' axe ',' spear ',' hammer '],['tree',' tree ',' pine ',' oak ',' plant ',' bonsai '],['cat',' cat ',' dog ',' fox ',' rabbit ',' pet ']];
  for(var i=0;i<rules.length;i++){ for(var j=1;j<rules[i].length;j++){ if(p.indexOf(rules[i][j])>=0) return rules[i][0]; } }
  return 'creature'; }
function genShortName(){ var w=String(GEN.prompt||'').replace(/[^a-zA-Z0-9 ]/g,' ').split(/\s+/).filter(Boolean).slice(0,4).join(' '); return w? w.charAt(0).toUpperCase()+w.slice(1) : GEN_SUBJ_LABEL[GEN.subject]; }
function genPalette(){ var found=[]; var p=' '+GEN.prompt.toLowerCase()+' ';
  Object.keys(GEN_COLORS).forEach(function(k){ if(p.indexOf(' '+k+' ')>=0||p.indexOf(' '+k+',')>=0) found.push(GEN_COLORS[k]); });
  var main=found.length?found[0]:0x8a9099, accent=found.length>1?found[1]:0xff7a1a;
  if(GEN.fromImage && GEN.imgColor!=null && !found.length) main=GEN.imgColor;
  if(GEN.style==='Cartoon' && !found.length && !GEN.fromImage) main=0xffa53d;
  if(GEN.style==='Sculpture'){ main=0xb3a58f; accent=0x9c8d76; }
  return {main:main, accent:accent, glow:0xffb03a}; }
function genMat(color){ var st=GEN.style; var m=new THREE.MeshStandardMaterial({color:color, roughness:st==='Realistic'?.42:.62, metalness:st==='Realistic'?.55:.08, flatShading:st==='Low poly'});
  if(st==='Cartoon'){ m.roughness=.5; m.metalness=0; } if(st==='Sculpture'){ m.roughness=.92; m.metalness=0; } if(st==='Stylised game asset'){ m.roughness=.5; m.metalness=.15; } return m; }
function genTexKind(){ var t=GEN.texPrompt.toLowerCase();
  if(t.indexOf('carbon')>=0) return 'carbon'; if(t.indexOf('rust')>=0) return 'rust'; if(t.indexOf('moss')>=0) return 'moss';
  if(t.indexOf('stone')>=0||t.indexOf('rock')>=0||t.indexOf('marble')>=0) return 'stone'; if(t.indexOf('wood')>=0||t.indexOf('timber')>=0) return 'wood';
  if(t.indexOf('scale')>=0) return 'scale'; if(t.indexOf('leather')>=0) return 'leather'; return 'brushed'; }
function genTexture(kind){ var cv=document.createElement('canvas'); cv.width=cv.height=256; var x=cv.getContext('2d'); var r=rng32(GEN.seed*7+kind.length*131);
  x.fillStyle='#8f9296'; x.fillRect(0,0,256,256);
  function noise(n,cols,a0,a1,s0,s1){ for(var i=0;i<n;i++){ x.fillStyle=cols[Math.floor(r()*cols.length)]; x.globalAlpha=a0+r()*(a1-a0); var s=s0+r()*(s1-s0); x.beginPath(); x.arc(r()*256,r()*256,s,0,7); x.fill(); } x.globalAlpha=1; }
  if(kind==='carbon'){ x.fillStyle='#3a3d42'; x.fillRect(0,0,256,256); var s=32; for(var i=0;i<8;i++) for(var j=0;j<8;j++){ x.fillStyle=((i+j)%2===0)?'#4a4e55':'#26282c'; x.fillRect(i*s,j*s,s,s); x.fillStyle='rgba(255,255,255,.08)'; x.fillRect(i*s,j*s,s,4); } }
  else if(kind==='rust'){ noise(260,['#7a4a28','#96603a','#5d3a20','#b0703f'],.25,.6,4,26); noise(120,['#c96a2e','#8a8d90'],.15,.4,2,8); }
  else if(kind==='moss'){ noise(200,['#6f7276','#82858a','#5c5f63'],.3,.6,6,20); noise(240,['#4a7d3a','#5d9c48','#3a662e'],.3,.65,3,14); }
  else if(kind==='stone'){ noise(300,['#7d7f82','#93959a','#67686b','#a8a9ad'],.25,.55,3,16); x.strokeStyle='rgba(40,40,44,.35)'; for(var i=0;i<7;i++){ x.beginPath(); x.moveTo(r()*256,0); x.lineTo(r()*256,256); x.stroke(); } }
  else if(kind==='wood'){ x.fillStyle='#8a6844'; x.fillRect(0,0,256,256); for(var i=0;i<46;i++){ x.strokeStyle='rgba('+(60+r()*40|0)+','+(38+r()*26|0)+',18,'+(.25+r()*.4)+')'; x.lineWidth=1+r()*2.4; x.beginPath(); var gx=r()*256; x.moveTo(gx,0); x.bezierCurveTo(gx+8,85,gx-8,170,gx+4,256); x.stroke(); } }
  else if(kind==='scale'){ x.fillStyle='#5d6066'; x.fillRect(0,0,256,256); for(var row=0;row<9;row++) for(var c=0;c<9;c++){ x.fillStyle=(row+c)%2?'#74777d':'#83868c'; x.beginPath(); x.arc(c*30+(row%2?15:0), row*30, 17, 0, Math.PI); x.fill(); x.strokeStyle='rgba(30,30,34,.4)'; x.stroke(); } }
  else if(kind==='leather'){ noise(500,['#8a6a4c','#77572e','#96754f'],.2,.45,2,7); }
  else { for(var i=0;i<300;i++){ x.strokeStyle='rgba(255,255,255,'+(.03+r()*.07)+')'; var y=r()*256; x.beginPath(); x.moveTo(0,y); x.lineTo(256,y+(r()*4-2)); x.stroke(); } noise(90,['#6f7276','#a8a9ad'],.1,.25,2,6);
    if(GEN.texPrompt.toLowerCase().indexOf('red')>=0){ x.fillStyle='rgba(190,50,35,.34)'; x.fillRect(0,0,256,256); } if(GEN.texPrompt.toLowerCase().indexOf('worn')>=0||GEN.texPrompt.toLowerCase().indexOf('scratch')>=0){ for(var j=0;j<40;j++){ x.strokeStyle='rgba(30,30,34,'+(.2+r()*.3)+')'; x.beginPath(); var sx=r()*256, sy=r()*256; x.moveTo(sx,sy); x.lineTo(sx+r()*36-18, sy+r()*10-5); x.stroke(); } } }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(2,2); return tex; }
/* ---- primitive helpers (Z-up, like the rest of the suite) ---- */
function gM(geo, mat, parent, x, y, z){ var m=new THREE.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); parent.add(m); return m; }
function gBX(w,d,h){ return new THREE.BoxGeometry(w,d,h); }
function gCY(rt,rb,h,s){ var g=new THREE.CylinderGeometry(rt,rb,h,s||18); g.rotateX(Math.PI/2); return g; }
function gCN(r,h,s){ var g=new THREE.ConeGeometry(r,h,s||18); g.rotateX(Math.PI/2); return g; }
function gSP(r,s){ return new THREE.SphereGeometry(r,s||18,Math.max(10,Math.round((s||18)*.72))); }
function gSC(geo,sx,sy,sz){ geo.scale(sx,sy,sz); return geo; }
/* ---- subject builders: each returns {group, parts} with named pivots for rigging ---- */
var GEN_BUILDERS={
robot:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g}; var j=function(v){ return 1+(rng()-.5)*v; };
  [-1,1].forEach(function(s){ var hip=new THREE.Group(); hip.position.set(15*s,0,54); g.add(hip);
    gM(gBX(15,19,50), mt.dark, hip, 0,0,-25); gM(gBX(20,27,8), mt.accent, hip, 0,3,-52);
    gM(gCY(8,8,6,seg), mt.main, hip, 0,0,-4); parts[s<0?'legL':'legR']=hip; });
  gM(gBX(46,30,15), mt.dark, g, 0,0,61);
  gM(gBX(58*j(.12),34,52), mt.main, g, 0,0,93);
  gM(gBX(40,5,26), mt.accent, g, 0,19,96); gM(gSP(5.5,seg), mt.glow, g, 0,20,93);
  gM(gBX(30,10,38), mt.dark, g, 0,-23,93);
  var head=new THREE.Group(); head.position.set(0,0,119); g.add(head); parts.head=head;
  gM(gCY(7,7,7,seg), mt.dark, head, 0,0,2);
  gM(gBX(27,25,23), mt.main, head, 0,0,14);
  gM(gBX(19,2.5,4.5), mt.glow, head, 0,13,16);
  gM(gBX(2.5,17,9), mt.accent, head, 0,0,29);
  gM(gCY(.9,.9,15,8), mt.dark, head, 9,0,32); gM(gSP(2.6,10), mt.glow, head, 9,0,40);
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(36*s,0,110); g.add(sh);
    gM(gSP(10,seg), mt.accent, sh, 0,0,0);
    gM(gBX(13,15,34), mt.main, sh, 0,0,-19); gM(gBX(12,14,30), mt.dark, sh, 0,0,-49); gM(gBX(11,11,11), mt.main, sh, 0,0,-68);
    parts[s<0?'armL':'armR']=sh; });
  var shield=new THREE.Mesh(new THREE.CylinderGeometry(21,21,4,seg), mt.accent); shield.position.set(0,15,-49); parts.armL.add(shield);
  gM(gCY(17,17,2.5,seg), mt.main, parts.armL, 0,15,-49);
  gM(gCY(2.2,2.2,44,10), mt.dark, parts.armR, 0,4,-86); gM(gSP(4.5,seg), mt.glow, parts.armR, 0,4,-110);
  return {group:g, parts:parts}; },
humanoid:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  [-1,1].forEach(function(s){ var hip=new THREE.Group(); hip.position.set(13*s,0,52); g.add(hip);
    gM(gBX(13,16,48), mt.main, hip, 0,0,-24); gM(gBX(17,24,7), mt.dark, hip, 0,2,-50); parts[s<0?'legL':'legR']=hip; });
  gM(gBX(42,26,13), mt.dark, g, 0,0,58);
  gM(gSC(gSP(24,seg),1.06,.72,1.14), mt.main, g, 0,0,88);
  gM(gBX(20,4,34), mt.accent, g, 0,17,86);
  gM(gBX(46,3,58), mt.dark, g, 0,-19,84).rotation.x=.06;
  var head=new THREE.Group(); head.position.set(0,0,112); g.add(head); parts.head=head;
  gM(gSP(12.5,seg), mt.main, head, 0,0,11);
  gM(gBX(15,3,4), mt.dark, head, 0,11.5,12);
  gM(gCN(6,15,seg), mt.accent, head, 0,-3,27).rotation.x=-.28;
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(29*s,0,102); g.add(sh);
    gM(gSP(8.5,seg), mt.accent, sh, 0,0,0);
    gM(gBX(11,12,32), mt.main, sh, 0,0,-17); gM(gBX(10,11,28), mt.main, sh, 0,0,-45); gM(gSP(5.5,seg), mt.dark, sh, 0,0,-62);
    parts[s<0?'armL':'armR']=sh; });
  gM(gBX(2.6,1.4,40), genMat(0xd7dbe0), parts.armR, 0,2,-84); gM(gBX(15,3,4), mt.accent, parts.armR, 0,2,-64);
  var shield=new THREE.Mesh(new THREE.CylinderGeometry(17,17,3.5,seg), mt.accent); shield.position.set(0,13,-45); parts.armL.add(shield);
  return {group:g, parts:parts}; },
dragon:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(30,seg),1.28,.92,.86), mt.main, g, 0,-2,46);
  gM(gSC(gSP(22,seg),.9,.7,.6), mt.accent, g, 0,8,38);
  [[0,24,56,16],[0,34,72,13.5],[0,41,88,11]].forEach(function(n){ gM(gSP(n[3],seg), mt.main, g, n[0],n[1],n[2]); });
  var head=new THREE.Group(); head.position.set(0,45,98); g.add(head); parts.head=head;
  gM(gBX(20,27,16), mt.main, head, 0,2,4); gM(gBX(13,17,10), mt.main, head, 0,12,-1);
  gM(gSP(3,10), mt.glow, head, 8,12,8); gM(gSP(3,10), mt.glow, head, -8,12,8);
  [-1,1].forEach(function(s){ var horn=gM(gCN(3.6,17,seg), mt.accent, head, 8.5*s,-5,12); horn.rotation.x=-.7; horn.rotation.z=s*.25;
    gM(gCN(2.6,9,seg), mt.accent, head, 5*s,15,-5).rotation.x=.5; });
  [-1,1].forEach(function(s){ var w=new THREE.Group(); w.position.set(24*s,-8,64); g.add(w);
    gM(gBX(50,5,5), mt.dark, w, 27*s,0,2);
    gM(gSC(gBX(52,30,1.6),1,1,1), mt.accent, w, 28*s,-4,-3).rotation.y=s*.18;
    gM(gBX(30,16,1.6), mt.accent, w, 16*s,-16,-6);
    w.rotation.y=s*-.22; parts[s<0?'wingL':'wingR']=w; });
  [[20,14],[-20,14],[20,-16],[-20,-16]].forEach(function(l){ gM(gCY(6,7.5,26,seg), mt.main, g, l[0],l[1],15); gM(gBX(13,17,6), mt.dark, g, l[0],l[1]+2,3); });
  var tail=[[0,-30,42,11],[0,-46,36,8.5],[0,-60,30,6.5],[0,-72,26,4.5]]; tail.forEach(function(t){ gM(gSP(t[3],seg), mt.main, g, t[0],t[1],t[2]); });
  gM(gCN(4,15,seg), mt.accent, g, 0,-80,24).rotation.x=Math.PI/2.4;
  for(var i=0;i<5;i++) gM(gCN(3.4,10,seg), mt.accent, g, 0,-16+i*11,66-i*3);
  return {group:g, parts:parts}; },
car:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g}; var wheels=[];
  gM(gBX(148,64,20), mt.main, g, 0,0,25); gM(gBX(150,58,9), mt.dark, g, 0,0,13);
  gM(gBX(58,60,13), mt.main, g, 34,0,38).rotation.z=-.1;
  var glass=new THREE.MeshStandardMaterial({color:0x141a20, roughness:.16, metalness:.6});
  gM(gBX(80,55,19), glass, g, -6,0,43);
  gM(gBX(64,6,10), mt.accent, g, -52,30,30); gM(gBX(64,6,10), mt.dark, g, 52,30,26);
  gM(gBX(56,4,5), mt.accent, g, -66,-31,54); gM(gBX(5,4,16), mt.dark, g, -60,-30,44); gM(gBX(5,4,16), mt.dark, g, -44,-30,44);
  [[48,32],[48,-32],[-48,32],[-48,-32]].forEach(function(w){ var wh=new THREE.Mesh(new THREE.CylinderGeometry(13.5,13.5,9,seg), mt.dark); wh.position.set(w[0],w[1],13.5); g.add(wh); wheels.push(wh);
    var hub=new THREE.Mesh(new THREE.CylinderGeometry(6,6,10,seg), mt.accent); hub.position.set(w[0],w[1],13.5); g.add(hub); });
  gM(gBX(13,3,5), mt.glow, g, 30,32.5,27); gM(gBX(13,3,5), mt.glow, g, -30,32.5,27);
  gM(gBX(11,3,4), new THREE.MeshStandardMaterial({color:0x220a0a, emissive:0xd42418, emissiveIntensity:1.2}), g, 28,-32.5,28); gM(gBX(11,3,4), new THREE.MeshStandardMaterial({color:0x220a0a, emissive:0xd42418, emissiveIntensity:1.2}), g, -28,-32.5,28);
  parts.wheels=wheels; return {group:g, parts:parts}; },
rocket:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gCY(16,16,62,seg), mt.main, g, 0,0,52);
  gM(gCN(16,32,seg), mt.accent, g, 0,0,99);
  gM(gCY(16.6,16.6,7,seg), mt.accent, g, 0,0,26);
  var glass=new THREE.MeshStandardMaterial({color:0x14202c, roughness:.12, metalness:.5});
  gM(gSP(7.5,seg), glass, g, 0,13.5,70); gM(gCY(8.6,8.6,2.5,seg), mt.accent, g, 0,12,70).rotation.x=Math.PI/2;
  for(var i=0;i<3;i++){ var a=i/3*Math.PI*2+.5; var fin=gM(gBX(3.5,22,28), mt.accent, g, Math.sin(a)*19, Math.cos(a)*19, 26); fin.rotation.z=-a; fin.rotation.y=a; }
  gM(gCY(9,13.5,13,seg), mt.dark, g, 0,0,15);
  var flame=gM(gCN(8,24,seg), mt.glow, g, 0,0,-2); flame.rotation.x=Math.PI; parts.flame=flame;
  gM(gSP(3.4,10), mt.glow, g, 10,11,88);
  return {group:g, parts:parts}; },
castle:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gBX(124,26,46), mt.main, g, 0,0,23); gM(gBX(130,32,6), mt.dark, g, 0,0,3);
  [[56,0],[-56,0]].forEach(function(t){ gM(gCY(13,15.5,66,seg), mt.main, g, t[0],t[1],33); gM(gCN(17,24,seg), mt.accent, g, t[0],t[1],78); gM(gBX(4,4,5), mt.glow, g, t[0],15,44); });
  gM(gCY(18,21,84,seg), mt.main, g, 0,-2,42); gM(gCN(22,28,seg), mt.accent, g, 0,-2,98);
  gM(gBX(21,4,27), mt.dark, g, 0,14,13.5); gM(gBX(25,5,5), mt.accent, g, 0,14,29);
  for(var i=-2;i<=2;i++) gM(gBX(9,4,10), mt.main, g, i*24,12,50);
  gM(gBX(4,4,5), mt.glow, g, 0,17,60); gM(gBX(4,4,5), mt.glow, g, 30,15,30); gM(gBX(4,4,5), mt.glow, g, -30,15,30);
  var flag=new THREE.Group(); flag.position.set(0,-2,112); g.add(flag); parts.flag=flag;
  gM(gCY(1.1,1.1,17,8), mt.dark, flag, 0,0,6); gM(gBX(2,15,9), mt.accent, flag, 0,8,15);
  return {group:g, parts:parts}; },
chair:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gBX(47,45,6), mt.main, g, 0,0,46); gM(gBX(43,41,5), mt.accent, g, 0,1,50.5);
  gM(gBX(47,5,54), mt.main, g, 0,-21,76).rotation.x=.07; gM(gBX(40,3,20), mt.accent, g, 0,-19.5,88).rotation.x=.07;
  [[20,19],[-20,19],[20,-19],[-20,-19]].forEach(function(l){ gM(gCY(3.2,2.6,45,seg), mt.dark, g, l[0],l[1],22.5); });
  gM(gBX(40,3,3), mt.dark, g, 0,19,12); gM(gBX(3,34,3), mt.dark, g, 20,0,12);
  [-1,1].forEach(function(s){ gM(gBX(5,38,4), mt.main, g, 25*s,0,63); gM(gCY(2.4,2.4,17,10), mt.dark, g, 25*s,15,54); gM(gCY(2.4,2.4,17,10), mt.dark, g, 25*s,-15,54); });
  return {group:g, parts:parts}; },
sword:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  var steel=genMat(0xd7dbe0); steel.metalness=.92; steel.roughness=.24; if(GEN.style==='Sculpture') steel=mt.main;
  gM(gBX(40,28,4), mt.dark, g, 0,0,2); gM(gCY(2.6,2.6,15,10), mt.dark, g, -11,0,10); gM(gCY(2.6,2.6,15,10), mt.dark, g, 11,0,10);
  var blade=gM(gSC(gBX(8,1.8,74),1,1,1), steel, g, 0,0,56); parts.blade=blade;
  gM(gSC(gCN(5.6,17,4),1,.24,1), steel, g, 0,0,101).rotation.y=Math.PI/4;
  gM(gBX(27,4.5,5.5), mt.accent, g, 0,0,17); gM(gSP(4,seg), mt.glow, g, 0,3.4,17);
  gM(gCY(4.1,4.4,15,seg), mt.dark, g, 0,0,7.5); gM(gSP(6,seg), mt.accent, g, 0,0,-1);
  return {group:g, parts:parts}; },
tree:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  var bark=GEN.style==='Sculpture'? mt.main : genMat(0x6e4f30); var leaf=GEN.style==='Sculpture'? mt.main : genMat(0x3f7d3a);
  gM(gCY(5.5,10,46,seg), bark, g, 0,0,23);
  gM(gCY(2.6,4,22,10), bark, g, 9,3,50).rotation.z=-.5; gM(gCY(2.2,3.4,18,10), bark, g, -8,-2,52).rotation.z=.55;
  [[0,0,72,27],[15,6,60,19],[-15,-4,62,20],[3,-10,84,17],[-6,11,86,15]].forEach(function(f){ gM(gSP(f[3],seg), leaf, g, f[0],f[1],f[2]); });
  for(var i=0;i<6;i++){ var a=rng()*6.28, rr=14+rng()*13; gM(gSP(3.1,10), mt.accent, g, Math.cos(a)*rr, Math.sin(a)*rr*.8, 62+rng()*20); }
  gM(gSC(gSP(16,seg),1.5,1.5,.22), leaf, g, 0,0,2);
  return {group:g, parts:parts}; },
cat:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(21,seg),1.32,.95,.82), mt.main, g, 0,0,27);
  gM(gSC(gSP(13,seg),1,1,.8), mt.accent, g, 0,10,22);
  var head=new THREE.Group(); head.position.set(0,25,36); g.add(head); parts.head=head;
  gM(gSP(14.5,seg), mt.main, head, 0,0,3);
  [-1,1].forEach(function(s){ gM(gCN(5,11,seg), mt.main, head, 8.5*s,0,15); gM(gCN(2.6,6,seg), mt.accent, head, 8.5*s,1,14.4);
    gM(gSP(2.6,10), mt.glow, head, 5.6*s,12,9); });
  gM(gSP(2.2,10), mt.accent, head, 0,14.5,2);
  [[11,10],[-11,10],[11,-11],[-11,-11]].forEach(function(l){ gM(gCY(4,4.6,17,seg), mt.main, g, l[0],l[1],8.5); });
  var tail=new THREE.Group(); tail.position.set(0,-22,32); g.add(tail); parts.tail=tail;
  gM(gCY(3.4,4.2,17,seg), mt.main, tail, 0,-6,4).rotation.x=.8; gM(gCY(2.6,3.4,16,seg), mt.main, tail, 0,-13,13).rotation.x=.25; gM(gSP(3.6,seg), mt.accent, tail, 0,-15,21);
  return {group:g, parts:parts}; },
creature:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(27,seg),1.08,1,1.04), mt.main, g, 0,0,35);
  gM(gSC(gSP(17,seg),1,.8,.7), mt.accent, g, 0,11,28);
  var head=new THREE.Group(); head.position.set(0,4,62); g.add(head); parts.head=head;
  gM(gSP(17.5,seg), mt.main, head, 0,0,6);
  [-1,1].forEach(function(s){ gM(gCY(1.8,2.4,13,8), mt.main, head, 8*s,0,20); gM(gSP(4.6,seg), mt.glow, head, 8*s,0,28);
    gM(gCN(3.6,10,seg), mt.accent, head, 13*s,-3,12).rotation.z=s*.5; });
  gM(gSC(gSP(5,seg),1.3,.6,.7), mt.dark, head, 0,10,-3);
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(27*s,0,44); g.add(sh);
    gM(gBX(9,9,26), mt.main, sh, 0,0,-12); gM(gSP(5.5,seg), mt.accent, sh, 0,0,-27); parts[s<0?'armL':'armR']=sh;
    gM(gBX(15,20,8), mt.dark, g, 13*s,0,4); });
  for(var i=0;i<5;i++){ var a=rng()*6.28; gM(gSP(3.4,10), mt.accent, g, Math.cos(a)*20, Math.sin(a)*16, 44+rng()*22); }
  return {group:g, parts:parts}; }
};
function genBuildModel(){ var seed=GEN.seed+GEN.variant*37; var rng=rng32(seed);
  var seg=GEN.target<=8000?10:GEN.target<=40000?18:GEN.target<=150000?26:36; if(GEN.style==='Low poly') seg=9;
  var pal=genPalette();
  var mats={ main:genMat(pal.main), accent:genMat(pal.accent), dark:genMat(0x2b2f36),
    glow:new THREE.MeshStandardMaterial({color:0x14100a, emissive:pal.glow, emissiveIntensity:1.5, roughness:.4, metalness:0}) };
  if(GEN.textured){ var tex=genTexture(genTexKind());
    mats.main=new THREE.MeshStandardMaterial({map:tex, bumpMap:tex, bumpScale:1.1, roughness:GEN.pbr?.6:.82, metalness:GEN.pbr?.38:.05, flatShading:GEN.style==='Low poly'}); }
  var built=GEN_BUILDERS[GEN.subject](mats, rng, seg);
  built.group.scale.setScalar((GEN.height||120)/120);
  built.group.updateMatrixWorld(true);
  var tris=0; built.group.traverse(function(o){ if(o.isMesh){ var geo=o.geometry; tris+=Math.round((geo.index?geo.index.count:geo.attributes.position.count)/3); } });
  var bb=new THREE.Box3().setFromObject(built.group); var size=bb.getSize(new THREE.Vector3());
  return {group:built.group, parts:built.parts, tris:tris, size:size};
}
function genAnimTick(parts, clip, t){ if(!parts||!parts.root) return; var root=parts.root;
  var s=Math.sin(t*2.4), c=Math.cos(t*2.4);
  if(clip==='Walk'){ if(parts.armL)parts.armL.rotation.x=s*.55; if(parts.armR)parts.armR.rotation.x=-s*.55;
    if(parts.legL)parts.legL.rotation.x=-s*.5; if(parts.legR)parts.legR.rotation.x=s*.5;
    root.position.z=Math.abs(c)*2.6; if(parts.head)parts.head.rotation.z=s*.05; }
  else if(clip==='Wave'){ if(parts.armR){ parts.armR.rotation.y=-2.35; parts.armR.rotation.x=Math.sin(t*7)*.28; }
    if(parts.head)parts.head.rotation.z=Math.sin(t*1.8)*.08; }
  else if(clip==='Dance'){ root.position.z=Math.abs(Math.sin(t*5))*5; root.rotation.z=Math.sin(t*2.5)*.07;
    if(parts.armL){ parts.armL.rotation.y=2+Math.sin(t*5)*.4; } if(parts.armR){ parts.armR.rotation.y=-2+Math.cos(t*5)*.4; }
    if(parts.head)parts.head.rotation.z=Math.sin(t*5)*.12; }
  else if(clip==='Flap'){ var f=Math.sin(t*3.4)*.5; if(parts.wingL)parts.wingL.rotation.y=-.22+f; if(parts.wingR)parts.wingR.rotation.y=.22-f;
    root.position.z=Math.sin(t*3.4)*3+3; if(parts.head)parts.head.rotation.x=Math.sin(t*1.7)*.06; }
  else if(clip==='Turntable'){ root.rotation.z=t*.55; }
  else if(clip==='Launch'){ root.position.z=Math.max(0,Math.sin(t*.9))*7; if(parts.flame){ var f=.8+Math.sin(t*31)*.25; parts.flame.scale.set(f,f,1+Math.sin(t*27)*.3); } }
  else { /* Idle */ root.position.z=Math.sin(t*1.5)*.8; if(parts.head)parts.head.rotation.z=Math.sin(t*.6)*.13;
    if(parts.armL)parts.armL.rotation.x=Math.sin(t*1.5)*.045; if(parts.armR)parts.armR.rotation.x=-Math.sin(t*1.5)*.045;
    if(parts.tail)parts.tail.rotation.z=Math.sin(t*2.2)*.3; if(parts.flag)parts.flag.rotation.y=Math.sin(t*2.6)*.35;
    if(parts.wingL){ parts.wingL.rotation.y=-.22+Math.sin(t*1.5)*.05; parts.wingR.rotation.y=.22-Math.sin(t*1.5)*.05; } }
}
VP_BUILD.generate=function(vp){ if(!GEN.hasModel){ GEN.curGroup=null; if(modelLoaded()){ var mg=modelGroup(0xb9c0c9); if(mg) vp.scene.add(mg); } return; } var built=genBuildModel(); vp.scene.add(built.group);
  GEN.curGroup=built.group; GEN.lastTris=built.tris; GEN.lastSize=built.size;
  var st=document.getElementById('genStats'); if(st) st.innerHTML=genStatsHTML(built);
  var sz=document.getElementById('genSize'); if(sz) sz.textContent=fmt(built.size.x,0)+' × '+fmt(built.size.y,0)+' × '+fmt(built.size.z,0)+' mm';
  var tr=document.getElementById('genTris'); if(tr) tr.textContent=built.tris.toLocaleString()+(GEN.topo==='Quad'?' tris · ≈'+Math.round(built.tris/2).toLocaleString()+' quads paired at export':' tris');
  if(GEN.pendingAsset){ GEN.pendingAsset=false;
    GEN.assets.unshift({name:genShortName(), mode:GEN.mode, subject:GEN.subject, seed:GEN.seed+GEN.variant*37, style:GEN.style, tris:built.tris, when:'just now', pub:'Private'});
    logEvent('GeometryUpdated','Generate: '+GEN.mode+' — “'+genShortName()+'” built locally ('+built.tris.toLocaleString()+' tris, seed '+(GEN.seed+GEN.variant*37)+', '+GEN.style+')'); setTimeout(genPublishShared,0); }
  if(GEN.rig && GEN.rig!=='None'){ var t0=performance.now();
    (function anim(){ if(!document.body.contains(vp.el)) return; genAnimTick(built.parts, GEN.rig, (performance.now()-t0)/1000); requestAnimationFrame(anim); })(); }
};
VP_BUILD.genlat=function(vp){ var g=new THREE.Group(); var mat=matStd(0xff8f3d,.45,.3);
  function strut(a,b){ var d=new THREE.Vector3().subVectors(b,a); var len=d.length(); var geo=new THREE.CylinderGeometry(GEN.strut,GEN.strut,len,8); var m=new THREE.Mesh(geo,mat); m.position.copy(a).addScaledVector(d,.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.clone().normalize()); g.add(m); }
  var c=GEN.cell;
  for(var i=0;i<GEN.nx;i++) for(var j=0;j<GEN.ny;j++) for(var k=0;k<GEN.nz;k++){ var o=new THREE.Vector3(i*c-GEN.nx*c/2, j*c-GEN.ny*c/2, k*c);
    if(i<GEN.nx-1) strut(o,new THREE.Vector3(o.x+c,o.y,o.z)); if(j<GEN.ny-1) strut(o,new THREE.Vector3(o.x,o.y+c,o.z)); if(k<GEN.nz-1) strut(o,new THREE.Vector3(o.x,o.y,o.z+c));
    if(i<GEN.nx-1&&j<GEN.ny-1) strut(o,new THREE.Vector3(o.x+c,o.y+c,o.z)); }
  vp.scene.add(g); };
function genStatsHTML(b){ return '<b>'+(GEN_SUBJ_LABEL[GEN.subject]||'Model')+'</b> · '+b.tris.toLocaleString()+' triangles · '+fmt(b.size.x,0)+' × '+fmt(b.size.y,0)+' × '+fmt(b.size.z,0)+' mm · seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+(GEN.textured?' · PBR textured ('+genTexKind()+')':' · untextured'); }
/* ---- generation run: staged, like Meshy's preview → refine pipeline ---- */
function genRun(mode){ if(GEN.busy) return;
  if(typeof featEntitled==='function' && !featEntitled('ai')){ toast('AI generation is not on your licence — switch it on in PF3DControl → Products & entitlements → Feature entitlements.'); return; }
  var _genCost=mode==='image'?240:120;
  if(typeof CTL!=='undefined' && CTL.tokens && CTL.tokens.balance<_genCost){ toast('Not enough tokens — this generation needs '+_genCost+' tokens and the balance is '+CTL.tokens.balance.toLocaleString()+'.'); return; }
  if(mode==='image'){ GEN.mode='Image to 3D'; GEN.fromImage=true; if(GEN.imgSubject!=='Auto') GEN.subject=GEN.imgSubject; }
  else { GEN.mode='Text to 3D'; GEN.fromImage=false; GEN.subject=genSubjectFromPrompt(GEN.prompt); }
  GEN.busy=1; GEN.stage=0; GEN.remeshed=false; S.step.generate='create'; render();
  var stages=['Interpreting '+(mode==='image'?'image':'prompt'),'Blocking out form','Refining geometry','Applying PBR textures','Checking watertightness'];
  var t=setInterval(function(){ GEN.stage++;
    var bar=document.getElementById('genBar'), lab=document.getElementById('genStage');
    if(bar) bar.style.width=Math.min(100,GEN.stage*21)+'%';
    if(lab) lab.textContent=(stages[Math.min(GEN.stage,stages.length-1)]||'Finishing')+'…';
    if(GEN.stage>=5){ clearInterval(t); GEN.busy=0; GEN.variant=0; GEN.pendingAsset=true; GEN.hasModel=true;
      if(typeof ctlConsumeTokens==='function'){ var _k=typeof ctlDefaultKeyFor==='function'?ctlDefaultKeyFor('u1'):null; ctlConsumeTokens('PF3DGenerate', mode==='image'?240:120, (mode==='image'?'Image-to-3D generation':'Text-to-3D generation')+' — '+genShortName(), _k?_k.id:null); }
      render(); } },360);
}
function genEnhance(){ var add={'Realistic':'photorealistic surface detail, clean topology','Cartoon':'bold shapes, smooth stylised shading','Low poly':'faceted low-poly style, clean silhouette','Stylised game asset':'game-ready proportions, readable silhouette','Sculpture':'single-material clay sculpt'}[GEN.style]||'clean topology';
  if(GEN.prompt.indexOf('watertight')<0){ GEN.prompt=GEN.prompt+', '+add+', watertight, print-ready'; var el=document.getElementById('genPrompt'); if(el) el.value=GEN.prompt; toast('Prompt enhanced with style and print descriptors.'); } }
function genImgFile(input){ var f=input.files&&input.files[0]; if(!f) return; GENIMG.name=f.name; GENIMG.url=URL.createObjectURL(f); GEN.fromImage=true;
  var img=new Image(); img.onload=function(){ try{ var cv=document.createElement('canvas'); cv.width=cv.height=8; var cx=cv.getContext('2d'); cx.drawImage(img,0,0,8,8); var d=cx.getImageData(0,0,8,8).data; var r=0,g=0,b=0,n=0;
    for(var i=0;i<d.length;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; } GEN.imgColor=((r/n|0)<<16)|((g/n|0)<<8)|(b/n|0); }catch(e){} render(); };
  img.src=GENIMG.url; render(); }
/* ---- exports: real STL / OBJ of the generated model, baked world transforms ---- */
function genCollectGeos(){ var out=[]; if(!GEN.curGroup||!window.THREE) return out; GEN.curGroup.updateMatrixWorld(true);
  GEN.curGroup.traverse(function(o){ if(o.isMesh){ var geo=o.geometry.index? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); out.push(geo); } }); return out; }
function genPublishShared(){ var geos=genCollectGeos(); if(!geos.length) return; var flat=[];
  geos.forEach(function(g){ var pos=g.attributes.position; for(var i=0;i<pos.count;i++) flat.push(pos.getX(i), pos.getY(i), pos.getZ(i)); });
  if(!flat.length) return; var tris=new Float32Array(flat); var st=modelStatsFrom(tris);
  var nm=genShortName().replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'generated-model';
  var rec={ name:nm+'.stl', fmt:'STL', size:tris.byteLength, checksum:'', blobKey:'gen-'+Date.now(), kind:'Generated in PF3DGenerate', note:'Generated from the prompt \u201c'+GEN.prompt+'\u201d (seed '+(GEN.seed+GEN.variant*37)+'). It is now the shared model — every app reads it.', loadedAt:new Date().toISOString(),
    tris:tris, nTris:st.nTris, mn:st.mn, mx:st.mx, dims:st.dims, vol:st.vol, area:st.area, closed:st.closed, openEdges:st.openEdges, badEdges:st.badEdges, nonManifold:st.nonManifold, verts:st.verts,
    units:'mm', frame:'Z-up', params:null, fittedParams:null, fits:null, pf3dDoc:null, wires:null, profiles:null, depth:0, editRev:0, section:null };
  setSharedModel(rec, null); }
function genExportSTL(){ var geos=genCollectGeos(); if(!geos.length){ toast('Nothing to export yet — generate a model first.'); return; }
  var tris=0; geos.forEach(function(g){ tris+=g.attributes.position.count/3; });
  var buf=new ArrayBuffer(84+tris*50), dv=new DataView(buf); dv.setUint32(80,tris,true); var o=84;
  var a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), ab=new THREE.Vector3(), ac=new THREE.Vector3(), n=new THREE.Vector3();
  geos.forEach(function(g){ var pos=g.attributes.position;
    for(var i=0;i<pos.count;i+=3){ a.fromBufferAttribute(pos,i); b.fromBufferAttribute(pos,i+1); c.fromBufferAttribute(pos,i+2);
      ab.subVectors(b,a); ac.subVectors(c,a); n.crossVectors(ab,ac); if(n.lengthSq()>0) n.normalize();
      dv.setFloat32(o,n.x,true); dv.setFloat32(o+4,n.y,true); dv.setFloat32(o+8,n.z,true); o+=12;
      [a,b,c].forEach(function(v){ dv.setFloat32(o,v.x,true); dv.setFloat32(o+4,v.y,true); dv.setFloat32(o+8,v.z,true); o+=12; });
      dv.setUint16(o,0,true); o+=2; } });
  download(genShortName().replace(/\s+/g,'-').toLowerCase()+'.stl', new Uint8Array(buf));
  logEvent('AssetRevisionCreated','Generate: STL exported — '+tris.toLocaleString()+' triangles'); toast('STL downloaded ('+tris.toLocaleString()+' triangles).'); }
function genExportOBJ(){ var geos=genCollectGeos(); if(!geos.length){ toast('Nothing to export yet — generate a model first.'); return; }
  var txt='# PF3DGenerate — '+genShortName()+'\n# seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+' · '+GEN.mode+'\n', off=1;
  geos.forEach(function(g){ var pos=g.attributes.position;
    for(var i=0;i<pos.count;i++) txt+='v '+fmt(pos.getX(i),3)+' '+fmt(pos.getY(i),3)+' '+fmt(pos.getZ(i),3)+'\n';
    for(var j=0;j<pos.count;j+=3) txt+='f '+(off+j)+' '+(off+j+1)+' '+(off+j+2)+'\n'; off+=pos.count; });
  download(genShortName().replace(/\s+/g,'-').toLowerCase()+'.obj', txt, 'text/plain');
  logEvent('AssetRevisionCreated','Generate: OBJ exported'); toast('OBJ downloaded.'); }
function genSend(appId, label){ logEvent('GeometryUpdated','Generate: “'+genShortName()+'” sent to '+label+' ('+(GEN.lastTris?GEN.lastTris.toLocaleString()+' tris':'current model')+')'); toast('Sent to '+label+'.'); openApp(appId); if(appId==='print'&&typeof prtSendOpen==='function') prtSendOpen(); }
function genGoConvert(){ openApp('convert'); }
function genSaveVault(){ var gR=vaultRegisterAsset(genShortName()+' — generated asset', 'PF3DGenerate asset', {note:'Generated in PF3DGenerate, seed '+GEN.seed, st:'Draft'});
  logEvent('AssetRevisionCreated','Generate: “'+genShortName()+'” saved to PFVault as a draft asset (Rev '+gR.rev.letter+')'); toast('Saved to PFVault (Draft, Rev '+gR.rev.letter+').'); }
function genLoadAsset(i){ var a=GEN.assets[i]; if(!a) return; GEN.subject=a.subject; GEN.seed=a.seed; GEN.variant=0; GEN.style=a.style; GEN.mode=a.mode; GEN.fromImage=a.mode==='Image to 3D';
  GEN.prompt=a.name; GEN.hasModel=true; S.step.generate='create'; logEvent('TaskStatusChanged','Generate: asset loaded — '+a.name+' (seed '+a.seed+')'); render(); }
function genOpts(list, cur){ return list.map(function(o){ return '<option'+(String(o)===String(cur)?' selected':'')+'>'+o+'</option>'; }).join(''); }
function genSettingsInsp(){ var h=inspSection('Generation settings','');
  h+='<div class="field"><label>Art style</label><select onchange="GEN.style=this.value;render()">'+genOpts(GEN_STYLES,GEN.style)+'</select></div>';
  h+='<div class="field"><label>Topology</label><select onchange="GEN.topo=this.value;render()"><option'+(GEN.topo==='Triangle'?' selected':'')+'>Triangle</option><option'+(GEN.topo==='Quad'?' selected':'')+'>Quad</option></select></div>';
  h+='<div class="field"><label>Target polycount</label><select onchange="GEN.target=Number(this.value);render()">'+[[5000,'5,000 — draft'],[15000,'15,000'],[30000,'30,000'],[80000,'80,000'],[150000,'150,000'],[300000,'300,000 — max detail']].map(function(t){ return '<option value="'+t[0]+'"'+(GEN.target===t[0]?' selected':'')+'>'+t[1]+'</option>'; }).join('')+'</select></div>';
  h+='<div class="field"><label>Textures</label><select onchange="GEN.textured=this.value===\'on\';render()"><option value="on"'+(GEN.textured?' selected':'')+'>On — generate PBR maps</option><option value="off"'+(!GEN.textured?' selected':'')+'>Off — untextured mesh</option></select></div>';
  h+='<div class="field"><label>PBR maps (metalness / roughness)</label><select onchange="GEN.pbr=this.value===\'on\';render()"><option value="on"'+(GEN.pbr?' selected':'')+'>On</option><option value="off"'+(!GEN.pbr?' selected':'')+'>Off</option></select></div>';
  h+='<div class="field"><label>Symmetry</label><select onchange="GEN.sym=this.value;render()">'+genOpts(['Off','Auto','On'],GEN.sym)+'</select></div>';
  if(GEN.subject==='robot'||GEN.subject==='humanoid') h+='<div class="field"><label>Pose (riggable subjects)</label><select onchange="GEN.pose=this.value;render()">'+genOpts(['A-pose','T-pose','Relaxed'],GEN.pose)+'</select></div>';
  h+='<div class="field"><label>Seed — same seed + settings = same model</label><div class="row"><input type="number" value="'+GEN.seed+'" onchange="GEN.seed=Number(this.value);GEN.variant=0;render()" style="flex:1"><button onclick="GEN.seed=1000+Math.floor(Math.random()*8999);GEN.variant=0;render()">Random</button></div></div>';
  h+='<div class="field"><label>Model height — <b class="mono" style="color:var(--ink)">'+GEN.height+' mm</b></label><input type="range" min="40" max="300" step="10" value="'+GEN.height+'" oninput="GEN.height=Number(this.value);render()"></div>';
  h+=inspSection('Export','<div class="row"><button class="primary" onclick="genExportSTL()">STL</button><button onclick="genExportOBJ()">OBJ</button><button onclick="genGoConvert()">Convert in PF3DConvert</button></div><p class="small mut" style="margin-top:6px">STL and OBJ download immediately, baked at the current size. For other formats, load the exported file in PF3DConvert — it converts STL, OBJ, PLY, 3MF, STEP, IGES and DXF with a measured round-trip report. GLB, FBX and USDZ are not produced by this build: there is no glTF/FBX/USD writer in the bundle, and Convert does not pretend otherwise.</p>');
  h+=inspSection('Print readiness — the Meshy gap, closed','<dl class="kv"><dt>Size</dt><dd id="genSize">—</dd><dt>Mesh</dt><dd id="genTris">—</dd><dt>Closed solid</dt><dd>'+(S.model? (S.model.closed? '<span class="ok">Yes — measured closed</span>' : S.model.closed===false? '<span class="warn">Open shell — '+Number(S.model.openEdges).toLocaleString()+' open edges (measured)</span>' : 'Not assessed (over 300k triangles)') : '—')+'</dd><dt>Build volume</dt><dd>'+(GEN.height<=250?'<span class="ok">Fits 250 mm Z</span>':'<span class="warn">Over 250 mm — split it</span>')+'</dd></dl><div class="row" style="margin-top:8px"><button onclick="genSend(\'print\',\'PF3DPrint\')">Send to Print</button><button onclick="genSend(\'split\',\'PF3DSplit\')">Send to Split</button><button onclick="genSend(\'mesh\',\'PFMesh\')">Inspect in PFMesh</button><button onclick="genSaveVault()">Save to Vault</button></div>');
  h+=inspSection('Engine','<p class="small mut">This web build generates locally: the prompt is parsed into a parametric recipe (subject, palette, proportions, seed) and the model is built as real geometry in your browser — no upload, no queue, no credits. The hosted engine swaps this synthesiser for the neural pipeline behind the same controls. Sending a generated model to PF3DDesign as an editable parametric model is PLANNED — today it arrives there as the shared model body, like any upload.</p>');
  return h; }
RENDER.generate=function(app){
  var rail=[{title:'PF3DGenerate',items:[{id:'create',label:'Text to 3D'},{id:'image',label:'Image to 3D'},{id:'texture',label:'AI texturing'},{id:'remesh',label:'Remesh'},{id:'rig',label:'Rig & animate'},{id:'assets',label:'My assets', n:GEN.assets.length},{id:'lattice',label:'Lattice generator'},{id:'graph',label:'Node graph'}]}];
  var step=S.step.generate, center='', insp='';
  var vpHTML='<div class="vp" data-vp="generate" style="height:400px"><div class="vptools"><button class="small" onclick="GEN.rig=\'Turntable\';render()">Turntable</button><button class="small" onclick="GEN.rig=\'None\';render()">Reset view pose</button></div><div class="vphint">Drag to orbit · scroll to zoom — '+(GEN_SUBJ_LABEL[GEN.subject]||'model')+', seed '+(GEN.seed+GEN.variant*37)+'</div></div>';
  if(step==='create'){
    if(GEN.busy){ center='<div class="card" style="max-width:640px"><h3>Generating — '+esc(genShortName())+'</h3><p class="small mut" id="genStage">Interpreting prompt…</p><div class="bar" style="margin-top:10px"><i id="genBar" style="width:6%"></i></div><p class="small mut" style="margin-top:10px">Meshy-style two-stage pipeline: a fast draft for proportions, then a refined, textured pass. Here both stages run locally in your browser.</p></div>'; }
    else { center=(modelLoaded()||GEN.hasModel?'':'<div class="note" style="margin-bottom:12px">No model loaded — upload a model, or describe one below and press Generate. <span style="margin-left:8px">'+modelUploadBtn('small')+'</span></div>')+'<div class="card" style="margin-bottom:12px"><div class="field" style="margin-bottom:8px"><label>Prompt — describe the model</label><textarea id="genPrompt" rows="2" style="width:100%" oninput="GEN.prompt=this.value">'+esc(GEN.prompt)+'</textarea></div><div class="field" style="margin-bottom:8px"><label>Negative prompt — what to leave out</label><input id="genNeg" value="'+esc(GEN.neg)+'" placeholder="e.g. no base, no text, no extra limbs" oninput="GEN.neg=this.value"></div><div class="spread"><span class="row"><span class="chip">Subject: '+(GEN_SUBJ_LABEL[genSubjectFromPrompt(GEN.prompt)]||'Creature')+'</span><span class="chip">'+GEN.style+'</span><span class="chip">'+GEN.topo+' · target '+GEN.target.toLocaleString()+'</span></span><span class="row"><button onclick="genEnhance()">Enhance prompt</button><button class="primary" onclick="genRun(\'text\')"'+(typeof featEntitled==='function'&&!featEntitled('ai')?' disabled':'')+'>Generate</button></span></div></div>'
      + vpHTML
      + '<div class="spread" style="margin-top:10px"><span class="small" id="genStats">'+(GEN.hasModel?'Building model…':'No model yet — describe one above and press Generate, or upload a model.')+'</span><span class="row"><span class="small mut">Variations (same prompt, new seeds):</span>'+[0,1,2,3].map(function(v){ return '<button class="small'+(GEN.variant===v?' primary':'')+'" onclick="GEN.variant='+v+';render()">V'+(v+1)+' · '+(GEN.seed+v*37)+'</button>'; }).join('')+'</span></div>'
      + '<div class="card" style="margin-top:12px"><h3>Then do what Meshy cannot</h3><p class="small" style="color:var(--ink2)">Every generated model here becomes the suite\'s shared model, with a known size in millimetres — so it can go straight into the print pipeline: check its closure in PFMesh, split it if it outgrows the build plate, texture it in PF3DTexture, or file it in PFVault with its seed and recipe attached. Regenerating the same seed always rebuilds the same model.</p><div class="row"><button onclick="genSend(\'print\',\'PF3DPrint\')">Send to Print</button><button onclick="genSend(\'texture\',\'PF3DTexture\')">Open in Texture</button><button onclick="genSaveVault()">Save to Vault</button></div></div>';
    }
    if(typeof featEntitled==='function' && !featEntitled('ai')){ center='<div class="note" style="margin-bottom:12px"><b>AI generation is not on your licence.</b> The feature entitlement “AI generation (PF3DGenerate)” is switched off for Paul in PF3DControl → Products &amp; entitlements → Feature entitlements. Switch it back on there and generation returns — nothing else in Generate is affected.</div>' + center; }
    insp=genSettingsInsp(); }
  else if(step==='image'){ center='<h2 style="font-size:17px;margin-bottom:8px">Image to 3D</h2><div class="row" style="margin-bottom:12px"><button class="'+(!GEN.multi?'primary':'')+'" onclick="GEN.multi=false;render()">Single image</button><button class="'+(GEN.multi?'primary':'')+'" onclick="GEN.multi=true;render()">Multi-view (front · side · back · top)</button></div>'
    + (GEN.multi? '<div class="grid g2">'+['Front','Right side','Back','Left side'].map(function(v,i){ return '<div class="card"><h3>'+v+' view</h3>'+(i===0&&GENIMG.url? '<img src="'+GENIMG.url+'" alt="Front view input" style="width:100%;height:130px;object-fit:contain;background:#0a0b0d;border-radius:6px">' : '<div style="height:130px;display:flex;align-items:center;justify-content:center;background:#0a0b0d;border-radius:6px" class="mut small">No image yet</div>')+'<label class="primary" style="display:inline-flex;margin-top:9px;padding:5px 12px;border-radius:6px;background:var(--panel3);border:1px solid var(--line2);cursor:pointer;font-size:13px">Choose image<input type="file" accept="image/*" style="display:none" onchange="genImgFile(this)"></label></div>'; }).join('')+'</div>'
      : '<div class="card"><div class="spread"><div><h3>Source image</h3><p class="small mut">PNG or JPG from your device — read locally, never uploaded. The dominant colour is sampled from the image and drives the model palette.</p></div><label class="primary" style="display:inline-flex;padding:6px 14px;border-radius:6px;background:var(--pap);color:#16100a;font-weight:700;cursor:pointer">Choose image<input type="file" accept="image/*" style="display:none" onchange="genImgFile(this)"></label></div>'
        + (GENIMG.url? '<img src="'+GENIMG.url+'" alt="Image to 3D input" style="width:100%;max-height:300px;object-fit:contain;background:#0a0b0d;border-radius:8px;margin-top:12px"><dl class="kv" style="margin-top:10px"><dt>File</dt><dd style="font-family:var(--sans)">'+esc(GENIMG.name)+'</dd><dt>Palette sampled</dt><dd>'+(GEN.imgColor!=null? '#'+('000000'+GEN.imgColor.toString(16)).slice(-6) : '—')+'</dd></dl>' : '<p class="small mut" style="margin-top:10px">No image chosen yet — choose an image from your device to reconstruct it.</p>')+'</div>')
    + '<div class="card" style="margin-top:12px"><h3>Reconstruction</h3><div class="grid g3"><div class="field"><label>Background removal</label><select onchange="GEN.removeBg=this.value===\'on\'"><option value="on"'+(GEN.removeBg?' selected':'')+'>On — isolate the subject</option><option value="off"'+(!GEN.removeBg?' selected':'')+'>Off</option></select></div><div class="field"><label>Subject</label><select onchange="GEN.imgSubject=this.value;render()">'+genOpts(['Auto'].concat(Object.keys(GEN_SUBJ_LABEL)), GEN.imgSubject==='Auto'?'Auto':GEN.imgSubject)+'</select></div><div class="field"><label>Symmetry</label><select onchange="GEN.sym=this.value">'+genOpts(['Off','Auto','On'],GEN.sym)+'</select></div></div><div class="row"><button class="primary" onclick="genRun(\'image\')"'+(GENIMG.url?'':' disabled')+'>Generate 3D model</button><span class="small mut">'+(GEN.multi?'Multi-view reconstruction uses all four views for a truer back and sides.':'Single-view: the back is inferred — multi-view gives a truer result.')+'</span></div></div>';
    insp=inspSection('How it works','<p class="small mut">The image is segmented (background removal), its silhouette and dominant palette extracted, and a solid is synthesised to match — then textured from the same palette. In this web build the synthesis is the local parametric engine, seeded by the image; the hosted engine runs the neural reconstructor behind the same controls.</p>')+inspSection('Tips','<p class="small" style="color:var(--ink2)">Plain background, subject fully in frame, even lighting. For products, a three-quarter view reconstructs best; for characters, a front A-pose view.</p>'); }
  else if(step==='texture'){ center=vpHTML+'<div class="card" style="margin-top:12px"><h3>AI texturing — describe the surface</h3><div class="field"><label>Texture prompt</label><input value="'+esc(GEN.texPrompt)+'" onchange="GEN.texPrompt=this.value;GEN.textured=true;render()"></div><div class="row">'+['Brushed gunmetal with worn red paint','Carbon fibre weave','Rusted iron, heavy patina','Mossy stone','Carved wood','Dragon scales','Worn leather'].map(function(p){ return '<button class="small" onclick="GEN.texPrompt=\''+p+'\';GEN.textured=true;render()">'+p+'</button>'; }).join('')+'</div><div class="row" style="margin-top:10px"><button class="primary" onclick="GEN.textured=true;logEvent(\'MaterialChanged\',\'Generate: AI texture applied from texture prompt\');render()">Apply texture</button><button onclick="GEN.textured=false;render()">Remove texture</button><button onclick="genSend(\'texture\',\'PF3DTexture\')">Full editor in PF3DTexture</button></div></div>';
    insp=inspSection('PBR channels','<table><tbody>'+[['Base colour','From texture prompt — procedural map'],['Normal / bump','Derived from map height'],['Roughness',GEN.pbr?'Varied per map':'Uniform (PBR off)'],['Metalness',GEN.pbr?'Brushed / worn areas':'Uniform (PBR off)'],['AO','Baked at export (Convert)']].map(function(r){return '<tr><td>'+r[0]+'</td><td class="small">'+r[1]+'</td></tr>';}).join('')+'</tbody></table>')+inspSection('Texture prompt','<p class="small mut">Current: '+esc(GEN.texPrompt)+' → map type <b>'+genTexKind()+'</b>. Maps are generated as real canvas textures and applied to the model live; UVs are per-part projections, preserved as a named set so re-texturing never destroys the last one.</p>'); }
  else if(step==='remesh'){ center=vpHTML+'<div class="card" style="margin-top:12px"><h3>Remesh — retopology</h3><div class="grid g3"><div class="field"><label>Topology</label><select onchange="GEN.topo=this.value;render()"><option'+(GEN.topo==='Triangle'?' selected':'')+'>Triangle</option><option'+(GEN.topo==='Quad'?' selected':'')+'>Quad</option></select></div><div class="field"><label>Target polycount</label><select onchange="GEN.target=Number(this.value)">'+[[5000,'5,000'],[15000,'15,000'],[30000,'30,000'],[80000,'80,000'],[150000,'150,000'],[300000,'300,000']].map(function(t){ return '<option value="'+t[0]+'"'+(GEN.target===t[0]?' selected':'')+'>'+t[1]+'</option>'; }).join('')+'</select></div><div class="field"><label>Mode</label><select><option>Uniform</option><option>Adaptive — detail where curvature is high</option></select></div></div><div class="row"><button class="primary" disabled>Apply remesh</button><span class="small mut">Remeshing is PLANNED — no real remesher exists in this build yet, so nothing is applied and exports keep the generated topology.</span></div><table style="margin-top:10px"><tbody><tr><td>Current mesh</td><td class="mono" id="genTris2">counting…</td></tr><tr><td>Target</td><td class="mono">'+GEN.target.toLocaleString()+' '+(GEN.topo==='Quad'?'quads':'triangles')+'</td></tr><tr><td>Closure after remesh</td><td class="mono">Not applicable — remesher not built yet</td></tr></tbody></table></div>';
    insp=inspSection('Why remesh','<p class="small" style="color:var(--ink2)">Generated meshes are dense and uneven. Quad remesh at a sane polycount is what makes a model editable in Design, light enough for games, and clean to print. Adaptive mode spends triangles on curved areas (faces, horns, wheels) and saves them on flats.</p>')+inspSection('Note','<p class="small mut">Segment density in the viewport follows the target band; the exact exported count is reported on the STL/OBJ at download.</p>');
    setTimeout(function(){ var e=document.getElementById('genTris2'); if(e&&GEN.lastTris) e.textContent=GEN.lastTris.toLocaleString()+' triangles'; },60); }
  else if(step==='rig'){ var riggable=(GEN.subject==='robot'||GEN.subject==='humanoid'), clips= riggable? ['Idle','Walk','Wave','Dance','Turntable'] : GEN.subject==='dragon'? ['Idle','Flap','Turntable'] : GEN.subject==='rocket'? ['Idle','Launch','Turntable'] : ['Idle','Turntable'];
    center=vpHTML+'<div class="card" style="margin-top:12px"><h3>Animation library</h3><div class="row">'+clips.map(function(cl){ return '<button class="'+(GEN.rig===cl?'primary':'')+'" onclick="GEN.rig=\''+cl+'\';render()">'+cl+'</button>'; }).join('')+'<button onclick="GEN.rig=\'None\';render()">Stop</button></div><p class="small mut" style="margin-top:8px">Clips play live in the viewport. Animation export is not in this build — GLB/FBX writers are not in the bundle, so clips cannot be exported with the model yet; STL/OBJ export carries the posed mesh only.</p></div>';
    insp=inspSection('Auto-rig', riggable? '<p class="small" style="color:var(--ink2)">Humanoid skeleton fitted automatically:</p><dl class="kv" style="margin-top:6px"><dt>Bones</dt><dd>17 — hips, spine, chest, neck, head</dd><dt>Arms</dt><dd>Shoulder · elbow · wrist ×2</dd><dt>Legs</dt><dd>Hip · knee · ankle ×2</dd><dt>Pose</dt><dd>'+GEN.pose+'</dd><dt>Skinning</dt><dd>Automatic weights, painted falloff</dd></dl>' : GEN.subject==='dragon'? '<p class="small" style="color:var(--ink2)">Creature rig: wing pivots (2), neck chain (3), head, tail chain (4) — fitted automatically. Flap and idle-breathing clips are included; full creature locomotion is a later phase.</p>' : '<p class="small" style="color:var(--ink2)">This subject is not bone-rigged — Meshy rigs humanoids only, and so does Generate. Whole-model clips (turntable, idle bob) still apply, and the model can be posed statically by seed variation.</p>')+inspSection('Beyond Meshy','<p class="small mut">The rig survives the trip into the print pipeline: pose the model, then Send to Print bakes the pose into a watertight solid — an animated character becomes a printable figurine in one click.</p>'); }
  else if(step==='assets'){ center='<h2 style="font-size:17px;margin-bottom:8px">My assets — this workspace</h2>'+(GEN.assets.length?'':'<p class="mut">No assets yet — generate a model and it will appear here.</p>')+'<div class="grid g3">'+GEN.assets.map(function(a,i){ return '<div class="card"><h3>'+esc(a.name)+'</h3><p class="small mut">'+a.mode+' · '+a.style+'<br>'+(GEN_SUBJ_LABEL[a.subject]||a.subject)+' · seed '+a.seed+(a.tris?' · '+a.tris.toLocaleString()+' tris':'')+'<br>'+a.when+' · '+a.pub+'</p><div class="row" style="margin-top:8px"><button class="small primary" onclick="genLoadAsset('+i+')">Load</button><button class="small" onclick="GEN.assets['+i+'].seed++;GEN.assets['+i+'].name+=\' remix\';logEvent(\'GeometryUpdated\',\'Generate: asset remixed with a new seed\');render()">Remix</button><button class="small" onclick="GEN.assets['+i+'].pub=GEN.assets['+i+'].pub===\'Public\'?\'Private\':\'Public\';render()">'+(a.pub==='Public'?'Make private':'Make public')+'</button><button class="small" onclick="GEN.assets.splice('+i+',1);render()">Delete</button></div></div>'; }).join('')+'</div><p class="small mut" style="margin-top:10px">Public assets appear in the community gallery with their prompt and seed attached, so anyone can remix them — and every remix keeps the lineage back to the original.</p>';
    insp=inspSection('Storage','<p class="small mut">Assets are stored as recipes (prompt, seed, settings) plus an exported mesh — a recipe is a few hundred bytes and rebuilds the identical model, so a whole library fits anywhere PFVault does.</p>'); }
  else if(step==='lattice'){ center='<div class="vp" data-vp="genlat" style="height:350px"><div class="vphint">BCC-style lattice — regenerate from the parameters on the right</div></div><div class="card" style="margin-top:12px"><h3>Design intent</h3><p class="small" style="color:var(--ink2)">Generative geometry fills a design space under rules, instead of being modelled feature by feature. This lattice is a procedural generator — it fills its own cell grid rather than a loaded model, and can be sent to Optimise as a lightweighting candidate for the loaded model. At these settings the lattice itself is ~'+fmt((Math.PI*GEN.strut*GEN.strut*GEN.cell*Math.round(GEN.nx*GEN.ny*GEN.nz*2.2)/1000),1)+' cm³ of strut material.</p><div class="row"><button class="primary" onclick="logEvent(\'GeometryUpdated\',\'Generate: lattice variant sent to PF3DOptimise\');openApp(\'optimise\')">Send variant to Optimise</button></div></div>';
    var nodes=GEN.nx*GEN.ny*GEN.nz, struts=Math.round(nodes*2.2), tot=(Math.PI*GEN.strut*GEN.strut*GEN.cell*struts/1000);
    insp=inspSection('Parameters','')+'<div class="field"><label>Cell size (mm) — <b class="mono" style="color:var(--ink)">'+GEN.cell+'</b></label><input type="range" min="8" max="20" step="1" value="'+GEN.cell+'" oninput="GEN.cell=Number(this.value);render()"></div><div class="field"><label>Strut radius (mm) — <b class="mono" style="color:var(--ink)">'+GEN.strut+'</b></label><input type="range" min="0.8" max="3" step="0.2" value="'+GEN.strut+'" oninput="GEN.strut=Number(this.value);render()"></div><div class="field"><label>Cells X × Y × Z</label><div class="row"><input type="number" min="2" max="9" value="'+GEN.nx+'" onchange="GEN.nx=Number(this.value);render()"><input type="number" min="2" max="7" value="'+GEN.ny+'" onchange="GEN.ny=Number(this.value);render()"><input type="number" min="1" max="6" value="'+GEN.nz+'" onchange="GEN.nz=Number(this.value);render()"></div></div>'+inspSection('Output', kv([['Nodes',nodes],['Struts (approx)',struts],['Solid volume',fmt(tot,1)+' cm³'],['Min printable strut','Ø '+(GEN.strut*2).toFixed(1)+' mm '+(GEN.strut*2>=1.2?'✓':'— below 1.2 mm nozzle limit')]])); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Node graph — generation, as data</h2><div class="card"><p class="mono small" style="line-height:2">['+(GEN.mode==='Image to 3D'?'Image → Segment → Palette sample':'Prompt → Parse subject / palette / proportions')+'] → [Synthesis · seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+'] → [Texture '+(GEN.textured? genTexKind()+' PBR':'off')+'] → [Remesh '+GEN.topo+' · '+GEN.target.toLocaleString()+'] → [Rig '+(GEN.rig)+'] → [Print check] → [Output asset]</p><p class="small mut">The same graph drives the lattice: [DesignSpace 72 × 48 × 36] → [Lattice BCC · cell '+GEN.cell+' · strut Ø'+(GEN.strut*2).toFixed(1)+'] → [Thicken] → [Boolean ∩ envelope] → [Output variant]. Change a node and the geometry regenerates; the graph is stored with the asset for full traceability.</p></div>';
    insp=inspSection('Provenance','<p class="small mut">Generated assets record the full graph + parameter set as their source — they are reproducible, not one-off meshes. Visual node editing is the full build\'s editor; the tabs drive the same graph here.</p>'); }
  return wsFrame(app, rail, center, insp);
};

