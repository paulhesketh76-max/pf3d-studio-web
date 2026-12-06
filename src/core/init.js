/* ================= wiring & init ================= */
document.getElementById('syncToggle').addEventListener('click',function(){ S.sync=!S.sync; this.setAttribute('aria-checked', S.sync?'true':'false'); document.getElementById('syncLabel').textContent=S.sync?'Sync on':'Sync off'; logEvent('Sync.'+(S.sync?'Enabled':'Disabled'), S.sync?'Live Sync Automatic — records will sync':'Sync off — records held on this device'); render(); });
document.getElementById('projSelect').addEventListener('change',function(){ switchProject(Number(this.value)); });
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); _openApp('studio'); S.step.studio='dashboard'; render(); setTimeout(function(){ var q=document.getElementById('qsInput'); if(q) q.focus(); },30); }
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s'){ e.preventDefault(); checkpoint(); }
  if(e.key==='Escape'){ closeModal(); document.getElementById('appsPanel').hidden=true; }
});
buildMenus(); buildAccount(); syncProjSelect();
S.step.studio='empty'; S.step.design='model'; S.step.reverse='import';
logEvent('Session.Started','PF3D Studio web build — local processing, nothing uploaded');
logEvent('Project.Loaded', proj().name+' ('+proj().code+') · Rev '+proj().rev);
render();
if(typeof syncVerBadge==='function') syncVerBadge();
setTimeout(function(){ if(typeof studioMaybeOnboard==='function') studioMaybeOnboard(); }, 600);
initSync();
if(typeof modelRestore==='function') modelRestore();
