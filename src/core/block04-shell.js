
"use strict";
/* ================= shell: menus, account, routing ================= */
var MENUS = [
 {label:'File', items:[
   ['New project…','newProject()','Ctrl+N'],['Upload model…','modelMenuUpload()',''],
   ['Export project summary (JSON)','exportSummary()',''],['—'],
   ['Save checkpoint','checkpoint()','Ctrl+S'],['Project properties…','projectProps()','']]},
 {label:'Edit', items:[
   ['Rename project…','renameProject()',''],['Duplicate project','dupProject()',''],['—'],
   ['Undo (session)','undoAct()','Ctrl+Z'],['Redo (session)','redoAct()','Ctrl+Y']]},
 {label:'View', items:[
   ['Suite home','openApp("studio")',''],['Apps launcher','openLauncher()',''],['—'],
   ['Toggle inspector','togglePanel("insp")',''],['Toggle bottom panel','togglePanel("bottom")',''],
   ['Maximise work window','toggleMaxWork()',''],
   ['Reset workspace layout','resetLayout()','']]},
 {label:'Project', items:[
   ['Project dashboard (PF3DProject)','openApp("project")',''],['Vault — revisions & releases','openApp("vault")',''],['—'],
   ['Mark geometry changed (dependants go stale)','geometryChanged()','']]},
 {label:'Tools', items:[
   ['PF3DConvert','openApp("convert")',''],['PFMesh','openApp("mesh")',''],['PF3DRepair','openApp("repair")',''],['—'],
   ['PFStudio platform console','openApp("platform")','']]},
 {label:'AI', items:[
   ['Review AI proposals (2 waiting)','aiProposals()',''],['—'],
   ['AI may propose — never release','aiPolicy()','']]},
 {label:'Window', items:[
   ['Pop out current app','popOut()',''],['Open current app on another screen…','popOutLink()',''],['Windows open now…','windowsBox()',''],['—'],
   ['Save current layout…','layoutSaveAsk()',''],['Manage layouts…','layoutManage()',''],['—'],
   ['Layout: Engineering','applyLayoutIdx(0)',''],['Layout: Manufacturing','applyLayoutIdx(1)','']]},
 {label:'Help', items:[
   ['About PF3D Studio (web build)','aboutBox()',''],['Honest limits of this build','limitsBox()',''],
   ['Keyboard shortcuts','keysBox()',''],['Take the tour','studioTour(0)',''],['—'],['Brief status register','statusBox()','']]}
];
function buildMenus(){
  if(typeof windowMenuItems==='function'){ MENUS.forEach(function(m){ if(m.label==='Window') m.items=windowMenuItems(); }); }
  document.getElementById('menus').innerHTML = MENUS.map(function(m,i){
    return '<div class="menu"><button data-menu="'+i+'" aria-haspopup="true">'+m.label+'</button><div class="dropdown">'+
      m.items.map(function(it){ return it[0]==='—' ? '<div class="sep"></div>' :
        '<button onclick="'+it[1]+'">'+it[0]+(it[2]?'<span class="kbd">'+it[2]+'</span>':'')+'</button>'; }).join('')+
      '</div></div>';
  }).join('');
  document.querySelectorAll('#menus .menu>button').forEach(function(b){
    b.addEventListener('click',function(e){ e.stopPropagation();
      var m=b.parentElement, was=m.classList.contains('open');
      document.querySelectorAll('.menu.open').forEach(function(x){x.classList.remove('open');});
      document.getElementById('acctMenu').style.display='none';
      if(!was) m.classList.add('open'); });
  });
  if(!buildMenus._bound){ buildMenus._bound=true; document.addEventListener('click',function(){ document.querySelectorAll('.menu.open').forEach(function(x){x.classList.remove('open');}); document.getElementById('acctMenu').style.display='none'; }); }
}
var undoStack=[], redoStack=[];
function pushUndo(label, fn){ undoStack.push({label:label, fn:fn}); if(undoStack.length>30) undoStack.shift(); redoStack=[]; }
function undoAct(){ var u=undoStack.pop(); if(!u){ toast('Nothing to undo in this session.'); return; } u.fn(true); redoStack.push(u); toast('Undid: '+u.label); logEvent('Edit.Undo', u.label); }
function redoAct(){ var u=redoStack.pop(); if(!u){ toast('Nothing to redo.'); return; } u.fn(false); undoStack.push(u); toast('Redid: '+u.label); }
function checkpoint(){ saveLocal(); logEvent('Project.CheckpointCreated', proj().name+' · Rev '+proj().rev); toast('Checkpoint saved for '+proj().name+' — Project and Vault state written to this browser\u2019s local store (local-first, nothing uploaded).'); }
function newProject(){ modal('<h2>New project</h2><div class="field"><label>Project name</label><input id="npName" value="Untitled project"></div><div class="field"><label>Units</label><select id="npUnits"><option>mm</option><option>inch</option></select></div><div class="field"><label>Coordinate frame</label><select id="npFrame"><option>Z-up, right-handed</option><option>Y-up, right-handed</option></select></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="createProject()">Create project</button></div>'); }
function createProject(){ var n=document.getElementById('npName').value||'Untitled project';
  S.projects.push({id:'PRJ-2026-'+String(30+S.projects.length), name:n, code:'NEW', units:document.getElementById('npUnits').value, frame:document.getElementById('npFrame').value, material:'pla', rev:'A', updated:'today'});
  if(S.model && S.modelByProject) S.modelByProject[S.projects[S.projectIdx].id]=modelMetaOf(S.model); S.model=null; modelSyncDesignBody();
  S.projectIdx=S.projects.length-1; syncProjSelect(); closeModal(); logEvent('Project.Created', n); toast('Project created: '+n); render(); }
function renameProject(){ modal('<h2>Rename project</h2><div class="field"><label>Name</label><input id="rnName" value="'+esc(proj().name)+'"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="doRename()">Rename</button></div>'); }
function doRename(){ var old=proj().name, nv=document.getElementById('rnName').value||old; proj().name=nv;
  pushUndo('Rename project', function(undo){ proj().name = undo?old:nv; syncProjSelect(); render(); });
  syncProjSelect(); closeModal(); logEvent('Project.Renamed', old+' → '+nv); render(); }
function dupProject(){ var c=JSON.parse(JSON.stringify(proj())); c.name+=' (copy)'; c.id='PRJ-2026-'+String(40+S.projects.length); S.projects.push(c); S.projectIdx=S.projects.length-1; syncProjSelect(); logEvent('Project.Duplicated', c.name); toast('Project duplicated.'); render(); }
function projectProps(){ var p=proj(); modal('<h2>Project properties</h2><dl class="kv"><dt>Project ID</dt><dd>'+p.id+'</dd><dt>Name</dt><dd style="font-family:var(--sans)">'+esc(p.name)+'</dd><dt>Code</dt><dd>'+p.code+'</dd><dt>Units</dt><dd>'+p.units+'</dd><dt>Coordinate frame</dt><dd>'+p.frame+'</dd><dt>Revision</dt><dd>'+p.rev+'</dd><dt>Assigned material</dt><dd>'+matById(p.material).name+'</dd><dt>Last updated</dt><dd>'+p.updated+'</dd></dl><p class="small mut">Apps exchange references and revisions — never mutable shared objects. Conflicts create parallel revisions, never last-write-wins.</p><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Close</button></div>'); }
function exportSummary(){ var p=proj(); download(p.code+'-project-summary.json', JSON.stringify({project:p, model:(S.model? modelMetaOf(S.model):null), events:S.events.slice(0,20), exportedAt:new Date().toISOString(), kernel:'three.js viewport · built-in browser geometry parsers & writers'},null,2),'application/json'); logEvent('Project.SummaryExported', p.name); }
function geometryChanged(){ if(typeof STR!=='undefined') STR.stale=true; logEvent('GeometryUpdated', proj().name+' Rev '+proj().rev+' — dependent analyses marked stale'); toast('Geometry change recorded. Stress, Inspect and Print results for this project are now marked STALE until re-run.'); }
/* ---------- resizable workspace layout ----------
   The centre work window always takes whatever space the side panels leave:
   the rail, inspector and messages panel are sized by the CSS variables
   --railw / --inspw / --both on the .ws element, and the user can drag the
   splitter bars between the panels (or focus a splitter and use the arrow
   keys) to resize the work window. Sizes are kept in memory per window, so
   each open window can have its own arrangement. */
var WSP={insp:true,bottom:true,max:false};
var WSZ={rail:196,insp:300,bottom:0};
function refitSoon(){ requestAnimationFrame(function(){ refitViewports(); }); }
function applyWSZ(ws){ ws.style.setProperty('--railw',WSZ.rail+'px'); ws.style.setProperty('--inspw',WSZ.insp+'px'); if(WSZ.bottom) ws.style.setProperty('--both',WSZ.bottom+'px'); else ws.style.removeProperty('--both'); }
function togglePanel(which){ if(which==='insp') WSP.insp=!WSP.insp; else WSP.bottom=!WSP.bottom; var ws=document.querySelector('.ws'); if(ws){ ws.classList.toggle('no-insp',!WSP.insp); ws.classList.toggle('no-bottom',!WSP.bottom); } refitSoon(); }
function toggleMaxWork(){ WSP.max=!WSP.max; var ws=document.querySelector('.ws'); if(ws) ws.classList.toggle('ws-max',WSP.max); var b=document.getElementById('maxBtn'); if(b) b.textContent=WSP.max?'Restore panels':'Maximise work window'; refitSoon(); if(!ws) toast(WSP.max?'Work window maximised.':'Panels restored.'); }
function resetLayout(){ WSP={insp:true,bottom:true,max:false}; WSZ={rail:196,insp:300,bottom:0}; render(); toast('Workspace layout reset.'); }
/* ================= v4.6 — Finish Studio (app 01) =================
   Saved monitor layouts, notifications, first-run onboarding, Projects →
   Project links, Recent outputs. Studio surfaces only; no other app's core
   is touched. Every number, list and notification here comes from live
   state — nothing is invented. */
