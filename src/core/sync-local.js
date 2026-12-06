/* ================= cross-window sync — every open window stays in sync =================
   Multi-screen working means several windows of this page open at once, each
   showing a different app. Whatever happens in one window — switching project,
   editing the design, tasks, milestones, vault entries, rearranging tiles —
   is mirrored into all the others live. Transport: BroadcastChannel (instant,
   same-origin) with a localStorage mirror ('storage' events) as the fallback
   for contexts without BroadcastChannel, and as the hand-off that lets a
   just-opened window pick up the current shared state. Each window keeps its
   OWN current app (that is the point of more screens); everything shared
   underneath syncs. The Sync toggle in the top bar gates it: sync off means
   this window neither sends nor applies. */
var WIN_ID='w'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);
var DETACHED=false;
var SYNC_STATE_KEY='pf3d-studio-state-v1';
var syncBC=null, syncLive=false, syncApplying=false, lastSyncHash='';
var openAppsReg={};
function syncSnapshot(){ return { projectIdx:S.projectIdx, projects:S.projects, model:(S.model? modelMetaOf(S.model):null), tasks:S.tasks, miles:S.miles, delivs:S.delivs, releases:S.releases, vault:S.vault, events:S.events, seq:S.seq, syncOn:S.sync, printers:(S.profile&&S.profile.printers)||[], printerUnits:(S.profile&&S.profile.printerUnits)||[], printerOverrides:(S.profile&&S.profile.printerOverrides)||{}, printerTune:(S.profile&&S.profile.printerTune)||{}, customPrinters:(S.profile&&S.profile.customPrinters)||[], activeMachine:(typeof PRT!=='undefined'? PRT.machine : null), tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated }; }
function syncHash(snap){ try{ return JSON.stringify(snap); }catch(e){ return ''; } }
function postState(){ var snap=syncSnapshot(); lastSyncHash=syncHash(snap); try{ if(syncBC) syncBC.postMessage({kind:'state', from:WIN_ID, app:S.route, detached:DETACHED, snap:snap}); }catch(e){} try{ localStorage.setItem(SYNC_STATE_KEY, JSON.stringify({from:WIN_ID, ts:Date.now(), snap:snap})); }catch(e){} }
function postPresence(){ try{ if(syncBC) syncBC.postMessage({kind:'presence', from:WIN_ID, app:S.route, detached:DETACHED}); }catch(e){} }
function notePresence(m){ if(!m||!m.from||m.from===WIN_ID) return; openAppsReg[m.from]={app:m.app, detached:!!m.detached, t:Date.now()}; }
function pruneReg(){ var now=Date.now(); for(var k in openAppsReg){ if(now-openAppsReg[k].t>12000) delete openAppsReg[k]; } }
function queueSyncBroadcast(){ if(!syncLive || syncApplying || !S.sync) return; var h=syncHash(syncSnapshot()); if(!h || h===lastSyncHash) return; postState(); postPresence(); }
/* render() runs after virtually every state change in the app, so it is the one
   hook that keeps the broadcast complete without touching every mutator: after
   each render, if the shared snapshot actually changed, send it. */