var STUDIO_BUILTIN_LAYOUTS=[
  {name:'Engineering', wsp:{insp:true,bottom:true,max:false}, wsz:{rail:196,insp:300,bottom:0}, route:'design', step:'model'},
  {name:'Manufacturing', wsp:{insp:true,bottom:false,max:false}, wsz:{rail:196,insp:260,bottom:0}, route:'print', step:'setup'}
];
function studioAllLayouts(){ return STUDIO_BUILTIN_LAYOUTS.concat(S.layouts||[]); }
function studioRouteKnown(id){ var ok=false; APPS.forEach(function(a){ if(a.id===id) ok=true; }); return ok; }
function sanitiseLayouts(arr){ if(!Array.isArray(arr)) return []; var out=[];
  arr.forEach(function(l){ if(!l || typeof l.name!=='string' || !l.name.trim()) return;
    var w=l.wsp||{}, z=l.wsz||{};
    out.push({name:l.name.trim().slice(0,40), wsp:{insp:!!w.insp,bottom:!!w.bottom,max:!!w.max}, wsz:{rail:+z.rail||196,insp:+z.insp||300,bottom:+z.bottom||0}, route:(typeof l.route==='string' && studioRouteKnown(l.route))?l.route:'studio', step:typeof l.step==='string'?l.step:''}); });
  return out.slice(0,12); }
function saveStudioProfile(){
  try{ var rec={}; try{ var _old=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}'); if(_old) rec=_old; }catch(e){}
    rec.email='paulhesketh76@gmail.com'; rec.tileOrder=QUICK_IDS.slice(); rec.tileOrderUpdated=profileTileUpdated;
    rec.layouts=(S.layouts||[]).slice(0,12); rec.onboarded=!!S.onboarded; rec.notifSeen=(S.notifSeen||[]).slice(0,120);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(rec)); }catch(e){}
  if(typeof fbSaveCloudProfile==='function') fbSaveCloudProfile();
}
function layoutSaveAsk(){ modal('<h2>Save current layout</h2><p class="small mut">Saves the current arrangement — panels, panel sizes, and the app open now — under a name, in your profile. Saved layouts appear in the Window menu and follow you between devices when signed in.</p><div class="field"><label>Layout name</label><input id="layoutName" value="" placeholder="e.g. Review"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="layoutSave()">Save layout</button></div>'); setTimeout(function(){ var el=document.getElementById('layoutName'); if(el) el.focus(); },30); }
function layoutSave(){ var el=document.getElementById('layoutName'); var name=(el&&el.value||'').trim(); if(!name){ toast('Give the layout a name first.'); return; }
  var rec={name:name, wsp:{insp:WSP.insp,bottom:WSP.bottom,max:WSP.max}, wsz:{rail:WSZ.rail,insp:WSZ.insp,bottom:WSZ.bottom}, route:S.route, step:S.step[S.route]||''};
  var found=-1; (S.layouts||[]).forEach(function(l,i){ if(l.name===name) found=i; });
  if(found>=0) S.layouts[found]=rec;
  else { if(S.layouts.length>=12){ toast('Twelve saved layouts is the limit — delete one in Manage layouts first.'); return; } S.layouts.push(rec); }
  saveStudioProfile(); closeModal(); if(typeof buildMenus==='function') buildMenus();
  logEvent('Workspace.LayoutSaved','Layout saved: '+name+' ('+((rec.route?appById(rec.route).name:'')+(rec.step?' · '+rec.step:''))+')');
  toast('Layout saved: '+name+' — it is in the Window menu now.'); render(); }
function layoutManage(){ var all=studioAllLayouts();
  var rows=all.map(function(l,i){ var builtin=i<STUDIO_BUILTIN_LAYOUTS.length;
    return '<div class="card" style="margin-bottom:8px"><div class="spread"><div><b>'+esc(l.name)+'</b>'+(builtin?' <span class="chip">Built-in</span>':'')+'<div class="tiny mut">'+esc((l.route?appById(l.route).name:'')+(l.step?' · '+l.step:''))+' · panels '+(l.wsp.insp?'inspector':'no inspector')+(l.wsp.bottom?' + bottom':'')+'</div></div><div class="row"><button class="small primary" onclick="applyLayoutIdx('+i+')">Apply</button>'+(builtin?'':'<button class="small" onclick="layoutRenameAsk('+i+')">Rename</button><button class="small" onclick="layoutDelete('+i+')">Delete</button>')+'</div></div></div>'; }).join('');
  modal('<h2>Saved layouts</h2><p class="small mut">Built-in layouts cannot be deleted or renamed. Your saved layouts live in your profile and follow you between devices when signed in.</p>'+rows+'<div class="row" style="justify-content:flex-end"><button onclick="layoutSaveAsk()">Save current layout…</button><button class="primary" onclick="closeModal()">Close</button></div>'); }
function layoutDelete(i){ var u=i-STUDIO_BUILTIN_LAYOUTS.length; if(u<0){ toast('Built-in layouts cannot be deleted.'); return; }
  var l=S.layouts[u]; if(!l) return; var name=l.name; S.layouts.splice(u,1); saveStudioProfile(); if(typeof buildMenus==='function') buildMenus();
  logEvent('Workspace.LayoutDeleted','Layout deleted: '+name); toast('Layout deleted: '+name); layoutManage(); }
function layoutRenameAsk(i){ var u=i-STUDIO_BUILTIN_LAYOUTS.length; if(u<0){ toast('Built-in layouts cannot be renamed.'); return; }
  var l=S.layouts[u]; if(!l) return;
  modal('<h2>Rename layout</h2><div class="field"><label>New name</label><input id="layoutRename" value="'+esc(l.name)+'"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="layoutRename('+i+')">Rename</button></div>'); setTimeout(function(){ var el=document.getElementById('layoutRename'); if(el) el.focus(); },30); }
function layoutRename(i){ var u=i-STUDIO_BUILTIN_LAYOUTS.length; if(u<0) return; var l=S.layouts[u]; if(!l) return;
  var el=document.getElementById('layoutRename'); var name=(el&&el.value||'').trim(); if(!name){ toast('Give the layout a name first.'); return; }
  var clash=studioAllLayouts().some(function(x,j){ return j!==i && x.name===name; });
  if(clash){ toast('There is already a layout called “'+name+'”.'); return; }
  var old=l.name; l.name=name; saveStudioProfile(); if(typeof buildMenus==='function') buildMenus();
  logEvent('Workspace.LayoutRenamed','Layout renamed: '+old+' → '+name); closeModal(); toast('Layout renamed: '+name); layoutManage(); }
function applyLayoutObj(l){ closeModal();
  WSP={insp:!!l.wsp.insp,bottom:!!l.wsp.bottom,max:!!l.wsp.max};
  WSZ={rail:l.wsz.rail||196,insp:l.wsz.insp||300,bottom:l.wsz.bottom||0};
  if(l.route){ S.route=l.route; if(l.step) S.step[l.route]=l.step; else if(!S.step[l.route]) S.step[l.route]=defaultStep(l.route); }
  logEvent('Workspace.LayoutApplied','Layout applied: '+l.name+' ('+((l.route?appById(l.route).name:'')+(l.step?' · '+l.step:''))+')');
  toast('Layout applied: '+l.name); render(); }
function applyLayoutIdx(i){ var all=studioAllLayouts(); var l=all[i]; if(!l){ toast('No saved layout there.'); return; } applyLayoutObj(l); }
function applyLayout(name){ var all=studioAllLayouts(); for(var i=0;i<all.length;i++) if(all[i].name===name){ applyLayoutIdx(i); return; } toast('No saved layout called “'+name+'”.'); }
function windowMenuItems(){ var items=[['Pop out current app','popOut()',''],['Open current app on another screen…','popOutLink()',''],['Windows open now…','windowsBox()',''],['—'],['Save current layout…','layoutSaveAsk()',''],['Manage layouts…','layoutManage()',''],['—']];
  studioAllLayouts().forEach(function(l,i){ items.push(['Layout: '+l.name,'applyLayoutIdx('+i+')','']); });
  return items; }
/* ---- notifications (v4.6): every item comes from live state ---- */
function studioNotifications(){ var out=[];
  if(typeof CTL!=='undefined' && CTL && CTL.alerts){ CTL.alerts.forEach(function(a){ if(a.status==='Open') out.push({key:'AL:'+a.id, sev:a.sev||'Medium', title:'Control alert — '+a.id, text:a.text, when:a.when||'', kind:'alert'}); }); }
  if(!S.sync){ var held=S.events.filter(function(e){ return e.sync && e.sync.indexOf('held')===0; }).length;
    out.push({key:'sync-off', sev:'Medium', title:'Sync is off', text:held+' event'+(held===1?'':'s')+' held on this device — turn Sync on in the top bar to send them.', when:'', kind:'sync'}); }
  if(typeof CS!=='undefined' && CS && CS.outbox){ var sup=CS.outbox.filter(function(e){ return e.superseded; }).length;
    if(sup) out.push({key:'sync-superseded', sev:'Low', title:'Superseded sync changes', text:sup+' change'+(sup===1?'':'s')+' from another device was superseded — re-apply or discard them in the sync panel.', when:'', kind:'sync'}); }
  S.events.slice(0,5).forEach(function(e){ out.push({key:'EVT:'+e.id, sev:'Low', title:e.type, text:e.detail, when:e.t||'', kind:'event'}); });
  return out; }
function studioNotifUnread(){ var seen=S.notifSeen||[]; return studioNotifications().filter(function(n){ return seen.indexOf(n.key)<0; }).length; }
function renderNotifBell(){ var b=document.getElementById('notifBadge'); if(!b) return; var u=0; try{ u=studioNotifUnread(); }catch(e){ u=0; } b.textContent=u; b.hidden=(u===0); var btn=document.getElementById('notifBtn'); if(btn) btn.setAttribute('aria-label','Notifications'+(u?(' — '+u+' unread'):' — none unread')); }
function notifOpen(){ var items=studioNotifications(); var unread=studioNotifUnread();
  var rows=items.length? items.map(function(n){
    var chip='<span class="chip" style="'+(n.sev==='High'?'border-color:var(--bad);color:var(--bad)':n.sev==='Medium'?'border-color:var(--warn);color:var(--warn)':'')+'">'+esc(n.sev)+'</span>';
    var btn=n.kind==='alert'?'<button class="small" onclick="closeModal();openApp(\'control\')">Open in Control</button>':(n.kind==='sync'&&typeof csOpenPanel==='function'?'<button class="small" onclick="closeModal();csOpenPanel()">Open sync panel</button>':'');
    return '<div class="card" style="margin-bottom:8px"><div class="spread"><div><b>'+esc(n.title)+'</b> '+chip+'<div class="small" style="color:var(--ink2);margin-top:4px">'+esc(n.text)+'</div>'+(n.when?'<div class="tiny mut">'+esc(n.when)+'</div>':'')+'</div><div class="row">'+btn+'</div></div></div>'; }).join('')
    : '<p class="mut">Nothing new — no open Control alerts, no held sync changes, no recent activity.</p>';
  modal('<h2>Notifications'+(unread?' ('+unread+' unread)':'')+'</h2>'+rows+'<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="primary" onclick="closeModal()">Close</button></div>');
  var changed=false; items.forEach(function(n){ if((S.notifSeen||[]).indexOf(n.key)<0){ S.notifSeen.push(n.key); changed=true; } });
  if(S.notifSeen.length>120) S.notifSeen=S.notifSeen.slice(-120);
  if(changed) saveStudioProfile();
  renderNotifBell(); }
/* ---- first-run onboarding tour (v4.6) ---- */
var STUDIO_TOUR_STEPS=[
 {t:'Welcome to PF3D Studio', b:'This is the suite home: one workspace holding all 21 PF3D apps. One model, uploaded once, is shared by every app — there are no sample models.'},
 {t:'Upload a model', b:'Use Upload model — on the dashboard, in the File menu, or the top bar — to bring in your own STL, OBJ, 3MF, STEP or IGES file. Every app then works on that same model.'},
 {t:'Find an app', b:'The dock below the top bar holds your apps. Click a tile to open it, drag tiles to reorder them (the order is saved to your profile), or press Ctrl+K for Quick Select.'},
 {t:'Work on another screen', b:'Drag a tile out of the dock to open that app in its own window on another monitor. All open windows stay in sync.'},
 {t:'Sync and your profile', b:'Sign in with Google (top-right avatar) and turn Sync on to carry your model and profile between devices. Saved monitor layouts live in the Window menu.'}
];
function studioTour(step){ step=step||0; if(step<0) step=0; if(step>=STUDIO_TOUR_STEPS.length){ studioTourDone(); return; }
  var s=STUDIO_TOUR_STEPS[step];
  modal('<h2>'+esc(s.t)+'</h2><p class="small" style="line-height:1.6">'+esc(s.b)+'</p><p class="tiny mut">Step '+(step+1)+' of '+STUDIO_TOUR_STEPS.length+' — PF3D Studio tour</p><div class="row" style="justify-content:space-between"><button onclick="studioTourSkip()">Skip tour</button><span class="row">'+(step>0?'<button onclick="studioTour('+(step-1)+')">Back</button>':'')+'<button class="primary" onclick="studioTour('+(step+1)+')">'+(step===STUDIO_TOUR_STEPS.length-1?'Finish':'Next')+'</button></span></div>'); }
function studioTourDone(){ if(!S.onboarded){ S.onboarded=true; saveStudioProfile(); logEvent('Workspace.TourCompleted','First-run tour completed'); } closeModal(); toast('Tour done — you can re-open it any time from Help → Take the tour.'); }
function studioTourSkip(){ if(!S.onboarded){ S.onboarded=true; saveStudioProfile(); logEvent('Workspace.TourSkipped','First-run tour skipped'); } closeModal(); }
function studioMaybeOnboard(){ if(S.onboarded) return; if(S.route!=='studio') return; studioTour(0); }
/* ---- Recent outputs (v4.6): Vault assets, releases, export events ---- */
function studioRecentOutputs(){ var out=[], relIds={};
  (S.releases||[]).forEach(function(r){ var a=vaultById(r.assetId); relIds[r.assetId]=true; out.push({name:(a?a.name:(r.assetName||r.assetId)), app:'vault', assetId:r.assetId, when:r.when||'', detail:'Released'+(r.letter?' · Rev '+r.letter:'')}); });
  (S.vault||[]).forEach(function(v){ if(relIds[v.id]) return; var l=vaultLatest(v); out.push({name:v.name, app:'vault', assetId:v.id, when:(l&&l.when)||v.when||'', detail:'Rev '+(v.rev||'—')+' · '+(v.st||'')}); });
  S.events.forEach(function(e){ if(e.type && e.type.indexOf('Export')>=0){ var app=(e.type.split('.')[0]||'').toLowerCase(); var known=false; APPS.forEach(function(a){ if(a.id===app) known=true; }); if(!known) app='studio'; out.push({name:e.detail, app:app, assetId:'', when:e.t||'', detail:e.type}); } });
  return out.slice(0,8); }
function studioRecentOutputsHTML(){ var outs=studioRecentOutputs();
  if(!outs.length) return '<div class="secttl">Recent outputs</div><div class="card"><p class="small mut" style="margin:0">No outputs yet — upload a model and register it in Vault, or export a project summary, and recent outputs will appear here.</p></div>';
  return '<div class="secttl">Recent outputs</div><div class="card">'+outs.map(function(o){
    return '<div class="spread" style="padding:5px 0;border-bottom:1px solid var(--line)"><div><b>'+esc(o.name)+'</b> <span class="chip">'+esc(appById(o.app).name)+'</span><div class="tiny mut">'+esc(o.detail||'')+(o.when?' · '+esc(o.when):'')+'</div></div><button class="small ghost" onclick="studioOpenOutput(\''+o.app+'\',\''+(o.assetId||'')+'\')">Open</button></div>'; }).join('')+'</div>'; }
function studioOpenOutput(app, assetId){ if(app==='vault' && assetId){ for(var i=0;i<S.vault.length;i++) if(S.vault[i].id===assetId) vaultSel=i; openApp('vault'); return; } openApp(app); }
/* ---- Projects → Project link (v4.6): Studio selects, Project holds contents ---- */
function openProjectStep(i, step){ if(i!==S.projectIdx) switchProject(i); S.step.project=step||'tasks'; openApp('project'); }

/* ================= v4.7 — Interactive Control (dashboard cards + every row) =================
   Every card and every list row on the PF3DControl page opens its detail:
   dashboard cards -> their section; rows -> a detail modal (token, ledger
   entry, seat, audit record, organisation, role, product, feature, alert,
   session) or the existing detail view (user, licence, device). All detail
   comes from live CTL state — nothing is invented. Control surfaces only. */