var _renderForSync = render;
render = function(){ _renderForSync(); queueSyncBroadcast(); };
function applySyncSnapshot(snap){ if(!snap) return; var h=syncHash(snap); if(!h || h===lastSyncHash) return; syncApplying=true;
  try{
    if(typeof snap.projectIdx==='number' && snap.projectIdx!==S.projectIdx){ S.projectIdx=snap.projectIdx; syncProjSelect(); }
    if(snap.projects) S.projects=snap.projects;
    if('model' in snap){ var _sm=snap.model; var _cur=S.model? modelMetaOf(S.model):null;
      if(JSON.stringify(_sm)!==JSON.stringify(_cur)){ if(_sm){ if(!S.modelByProject) S.modelByProject={}; S.modelByProject[S.projects[S.projectIdx].id]=_sm; applyModelMeta(_sm); modelRestoreBlob(); } else { S.model=null; modelSyncDesignBody(); } } }
    if(snap.tasks) S.tasks=snap.tasks;
    if(snap.miles) S.miles=snap.miles;
    if(snap.delivs) S.delivs=snap.delivs;
    if(snap.releases) S.releases=snap.releases;
    if(snap.vault){ S.vault=snap.vault; suiteMigrate(); }
    if(Array.isArray(snap.printers)||Array.isArray(snap.printerUnits)||Array.isArray(snap.customPrinters)){ if(!S.profile) S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com'}; if(Array.isArray(snap.printers)) S.profile.printers=snap.printers; if(Array.isArray(snap.printerUnits)) S.profile.printerUnits=snap.printerUnits; /* v5.18: per-printer units */ if(snap.printerOverrides) S.profile.printerOverrides=snap.printerOverrides; if(snap.printerTune) S.profile.printerTune=snap.printerTune; if(Array.isArray(snap.customPrinters)) S.profile.customPrinters=snap.customPrinters; }
    if(snap.activeMachine && snap.activeMachine!=='corexy220' && typeof PRT!=='undefined' && snap.activeMachine!==PRT.machine && typeof prtMachine==='function'){ PRT.machine=snap.activeMachine; PRT.layer=prtLayerFor(prtMachine()); } /* pre-v5.15 default 'corexy220' is not restored — see prtMachine() */
    if(snap.events) S.events=snap.events;
    if(typeof snap.seq==='number' && snap.seq>S.seq) S.seq=snap.seq;
    if(typeof snap.syncOn==='boolean' && snap.syncOn!==S.sync){ S.sync=snap.syncOn; var tg=document.getElementById('syncToggle'); if(tg) tg.setAttribute('aria-checked', S.sync?'true':'false'); var lb=document.getElementById('syncLabel'); if(lb) lb.textContent=S.sync?'Sync on':'Sync off'; }
    if(snap.tileOrderUpdated && snap.tileOrderUpdated!==profileTileUpdated){ profileTileUpdated=snap.tileOrderUpdated; if(S.profile) S.profile.tileOrderUpdated=profileTileUpdated; }
    if(snap.tileOrder){ var ord=sanitiseTileOrder(snap.tileOrder); if(ord && ord.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=ord; try{ localStorage.setItem(PROFILE_KEY, JSON.stringify({email:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated})); localStorage.setItem('pf3d-dock-order', JSON.stringify(QUICK_IDS)); if(S.profile){ S.profile.tileOrder=QUICK_IDS.slice(); S.profile.tileOrderUpdated=profileTileUpdated; } }catch(e){} } }
    lastSyncHash=h;
    render();
    var panel=document.getElementById('appsPanel'), grid=document.getElementById('appsGrid');
    if(panel && !panel.hidden && grid) grid.innerHTML=appsTiles(appsQuery);
  }catch(e){}
  syncApplying=false; }
function onSyncMessage(m){ if(!m || m.from===WIN_ID) return;
  if(m.kind==='state'){ notePresence(m); if(S.sync) applySyncSnapshot(m.snap); }
  else if(m.kind==='hello'){ notePresence(m); postPresence(); if(S.sync) postState(); }
  else if(m.kind==='presence'){ notePresence(m); }
  else if(m.kind==='bye'){ delete openAppsReg[m.from]; } }
window.addEventListener('storage', function(e){ if(!e.key || !e.newValue || !S.sync) return;
  if(e.key===SYNC_STATE_KEY){ try{ var m=JSON.parse(e.newValue); if(m && m.from!==WIN_ID) applySyncSnapshot(m.snap); }catch(err){} }
  else if(e.key===PROFILE_KEY){ try{ var prof=JSON.parse(e.newValue); if(prof && prof.tileOrder){ var ord=sanitiseTileOrder(prof.tileOrder); if(ord && ord.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=ord; if(prof.tileOrderUpdated) profileTileUpdated=prof.tileOrderUpdated; lastSyncHash=''; renderDock(); var p2=document.getElementById('appsPanel'), g2=document.getElementById('appsGrid'); if(p2 && !p2.hidden && g2) g2.innerHTML=appsTiles(appsQuery); queueSyncBroadcast(); } } if(prof && Array.isArray(prof.layouts)){ var _ly=sanitiseLayouts(prof.layouts); if(JSON.stringify(_ly)!==JSON.stringify(S.layouts||[])){ S.layouts=_ly; if(typeof buildMenus==='function') buildMenus(); render(); } } if(prof && prof.onboarded===true) S.onboarded=true; if(prof && Array.isArray(prof.notifSeen)) S.notifSeen=prof.notifSeen.slice(0,120); }catch(err){} } });
function initSync(){ DETACHED=document.body.classList.contains('detached');
  try{ if('BroadcastChannel' in window){ syncBC=new BroadcastChannel('pf3d-studio-sync'); syncBC.onmessage=function(ev){ onSyncMessage(ev.data); }; } }catch(e){ syncBC=null; }
  /* Pick up the shared state a still-open window left in local storage (only if
     fresh — a live hand-off to a just-opened window, not a cross-session restore). */
  try{ var raw=localStorage.getItem(SYNC_STATE_KEY); if(raw){ var m=JSON.parse(raw); if(m && m.snap && m.from!==WIN_ID && (Date.now()-(m.ts||0))<60000) applySyncSnapshot(m.snap); } }catch(e){}
  lastSyncHash=syncHash(syncSnapshot());
  syncLive=true;
  try{ if(syncBC) syncBC.postMessage({kind:'hello', from:WIN_ID, app:S.route, detached:DETACHED}); }catch(e){}
  postPresence();
  setInterval(function(){ postPresence(); pruneReg(); }, 4000);
  window.addEventListener('beforeunload', function(){ try{ if(syncBC) syncBC.postMessage({kind:'bye', from:WIN_ID}); }catch(e){} }); }
function windowsBox(){ pruneReg(); var rows=['<tr><td><b>'+esc(appById(S.route).name)+'</b></td><td>'+(DETACHED?'Second screen (top bar only)':'Main window')+'</td><td><span class="ok">This window</span></td></tr>'];
  for(var k in openAppsReg){ var r=openAppsReg[k]; rows.push('<tr><td><b>'+esc(appById(r.app).name)+'</b></td><td>'+(r.detached?'Second screen (top bar only)':'Main window')+'</td><td><span class="ok">Open · synced</span></td></tr>'); }
  modal('<h2>Windows open now</h2><p class="small mut">Every open PF3D Studio window shares one workspace: same active project, same data, same tile order. Change anything in one window and the others update live. Each window keeps its own app on screen — that is what the extra screens are for.</p><table><thead><tr><th>App</th><th>Window</th><th>Status</th></tr></thead><tbody>'+rows.join('')+'</tbody></table><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="primary" onclick="closeModal()">Close</button></div>'); }