var CTL_ROLE_CAPS=[['Administer the console','owner','administrator'],['Manage users (add / edit / disable)','owner','administrator'],['Manage licences, seats & devices','owner','administrator','seat-manager'],['Change entitlements','owner','administrator'],['Manage tokens & API keys','owner','administrator'],['View the audit trail','owner','administrator','seat-manager'],['Change policies','owner'],['Use entitled apps','owner','administrator','seat-manager','standard']];
function ctlCardKey(e, step){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); if(typeof ctlDashGo==='function') ctlDashGo(step); else setStep('control', step); } }
function ctlAlertKey(e, i){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ctlAlertDetail(i); } }
function ctlOrgKey(e, id){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ctlOrgDetail(id); } }
function ctlAuditKey(e, i, raw){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ctlAuditDetail(i, raw); } }
function ctlAuditSessionKey(e, i){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ctlAuditSessionDetail(i); } }
function ctlUserGo(id){ CTL.sel.user=id; ctlSave(); setStep('control','users'); }
function ctlDeviceGo(id){ CTL.sel.device=id; ctlSave(); setStep('control','devices'); }
function ctlDashRoleGo(r){ CTL.userRoleFilter=r; ctlSave(); setStep('control','users'); }
function ctlModalFoot(){ return '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="primary" onclick="closeModal()">Close</button></div>'; }
function ctlUserLicences(uid){ var u=ctlUser(uid); if(!u) return []; return CTL.licences.filter(function(l){ return (l.holderType==='user'&&l.holder===uid)||(l.holderType==='organisation'&&u.org&&l.holder===u.org); }); }
function ctlTokenDetail(id){ var k=null; CTL.tokens.keys.forEach(function(x){ if(x.id===id) k=x; }); if(!k) return; var ku=ctlUser(k.user);
  modal('<h2>Token — '+esc(k.name||k.id)+'</h2>'+kv([['Token','<span class="mono">'+esc(k.id)+'</span>'],['Purpose',esc(k.purpose||'—')],['Holder',ku?esc(ku.name):'—'],['Scope',esc(k.scope)],['Issued','<span class="mono">'+esc(k.when)+'</span>'],['Expires','<span class="mono">'+esc(k.expires||'—')+'</span>'],['Uses','<b class="mono">'+(k.uses||0)+'</b>'],['Last used','<span class="mono">'+esc(k.lastUsed||'—')+'</span>'],['Status',ctlTokStatus(k)]])+'<p class="small mut">Tokens are shown masked — a full token is displayed once, at issue, and never stored in plain text. Every issue, use and revocation writes an audit entry.</p><div class="row" style="margin-top:10px">'+(ctlTokStatus(k)==='Active'?'<button class="small primary" onclick="closeModal();ctlTokenUse(\''+k.id+'\')">Record use</button><button class="small" onclick="closeModal();ctlKeyRevoke(\''+k.id+'\')">Revoke</button>':'')+'<span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlLedgerDetail(i){ var e=CTL.tokens.ledger[i]; if(!e) return; var eu=ctlUser(e.user);
  modal('<h2>Ledger entry — '+esc(e.id)+'</h2>'+kv([['Reference','<span class="mono">'+esc(e.id)+'</span>'],['When','<span class="mono">'+esc(e.when)+'</span>'],['User',eu?esc(eu.name):'—'],['App',esc(e.app)],['Action',esc(e.action)],['Tokens','<b class="mono" style="color:'+(e.amt<0?'var(--bad)':'var(--ok)')+'">'+(e.amt>0?'+':'')+e.amt.toLocaleString()+'</b>'],['Flag',e.flag?esc(e.flag):'None']])+(e.flag?'<p class="small mut">This entry is flagged in Security → Suspicious use. Clearing the flag is audited; the entry itself stays in the ledger.</p><div class="row" style="margin-top:10px"><button class="small primary" onclick="closeModal();ctlFlagClear('+i+')">Clear flag</button><span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>':ctlModalFoot())); }
function ctlSeatDetail(id){ var s=null; CTL.seats.forEach(function(x){ if(x.id===id) s=x; }); if(!s) return; var l=ctlLic(s.lic), su=s.user?ctlUser(s.user):null;
  var sibs=CTL.seats.filter(function(x){ return x.lic===s.lic; }); var pos=sibs.indexOf(s)+1;
  var pool='—'; if(l){ pool=(l.holderType==='organisation')?((ctlOrg(l.holder)||{}).name||'—'):('Personal — '+ctlHolderName(l)); }
  var hist=(s.history||[]).length? '<h4 style="font-size:12.5px;margin:14px 0 6px">History</h4><div class="log">'+s.history.map(function(h){ return '<div>'+(h.t?'<span class="t">'+esc(h.t)+'</span> ':'')+esc(h.what)+'</div>'; }).join('')+'</div>' : '';
  modal('<h2>Seat — '+esc(l?l.product:'—')+'</h2>'+kv([['Seat','<span class="mono">'+esc(s.id)+'</span> — seat '+pos+' of '+sibs.length+' on this licence'],['Licence',esc(l?l.product:'—')],['Pool',esc(pool)],['Assigned to',su?esc(su.name)+' <span class="mono tiny mut">'+esc(su.email)+'</span>':'Free — in the pool'],['Since','<span class="mono">'+esc(s.since||'—')+'</span>'],['Status',su?(su.status==='Active'?'Assigned':'Assigned — user '+su.status.toLowerCase()+', seat held'):'Free']])+hist+'<div class="row" style="margin-top:10px">'+(su?'<button class="small primary" onclick="closeModal();ctlSeatAssignForm(\''+s.id+'\')">Reassign</button><button class="small" onclick="closeModal();ctlSeatRevoke(\''+s.id+'\')">Release</button>':'<button class="small primary" onclick="closeModal();ctlSeatAssignForm(\''+s.id+'\')">Assign</button>')+'<span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlAuditDetail(i, raw){ var list=raw?CTL.audit:ctlAuditFiltered(); var a=list[i]; if(!a) return;
  modal('<h2>Audit record</h2>'+kv([['Time','<span class="mono">'+esc(a.t)+'</span>'],['Action type',esc(a.cat)],['Actor','<span style="font-family:var(--sans)">'+esc(a.who)+'</span>'],['Action',esc(a.what)]])+'<p class="tiny mut">Entry '+(i+1)+' of '+list.length+(raw?' in the full trail':' in the filtered list')+'. The trail keeps the newest 240 entries in this local model.</p>'+(raw?'<div class="row" style="margin-top:10px"><button class="small" onclick="closeModal();setStep(\'control\',\'audit\')">Open audit trail</button><span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>':ctlModalFoot())); }
function ctlAuditSessionDetail(i){ var a=S.audit[i]; if(!a) return;
  modal('<h2>Audit record — this browser session</h2>'+kv([['Time','<span class="mono">'+esc(a.t)+'</span>'],['Action type','Session'],['Actor','<span style="font-family:var(--sans)">'+esc(a.who)+'</span>'],['Action',esc(a.what)]])+'<p class="tiny mut">Owner-gate session record, entry '+(i+1)+' of '+S.audit.length+'.</p>'+ctlModalFoot()); }
function ctlOrgDetail(id){ var o=ctlOrg(id); if(!o) return; var members=CTL.users.filter(function(x){return x.org===o.id;});
  var lics=CTL.licences.filter(function(l){ return l.holderType==='organisation'&&l.holder===o.id; });
  modal('<h2>'+esc(o.name)+'</h2>'+kv([['Status',o.status],['Plan',esc(o.plan)],['Contact',esc(o.contact)],['Customer since',esc(o.since)],['Members','<b class="mono">'+members.length+'</b>'],['Licences','<b class="mono">'+lics.length+'</b>'],['Seats',lics.reduce(function(s2,l){return s2+ctlSeatsUsed(l.id);},0)+' of '+lics.reduce(function(s2,l){return s2+l.seats;},0)+' used']])+
  '<h4 style="font-size:12.5px;margin:14px 0 6px">Members — tap a member for their user detail</h4>'+(members.length?members.map(function(m){ return '<div class="ctl-modal-row" onclick="closeModal();ctlUserGo(\''+m.id+'\')"><b>'+esc(m.name)+'</b> <span class="mut">'+CTL_ROLES[m.role]+'</span> '+ctlStatusChip(m.status)+'<span class="row-go">›</span></div>'; }).join(''):'<p class="mut">No members.</p>')+
  '<h4 style="font-size:12.5px;margin:14px 0 6px">Licences — tap a licence for its detail</h4>'+(lics.length?lics.map(function(l){ return '<div class="ctl-modal-row" onclick="closeModal();CTL.sel.lic=\''+l.id+'\';ctlSave();setStep(\'control\',\'licences\')"><b>'+esc(l.product)+'</b> <span class="mut">'+ctlSeatsUsed(l.id)+' of '+l.seats+' seats · '+esc(l.expires)+'</span> '+ctlStatusChip(ctlLicStatus(l))+'<span class="row-go">›</span></div>'; }).join(''):'<p class="mut">No licences held.</p>')+
  '<div class="row" style="margin-top:12px"><button class="small" onclick="closeModal();ctlOrgForm(\''+o.id+'\')">Edit organisation</button><span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlRoleDetail(r){ var us=CTL.users.filter(function(x){return x.role===r;});
  var caps=CTL_ROLE_CAPS.filter(function(c){ return c.indexOf(r)>=0; });
  modal('<h2>Role — '+CTL_ROLES[r]+'</h2><p class="small mut">A user\u2019s role decides what they can administer; their licence decides which apps they can use.</p><h4 style="font-size:12.5px;margin:12px 0 6px">Capabilities</h4>'+caps.map(function(c){ return '<div class="planline">'+esc(c[0])+'</div>'; }).join('')+'<h4 style="font-size:12.5px;margin:14px 0 6px">Held by — tap a user for their detail</h4>'+(us.length?us.map(function(x){ return '<div class="ctl-modal-row" onclick="closeModal();ctlUserGo(\''+x.id+'\')"><b>'+esc(x.name)+'</b> '+(x.status!=='Active'?'<span class="mut">('+x.status.toLowerCase()+')</span> ':'')+ctlStatusChip(x.status)+'<span class="row-go">›</span></div>'; }).join(''):'<p class="mut">Nobody holds this role.</p>')+ctlModalFoot()); }
function ctlRoleCapDetail(i){ var c=CTL_ROLE_CAPS[i]; if(!c) return;
  modal('<h2>Capability</h2>'+kv([['Capability',esc(c[0])],['Roles with this capability',c.slice(1).map(function(r){ return CTL_ROLES[r]; }).join(', ')]])+'<p class="small mut">Role enforcement for the other roles is shown as policy in this local model — the console itself is only reachable inside an owner session. Entitlement enforcement (which apps a user can open) is live — see Products.</p>'+ctlModalFoot()); }
function ctlProductDetail(appId, uid){ var a=appById(appId); if(!a) return; var pu=ctlUser(uid)||CTL.users[0];
  var on=!!(CTL.ent[pu.id]&&CTL.ent[pu.id][appId]);
  var rows=CTL.users.map(function(x){ var o2=!!(CTL.ent[x.id]&&CTL.ent[x.id][appId]); return '<div class="ctl-modal-row" onclick="closeModal();ctlUserGo(\''+x.id+'\')"><b>'+esc(x.name)+'</b> '+(o2?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>')+'<span class="row-go">›</span></div>'; }).join('');
  var lics=ctlUserLicences(pu.id);
  modal('<h2>'+esc(a.name)+'</h2>'+kv([['Application',esc(a.name)],['Suite','PF3D Studio'],['Entitled for '+pu.name,on?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>'],['Licences held by '+pu.name,lics.length?lics.map(function(l){ return esc(l.product)+' ('+ctlLicStatus(l)+')'; }).join('<br>'):'None']])+'<p class="small mut">Switching an app off for a user makes it unavailable across the suite, with an explanation — never a dead end. Changes are audited.</p><h4 style="font-size:12.5px;margin:14px 0 6px">Entitled users — tap a user for their detail</h4>'+rows+'<div class="row" style="margin-top:12px"><button class="small" onclick="closeModal();ctlEntToggle(\''+pu.id+'\',\''+appId+'\')">'+(on?'Switch off for '+esc(pu.name):'Switch on for '+esc(pu.name))+'</button><span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlFeatureDetail(fid, uid){ var f=null; CTL_FEATURES.forEach(function(x){ if(x.id===fid) f=x; }); if(!f) return; var pu=ctlUser(uid)||CTL.users[0];
  var on=!!(CTL.featEnt[pu.id]&&CTL.featEnt[pu.id][fid]);
  var rows=CTL.users.map(function(x){ var o2=!!(CTL.featEnt[x.id]&&CTL.featEnt[x.id][fid]); return '<div class="ctl-modal-row" onclick="closeModal();ctlUserGo(\''+x.id+'\')"><b>'+esc(x.name)+'</b> '+(o2?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>')+'<span class="row-go">›</span></div>'; }).join('');
  modal('<h2>'+esc(f.label)+'</h2>'+kv([['Feature',esc(f.label)],['Entitled for '+pu.name,on?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>']])+'<h4 style="font-size:12.5px;margin:14px 0 6px">Entitled users — tap a user for their detail</h4>'+rows+'<div class="row" style="margin-top:12px"><button class="small" onclick="closeModal();ctlFeatToggle(\''+pu.id+'\',\''+fid+'\')">'+(on?'Switch off for '+esc(pu.name):'Switch on for '+esc(pu.name))+'</button><span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlMotorsportDetail(){ var lics=CTL.licences.filter(function(l){ return l.product.indexOf('Motorsport')>=0; });
  modal('<h2>PF3D Motorsport apps</h2><p class="small mut">Covered by licence \u201cPF3D Motorsport \u2014 Full Suite\u201d — the Motorsport suite is not part of this build, so its apps have no screens here; entitlement is held at product level until the suite ships.</p>'+(lics.length?lics.map(function(l){ return '<div class="ctl-modal-row" onclick="closeModal();CTL.sel.lic=\''+l.id+'\';ctlSave();setStep(\'control\',\'licences\')"><b>'+esc(l.product)+'</b> <span class="mut">'+esc(ctlHolderName(l))+' · '+ctlSeatsUsed(l.id)+' of '+l.seats+' seats · '+esc(l.expires)+'</span> '+ctlStatusChip(ctlLicStatus(l))+'<span class="row-go">›</span></div>'; }).join(''):'<p class="mut">No Motorsport licence recorded.</p>')+ctlModalFoot()); }
function ctlAlertDetail(i){ var a=CTL.alerts[i]; if(!a) return;
  modal('<h2>Alert — '+esc(a.id)+'</h2>'+kv([['Alert','<b class="mono">'+esc(a.id)+'</b>'],['Severity',a.sev],['Status',a.status],['When','<span class="mono">'+esc(a.when)+'</span>'],['Detail',esc(a.text)]])+'<p class="small mut">Alerts are raised by the console\u2019s own checks (token bursts, failed owner access, licence expiry). Acknowledging or resolving writes an audit entry.</p><div class="row" style="margin-top:10px">'+(a.status==='Open'?'<button class="small" onclick="closeModal();ctlAlertSet('+i+',\'Acknowledged\')">Acknowledge</button>':'')+(a.status!=='Resolved'?'<button class="small primary" onclick="closeModal();ctlAlertSet('+i+',\'Resolved\')">Resolve</button>':'')+'<span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function ctlSessionDetail(id){ var s=null; CTL.sessions.forEach(function(x){ if(x.id===id) s=x; }); if(!s) return; var su=ctlUser(s.user);
  modal('<h2>Session — '+esc(s.id)+'</h2>'+kv([['Session','<span class="mono">'+esc(s.id)+'</span>'],['User',su?esc(su.name):'—'],['Device',esc(s.device)],['Started','<span class="mono">'+esc(s.started)+'</span>'],['Last active','<span class="mono">'+esc(s.last)+'</span>'],['Status',s.status+(s.current?' (this browser)':'')]])+'<p class="small mut">Revoking a session ends it at the next check and is confirmed and audited; revoking this browser\u2019s session signs you out and locks the console immediately.</p><div class="row" style="margin-top:10px">'+(s.status==='Active'?'<button class="small primary" onclick="closeModal();ctlSessionRevoke(\''+s.id+'\')">Revoke session</button>':'')+'<span style="flex:1"></span><button class="primary" onclick="closeModal()">Close</button></div>'); }
function splitElFromEvent(e){ var t=e.target; return (t&&t.closest)? t.closest('.split') : null; }
document.addEventListener('pointerdown',function(e){
  var s=splitElFromEvent(e); if(!s) return;
  var ws=s.closest('.ws'); if(!ws) return;
  var kind=s.getAttribute('data-split');
  e.preventDefault();
  if(s.focus) s.focus();
  var startX=e.clientX, startY=e.clientY;
  var body=ws.querySelector('.ws-body'), bot=ws.querySelector('.bottom');
  var railEl=ws.querySelector('.rail'), inspEl=ws.querySelector('.insp');
  var startRail=railEl?railEl.offsetWidth:WSZ.rail, startInsp=inspEl?inspEl.offsetWidth:WSZ.insp, startBot=bot?bot.offsetHeight:0;
  var bodyW=body?body.clientWidth:0, wsH=ws.clientHeight, raf=0;
  document.body.classList.add('splitting', kind==='bottom'?'splitting-h':'splitting-v');
  function move(ev){
    if(kind==='rail') WSZ.rail=Math.max(120,Math.min(460,Math.max(160,bodyW-580),startRail+(ev.clientX-startX)));
    else if(kind==='insp') WSZ.insp=Math.max(200,Math.min(620,Math.max(240,bodyW-580),startInsp-(ev.clientX-startX)));
    else WSZ.bottom=Math.max(44,Math.min(Math.round(wsH*0.6),startBot+(startY-ev.clientY)));
    applyWSZ(ws);
    if(!raf) raf=requestAnimationFrame(function(){ raf=0; refitViewports(); });
  }
  function up(){ document.removeEventListener('pointermove',move); document.removeEventListener('pointerup',up); document.removeEventListener('pointercancel',up); document.body.classList.remove('splitting','splitting-v','splitting-h'); refitViewports(); }
  document.addEventListener('pointermove',move);
  document.addEventListener('pointerup',up);
  document.addEventListener('pointercancel',up);
});
document.addEventListener('dblclick',function(e){
  var s=splitElFromEvent(e); if(!s) return;
  var kind=s.getAttribute('data-split');
  if(kind==='rail') WSZ.rail=196; else if(kind==='insp') WSZ.insp=300; else WSZ.bottom=0;
  var ws=s.closest('.ws'); if(ws) applyWSZ(ws);
  refitSoon();
});
document.addEventListener('keydown',function(e){
  var s=splitElFromEvent(e); if(!s) return;
  var kind=s.getAttribute('data-split'), d=e.shiftKey?40:12, used=true;
  if(kind==='rail'){ if(e.key==='ArrowLeft') WSZ.rail-=d; else if(e.key==='ArrowRight') WSZ.rail+=d; else used=false; WSZ.rail=Math.max(120,Math.min(460,WSZ.rail)); }
  else if(kind==='insp'){ if(e.key==='ArrowLeft') WSZ.insp+=d; else if(e.key==='ArrowRight') WSZ.insp-=d; else used=false; WSZ.insp=Math.max(200,Math.min(620,WSZ.insp)); }
  else { if(e.key==='ArrowUp') WSZ.bottom=(WSZ.bottom||150)+d; else if(e.key==='ArrowDown') WSZ.bottom=(WSZ.bottom||150)-d; else used=false; WSZ.bottom=Math.max(44,Math.min(600,WSZ.bottom)); }
  if(used){ e.preventDefault(); var ws=s.closest('.ws'); if(ws) applyWSZ(ws); refitSoon(); }
});
function popOut(){ popOutApp(S.route); }
function aiProposals(){ modal('<h2>AI proposals — human approval required</h2><p class="small mut">AI may propose; it never silently releases manufacturing-critical output. Approving applies the change and writes an event record.</p>'+
  '<div class="card" style="margin-bottom:10px"><b>PF3DPrint:</b> orientation candidates for the loaded model are measured in Print → Orientation (heights, overhang and bed contact from its triangles). Review the scores there before releasing a job.<div class="row" style="margin-top:8px"><button class="primary small" onclick="approveAI(\'Print orientation reviewed\')">Approve & apply</button><button class="small" onclick="closeModal()">Dismiss</button></div></div>'+
  '<div class="card"><b>PF3DOptimise:</b> the parameter study runs on the loaded model through Stress\'s beam check — Pareto points write a section override that Stress reads immediately. Run it in PF3DOptimise.<div class="row" style="margin-top:8px"><button class="primary small" onclick="approveAI(\'Optimise study reviewed\')">Approve & apply</button><button class="small" onclick="closeModal()">Dismiss</button></div></div>'); }
function approveAI(what){ if(what.indexOf('Boss')===0){ if(!S.model||!S.model.params){ toast('No parametric (PF3D) model loaded — that proposal needs restored dimensions to write to.'); closeModal(); return; } S.model.params.bossDia=33; if(S.design) S.design.bossDia=33; } logEvent('AI.ProposalApproved', what); closeModal(); toast('Approved: '+what); render(); }
function aiPolicy(){ modal('<h2>AI policy</h2><p>Per the brief: AI output is a <b>proposal</b>. Manufacturing-critical results — released geometry, toolpaths, inspection sign-off — require a human approval step, which is recorded in the event log with author and timestamp.</p><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Understood</button></div>'); }
function aboutBox(){ modal('<h2>About PF3D Studio — web build</h2><p>One web app containing the suite\'s 21 applications as modules over shared engines (three.js viewport; B-rep and solver WASM engines load on demand) and one shared data model: project UUIDs, explicit units and coordinate frames, stable geometry references, versioned event records.</p><p class="small mut">Web build v4.9 — Control is now fully interactive: every dashboard card and every list row opens its detail — users, licences, seats, tokens, devices, security, audit, organisations, roles and products. v4.9 replaces the v4.8 dashboard accordion with collapse-back: tapping a dashboard card opens its section, and the section header carries a collapse chevron that returns to the dashboard — and licence keys are stored in full in this owner-only console, revealed only after a one-time code verifies (sent by text by default, or by email as a backup if the text does not arrive). Upload-first: there are no sample models; every app works on the one model you upload, shared across the suite. v4.0 adds cross-device sync: signed in with Sync on, the shared model and suite state sync through your own cloud account (Firestore metadata + Cloud Storage geometry) so the model follows you between phone and computer; simultaneous edits on two devices do not merge — the newer write wins and the other is kept in the sync panel as a superseded change you can re-apply or discard. v4.1 adds the printer database: 151 real FDM and resin printers from 2021–2026 to browse, install into My printers and send models to — shared by Print, Split and Manufacture, with figures a manufacturer does not publish shown as “not published”, never guessed. v4.5 adds true-CSG embossed part numbers in Split (the number is fused into or cut from the exported mesh with embedded manifold-3d) and finishes the PF3DControl console (licence-gated entitlements, feature gating, live alerts, real token consumption from Generate, organisation management, real sessions, seat integrity, device approval and wider CSV exports). Design\u2019s internal feature-tree state stays on the device that made it in this build. PF3DProject, PF3DConvert and PFVault run their real cores (per-project tasks with sign-off milestones, true file-to-file conversion with measured round-trip reports, and a revision-history Vault with locks, pinned releases and local persistence). PF3DControl is the full admin console (dashboard, users, organisations, roles, products &amp; entitlements, licences, tokens, seats, devices, security, audit, policies) and the suite\u2019s single licensing authority: every app reads its entitlement state from it. The console now runs the full local lifecycle — licence generation and assignment, token issue with usage counters, per-organisation seat pools, user suspension, session and device revocation, and a filterable audit trail with CSV export — all of it a local model in this browser, with no server-side enforcement behind it.</p><p class="small mut">The console now unlocks with real Google sign-in (Firebase Authentication, owner account only), and your profile — including the Quick Launch tile order — syncs to your cloud profile while you are signed in. While you are signed in with Sync on, the shared model (metadata in Firestore, geometry in Cloud Storage, under your account only) and the suite state also sync, so the model follows you between devices; signed out or with Sync off, everything stays on this device. Cloud storage is metered against your tier allowance (5 GB hobbyist, 50 GB small business) in the sync panel. PF3DControl is the owner\'s private admin console and does not appear in the customer launcher.</p><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Close</button></div>'); }
function limitsBox(){ modal('<h2>Honest limits of this build</h2><ul class="small" style="line-height:1.7;padding-left:18px"><li>Browser memory limits: small/medium models work well; billion-point industrial scans need chunking (later phase).</li><li>CAD import in this build is done by the built-in browser parsers: faceted B-reps and planar/cylindrical faces are tessellated locally, and faces the parser cannot tessellate are counted and reported. No external CAD kernel is loaded.</li><li>PF3DStress is a simplified static analysis with stated assumptions — not certified FEA.</li><li>PF3DControl sign-in is real — Google via Firebase Authentication, owner account only — but the console itself is still a local model: licensing, tokens and seats live in this browser, and the production entitlement authority, MFA, signed offline licences and atomic token accounting are not built yet.</li><li>Multi-screen working uses separate browser windows (not tabs): drag a tile out and it opens as a full-size window with only the top bar, which you drag onto the other monitor. All open windows share one workspace and sync live (BroadcastChannel + local storage). The Muse preview panel blocks pop-up windows entirely, so drag-out only works running top-level in a real browser, e.g. the live site.</li><li>CNC covers 2.5D operations; Mold covers parting/draft/core-cavity guidance; Optimise covers parameter studies — deeper phases are labelled in each app.</li></ul><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Close</button></div>'); }
function keysBox(){ modal('<h2>Keyboard shortcuts</h2><dl class="kv"><dt>Ctrl/⌘ K</dt><dd>Quick Select</dd><dt>Ctrl/⌘ S</dt><dd>Save checkpoint</dd><dt>Ctrl/⌘ Z / Y</dt><dd>Undo / redo (session)</dd><dt>Esc</dt><dd>Close dialog / menus</dd><dt>Drag in viewport</dt><dd style="font-family:var(--sans)">Orbit · right-drag pan · wheel zoom</dd></dl><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Close</button></div>'); }
function statusBox(){ modal('<h2>Brief status register</h2><p class="small mut">Status vocabulary from the brief: Planned / Implemented / Tested / Verified — a GUI existing does not make an app complete.</p><table><thead><tr><th>#</th><th>Application</th><th>Wave</th><th>Status</th></tr></thead><tbody>'+APPS.map(function(a){return '<tr><td>'+a.n+'</td><td>'+a.name+(a.ownerOnly?' (owner only)':'')+'</td><td>'+a.wave+'</td><td>'+a.status+'</td></tr>';}).join('')+'</tbody></table><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="primary" onclick="closeModal()">Close</button></div>'); }

/* ---------- account menu + PF3DControl owner gate ---------- */
function buildAccount(){
  var m=document.getElementById('acctMenu');
  var items = [
    '<button onclick="openAccount()">My account — profile, licences, devices</button>',
    '<button onclick="openApp(\'vault\')">My releases (PFVault)</button>',
    '<div class="sep"></div>'
  ];
  if(S.owner){ items.push('<button onclick="openApp(\'control\')"><span><b style="color:var(--amb)">PF3DControl</b> — owner console</span><span class="kbd">owner</span></button>'); items.push('<button onclick="ownerOut()">Sign out &amp; lock owner console</button>'); }
  else if(typeof FB!=='undefined' && FB.user){ items.push('<button onclick="ownerGate()"><span>Signed in as '+esc(FB.user.email)+'</span><span class="kbd">not owner</span></button>'); items.push('<button onclick="ownerOut()">Sign out</button>'); }
  else { items.push('<button onclick="ownerGate()">Owner sign-in with Google (Paul only)</button>'); }
  m.innerHTML = items.join('');
  document.getElementById('acctBtn').textContent = S.owner ? '★' : 'P';
}
document.getElementById('acctBtn').addEventListener('click',function(e){ e.stopPropagation(); var m=document.getElementById('acctMenu'); m.style.display = m.style.display==='block'?'none':'block'; });
function ownerGate(){ document.getElementById('acctMenu').style.display='none';
  var fbOk=(typeof FB!=='undefined' && !!FB.auth), u=fbOk?FB.user:null;
  var statusHtml='';
  if(u && !FB.isOwner){ statusHtml='<div class="note" style="margin-bottom:12px">You are signed in as <b>'+esc(u.email)+'</b>. That is not the owner account, so <b>PF3DControl stays locked</b> for this sign-in. Sign out and sign in again with the owner Google account to unlock it.</div>'; }
  else if(fbOk && FB.lastError){ statusHtml='<div class="note" style="margin-bottom:12px"><b>Sign-in did not complete.</b> '+esc(FB.lastError)+'</div>'; }
  var actionHtml = !fbOk
    ? '<div class="note">Google sign-in could not start in this browser — the sign-in service did not load, so PF3DControl stays locked here. On the live site (<span class="mono">pf3dstudio.com</span>) sign-in runs normally.</div>'
    : (u && !FB.isOwner)
    ? '<div class="row"><button class="primary" onclick="ownerOut()" style="flex:1">Sign out of '+esc(u.email)+'</button></div>'
    : '<button type="button" class="gbtn" onclick="fbGoogleSignIn()"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg><span>Sign in with Google</span></button>';
  modal('<h2>PF3DControl — owner sign-in</h2><p class="small mut">PF3DControl is Paul\'s private admin console (accounts, licences, tokens, seats, security, audit). It is not part of the customer suite and never appears in the Apps launcher or Quick Select. Customer account self-service lives in <b>My account</b>, inside PF3DStudio.</p>'+statusHtml+actionHtml+'<p class="tiny mut" style="margin-top:12px">Only the owner account — <span class="mono">paulhesketh76@gmail.com</span> — unlocks the console. Any other Google account can sign in, but Control stays locked for it. Sign-in opens Google in a pop-up window on phone and desktop alike, and the result comes straight back to this page; only if the pop-up is blocked does it fall back to a full-page Google redirect and return.</p><p class="tiny mut">This sign-in is real, and it is only the front door: PF3DControl\'s licence, token and seat records are still a local model in this browser — the server-side entitlement authority, MFA, signed offline licences and atomic token accounting from the production brief are not built yet.</p><div id="ogErr" class="small bad"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button></div>'); }
function ownerOut(){ var who=(typeof FB!=='undefined' && FB.user)?FB.user.email:'paulhesketh76@gmail.com'; var wasOwner=S.owner; S.owner=false; S.role='customer'; if(typeof CTL!=='undefined' && CTL.sessions){ CTL.sessions.forEach(function(s){ if(s.current){ if(s.status==='Active') s.status='Ended'; s.current=false; } }); if(typeof ctlSave==='function') ctlSave(); } S.audit.unshift({t:nowT(), who:who, what:wasOwner?'Owner signed out (Google) — console locked':'Signed out (Google)'}); if(typeof ctlAudit==='function') ctlAudit('Sign-in', wasOwner?'Owner signed out (Google) — console locked':'Signed out (Google)', who); if(typeof FB!=='undefined'){ FB.user=null; FB.isOwner=false; if(FB.auth){ try{ FB.auth.signOut().catch(function(){}); }catch(e){} } } buildAccount(); if(S.route==='control') openApp('studio'); else render(); toast(wasOwner?'Signed out. PF3DControl is locked.':'Signed out.'); }
function openAccount(){ document.getElementById('acctMenu').style.display='none'; openApp('studio'); S.step.studio='account'; render(); }

/* ---------- routing & workspace frame ---------- */
function openApp(id){ if(id==='control' && !S.owner){ ownerGate(); return; } S.route=id; if(id==='studio'){ S.step.studio='empty'; } else if(!S.step[id]) S.step[id]=defaultStep(id); render(); var v=document.getElementById('view'); if(v) v.scrollTop=0; }
function openLauncher(){ openApp('studio'); S.step.studio='apps'; render(); }
function defaultStep(id){ return ({studio:'empty', design:'model', generate:'create', materials:'library', mold:'draft', print:'setup', manufacture:'orders', project:'tasks', convert:'convert', cnc:'ops', optimise:'study', repair:'checks', reverse:'import', split:'model', texture:'maps', mesh:'inspect', inspect:'deviation', vault:'assets', platform:'registry', stress:'setup', control:'dashboard'})[id]||'main'; }
function setStep(app, step){ S.step[app]=step; if(app==='control'&&typeof CTL!=='undefined'){ CTL.dashOpen=null; if(typeof ctlSave==='function') ctlSave(); } render(); }
function statusStrip(extra){ var p=proj(); return '<div class="statusstrip"><span>Project <b>'+esc(p.name)+'</b></span><span>Rev <b>'+p.rev+'</b></span><span>Units <b>'+p.units+'</b></span><span>Frame <b>'+p.frame+'</b></span><span>Material <b>'+matById(p.material).name+'</b></span><span>Sync <b>'+(S.sync?'on':'OFF — changes held locally')+'</b></span><span>Role <b>'+(S.owner?'owner (Paul)':'customer')+'</b></span>'+(extra||'')+'</div>'; }
function wsFrame(app, railGroups, centerHTML, inspHTML, bottomHTML){
  var rail = (typeof railGroups==='string') ? railGroups : railGroups.map(function(g){ return '<h4>'+g.title+'</h4>'+g.items.map(function(it){ return '<button class="'+(S.step[app.id]===it.id?'on':'')+'" onclick="setStep(\''+app.id+'\',\''+it.id+'\')">'+it.label+(it.n?'<span class="n">'+it.n+'</span>':'')+'</button>'; }).join(''); }).join('');
  var zstyle='--railw:'+WSZ.rail+'px;--inspw:'+WSZ.insp+'px'+(WSZ.bottom?';--both:'+WSZ.bottom+'px':'');
  var wcls='ws'+(WSP.max?' ws-max':'')+(WSP.insp?'':' no-insp')+(WSP.bottom?'':' no-bottom');
  var splitTip='Drag to resize the work window · double-click resets · arrow keys nudge when focused';
  return '<div class="'+wcls+'" style="'+zstyle+'"><div class="ws-head"><div class="appic">'+IC[app.icon]+'</div><div><h1>'+app.name+'</h1><div class="crumb">'+app.cat+' · Wave '+app.wave+' · Application '+app.n+' of '+APPS.length+'</div></div><span class="chip st-'+app.status+'">'+app.status+'</span><span class="chip">'+esc(proj().name)+' · Rev '+proj().rev+'</span><div style="margin-left:auto" class="row"><button class="small ghost" onclick="openApp(\'studio\')">← Suite home</button><button class="small ghost" id="maxBtn" onclick="toggleMaxWork()">'+(WSP.max?'Restore panels':'Maximise work window')+'</button><button class="small ghost" onclick="popOut()">Pop out</button></div></div>'+
  '<div class="ws-body'+(rail?'':' norail')+'">'+(rail?'<aside class="rail">'+rail+'</aside><div class="split split-v split-r" data-split="rail" tabindex="0" role="separator" aria-orientation="vertical" aria-label="Resize navigation panel" title="'+splitTip+'"></div>':'')+'<section class="center">'+centerHTML+'</section><div class="split split-v split-i" data-split="insp" tabindex="0" role="separator" aria-orientation="vertical" aria-label="Resize inspector panel" title="'+splitTip+'"></div><aside class="insp">'+inspHTML+'</aside></div>'+
  '<div class="split split-h split-b" data-split="bottom" tabindex="0" role="separator" aria-orientation="horizontal" aria-label="Resize messages panel" title="'+splitTip+'"></div>'+
  '<div class="bottom"><h4>Messages · event bus</h4><div class="log" id="evtLog">'+S.events.slice(0,8).map(evtRow).join('')+'</div>'+(bottomHTML||'')+'</div>'+statusStrip()+'</div>';
}
function inspSection(title, body){ return '<h3>'+title+'</h3>'+body; }
function kv(rows){ return '<dl class="kv">'+rows.map(function(r){return '<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>';}).join('')+'</dl>'; }
function render(){
  var v=document.getElementById('view'); disposeViewports();
  var id=S.route, app=appById(id);
  if(id==='studio') v.innerHTML = viewStudio();
  else if(id!=='control' && typeof appEntitled==='function' && typeof viewAppUnavailable==='function' && !appEntitled(id)) v.innerHTML = viewAppUnavailable(app);
  else if(RENDER[id]) v.innerHTML = RENDER[id](app);
  else v.innerHTML = viewStudio();
  mountViewports();
}

/* ================= three.js viewport helpers ================= */
var liveViewports=[];
function disposeViewports(){ liveViewports.forEach(function(vp){ try{ vp.renderer.dispose(); cancelAnimationFrame(vp.raf); }catch(e){} }); liveViewports=[]; }
function makeViewport(el, opts){
  opts=opts||{};
  if(!window.THREE){ el.innerHTML='<div class="vpfallback">3D viewport unavailable — the three.js library could not be loaded (network required once, then cached). All data panels in this app still work.</div>'; return null; }
  var w=el.clientWidth||600, h=el.clientHeight||340;
  var renderer=new THREE.WebGLRenderer({antialias:true}); renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); renderer.setSize(w,h); renderer.setClearColor(0x0a0b0d); el.appendChild(renderer.domElement);
  var scene=new THREE.Scene();
  scene.add(new THREE.AmbientLight(0x8899aa,.55));
  var key=new THREE.DirectionalLight(0xffffff,.95); key.position.set(120,180,140); scene.add(key);
  var rim=new THREE.DirectionalLight(0xff7a1a,.35); rim.position.set(-140,-60,-120); scene.add(rim);
  var grid=new THREE.GridHelper(400,40,0x3a3f47,0x22262c); grid.rotation.x=0; scene.add(grid);
  var cam=new THREE.PerspectiveCamera(42,w/h,.1,4000); cam.position.set(170,150,190); cam.up.set(0,0,1);
  var controls=new THREE.OrbitControls(cam,renderer.domElement); controls.target.set(0,0,10); controls.enableDamping=true;
  var vp={el:el,renderer:renderer,scene:scene,camera:cam,controls:controls,raf:0};
  (function loop(){ vp.raf=requestAnimationFrame(loop); controls.update(); renderer.render(scene,cam); })();
  liveViewports.push(vp);
  return vp;
}
function matStd(color, rough, metal){ return new THREE.MeshStandardMaterial({color:color, roughness:rough==null?.55:rough, metalness:metal==null?.25:metal}); }
function bracketGroup(p, color){
  /* p.flags optionally suppresses features ({bore,boss,holes,dome}: false = off) —
     PF3DDesign's rollback bar and per-feature suppression drive it. Callers that
     pass no flags (Split, Print, Mold, Stress, Inspect, Reverse) get the full part.
     p.edgeBreak > 0 bevels the plate extrusion (the F6 chamfer); p.holeInset sets
     the corner-hole inset (default 14 mm, as before).
     PF3DDesign also passes, all optional and off by default: padRev / padMid
     (extrude direction), draftDeg (pad draft taper), filletR (edge fillet bevel),
     bolt {dia,n,holeDia} (circular pattern holes), slot {w,l,x,y} (extruded cut),
     csink / noCbore / boreBlind (Hole Wizard variants), mirrorDome, bead {dia}
     (swept edge bead), stud {bd,td,h} (lofted stud), rib {th,h,len} (rib wall),
     bossMid / bossThru / bossDraftDeg (boss extrude options). */
  var fl=p.flags||{};
  var g=new THREE.Group();
  var shape=new THREE.Shape();
  shape.moveTo(-p.w/2,-p.d/2); shape.lineTo(p.w/2,-p.d/2); shape.lineTo(p.w/2,p.d/2); shape.lineTo(-p.w/2,p.d/2); shape.closePath();
  var off=p.holeInset||14;
  if(fl.holes!==false){ [[-p.w/2+off,-p.d/2+off],[p.w/2-off,-p.d/2+off],[-p.w/2+off,p.d/2-off],[p.w/2-off,p.d/2-off]].forEach(function(pt){ var h=new THREE.Path(); h.absarc(pt[0],pt[1],p.holeDia/2,0,Math.PI*2,true); shape.holes.push(h); }); }
  if(fl.bore!==false){ var bore=new THREE.Path(); bore.absarc(0,0,p.boreDia/2,0,Math.PI*2,true); shape.holes.push(bore); }
  if(p.bolt){ for(var bi=0;bi<p.bolt.n;bi++){ var ba=bi/p.bolt.n*Math.PI*2+Math.PI/6, bh=new THREE.Path(); bh.absarc(Math.cos(ba)*p.bolt.dia/2,Math.sin(ba)*p.bolt.dia/2,p.bolt.holeDia/2,0,Math.PI*2,true); shape.holes.push(bh); } }
  if(p.slot){ var sp=new THREE.Path(), sx=p.slot.x-p.slot.w/2, sy=p.slot.y-p.slot.l/2; sp.moveTo(sx,sy); sp.lineTo(sx+p.slot.w,sy); sp.lineTo(sx+p.slot.w,sy+p.slot.l); sp.lineTo(sx,sy+p.slot.l); sp.closePath(); shape.holes.push(sp); }
  var eb=p.edgeBreak||0, fr=p.filletR||0;
  var bev=Math.max(eb,fr), bevSeg=fr>eb?4:2;
  var geo=new THREE.ExtrudeGeometry(shape,{depth:p.t,bevelEnabled:bev>0,bevelThickness:bev,bevelSize:bev>0?Math.min(bev,Math.max(.1,p.t/2-.1)):0,bevelSegments:bevSeg,curveSegments:36});
  if(p.draftDeg){ var tn=Math.tan(p.draftDeg*Math.PI/180), posA=geo.attributes.position;
    for(var vi=0;vi<posA.count;vi++){ var vz=Math.max(0,Math.min(p.t,posA.getZ(vi))), ins=tn*vz;
      posA.setX(vi, posA.getX(vi)*Math.max(.2,(p.w/2-ins)/(p.w/2))); posA.setY(vi, posA.getY(vi)*Math.max(.2,(p.d/2-ins)/(p.d/2))); }
    geo.computeVertexNormals(); }
  var z0=p.padMid? -p.t/2 : (p.padRev? -p.t : 0), topZ=z0+p.t;
  geo.translate(0,0,z0);
  var plate=new THREE.Mesh(geo, matStd(color||0xb9bec6,.5,.35)); g.add(plate);
  if(fl.bore!==false){
    if(!p.noCbore && p.cboreDepth>0){ if(p.csink){ var cone=new THREE.Mesh(new THREE.CylinderGeometry(p.cboreDia/2,p.boreDia/2,p.cboreDepth,40,1,true), matStd(0x8f959d,.45,.4)); cone.rotation.x=Math.PI/2; cone.position.z=topZ-p.cboreDepth/2+.01; g.add(cone); }
      else { var cb=new THREE.Mesh(new THREE.CylinderGeometry(p.cboreDia/2,p.cboreDia/2,p.cboreDepth,40), matStd(0x8f959d,.45,.4)); cb.rotation.x=Math.PI/2; cb.position.z=topZ-p.cboreDepth/2+.01; g.add(cb); } } }
  if(fl.boss!==false && p.bossDia && p.bossH){ var bR=p.bossDia/2, bTopR=p.bossDraftDeg? Math.max(2,bR-Math.tan(p.bossDraftDeg*Math.PI/180)*p.bossH) : bR;
    var bH=p.bossH, bZ=topZ+p.bossH/2;
    if(p.bossMid){ bZ=topZ; } else if(p.bossThru){ bH=p.bossH+p.t; bZ=topZ+p.bossH/2-p.t/2; }
    var boss=new THREE.Mesh(new THREE.CylinderGeometry(bTopR,bR,bH,44), matStd(p.bossAltColor||color||0xb9bec6,.5,.35)); boss.rotation.x=Math.PI/2; boss.position.z=bZ; g.add(boss);
    if(fl.bore!==false){ if(p.boreBlind){ var btH=Math.min(p.boreBlind,p.bossH), boreTopB=new THREE.Mesh(new THREE.CylinderGeometry(p.boreDia/2,p.boreDia/2,btH,36), matStd(0x2c2f34,.7,.1)); boreTopB.rotation.x=Math.PI/2; boreTopB.position.z=topZ+p.bossH-btH/2; g.add(boreTopB); }
      else { var boreTop=new THREE.Mesh(new THREE.CylinderGeometry(p.boreDia/2,p.boreDia/2,p.bossH+.2,36), matStd(0x2c2f34,.7,.1)); boreTop.rotation.x=Math.PI/2; boreTop.position.z=topZ+p.bossH/2; g.add(boreTop); } } }
  if(fl.bore!==false && p.boreBlind){ var entryZ=topZ+((fl.boss!==false&&p.bossDia&&p.bossH)?p.bossH:0);
    var fld=new THREE.Mesh(new THREE.CylinderGeometry(p.boreDia/2,p.boreDia/2,.8,36), matStd(0x8f959d,.5,.35)); fld.rotation.x=Math.PI/2; fld.position.z=entryZ-p.boreBlind; g.add(fld); }
  if(fl.dome!==false){ var dome=new THREE.Mesh(new THREE.SphereGeometry(p.domeR,28,14,0,Math.PI*2,0,Math.PI/2), matStd(0xff8f3d,.4,.2));
    dome.rotation.x=-Math.PI/2; dome.position.set(-p.w/2+26,-p.d/2+22,topZ); g.add(dome);
    if(p.mirrorDome){ var dm=dome.clone(); dm.position.x=p.w/2-26; g.add(dm); } }
  if(p.bead){ var bead=new THREE.Mesh(new THREE.CylinderGeometry(p.bead.dia/2,p.bead.dia/2,p.w*.92,20), matStd(color||0xb9bec6,.5,.35)); bead.rotation.z=Math.PI/2; bead.position.set(0,-p.d/2,topZ); g.add(bead); }
  if(p.stud){ var stud=new THREE.Mesh(new THREE.CylinderGeometry(p.stud.td/2,p.stud.bd/2,p.stud.h,36), matStd(color||0xb9bec6,.5,.35)); stud.rotation.x=Math.PI/2; stud.position.set(p.w/2-26,p.d/2-22,topZ+p.stud.h/2); g.add(stud); }
  if(p.rib){ var rib=new THREE.Mesh(new THREE.BoxGeometry(p.rib.len,p.rib.th,p.rib.h), matStd(color||0xb9bec6,.5,.35)); rib.position.set(0,p.d/2-30,topZ+p.rib.h/2); g.add(rib); }
  return g;
}
/* Per-vertex colour heat maps — three.js carries a colour channel the native
   renderer lacks (repo audit), so deviation and von Mises maps are real colour here. */
function heatColor(t){ t=Math.max(0,Math.min(1,t)); var stops=[[0.13,0.24,0.85],[0.1,0.65,0.9],[0.15,0.8,0.4],[0.98,0.85,0.2],[0.95,0.45,0.1],[0.9,0.1,0.1]]; var x=t*(stops.length-1), i=Math.min(stops.length-2,Math.floor(x)), f=x-i; var a=stops[i],b=stops[i+1]; return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f]; }
function colorizeGroup(g, fn){ g.traverse(function(o){ if(!o.isMesh) return; var geo=o.geometry.index? o.geometry.toNonIndexed(): o.geometry; var pos=geo.attributes.position; var col=new Float32Array(pos.count*3);
  for(var i=0;i<pos.count;i++){ var c=fn(pos.getX(i),pos.getY(i),pos.getZ(i)); col[i*3]=c[0]; col[i*3+1]=c[1]; col[i*3+2]=c[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(col,3)); o.geometry=geo; o.material=new THREE.MeshStandardMaterial({vertexColors:true, roughness:.55, metalness:.15}); }); }
function mountViewports(){ document.querySelectorAll('[data-vp]').forEach(function(el){ var kind=el.getAttribute('data-vp'); var vp=makeViewport(el); if(!vp) return; VP_BUILD[kind] && VP_BUILD[kind](vp, el); }); }
/* Keep every live 3D viewport matched to its element's current size — called
   when the browser window resizes and while the workspace splitters drag, so
   the work window's canvas fills the space it is given instead of staying at
   the size it was first mounted with. */
function refitViewports(){ liveViewports.forEach(function(vp){ if(!vp.el||!vp.el.clientWidth||!vp.el.clientHeight) return; var w=vp.el.clientWidth, h=vp.el.clientHeight; vp.camera.aspect=w/h; vp.camera.updateProjectionMatrix(); vp.renderer.setSize(w,h,false); }); }
window.addEventListener('resize',function(){ refitViewports(); });
var VP_BUILD={};
