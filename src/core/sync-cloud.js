
"use strict";
/* ================= Cross-device sync (v4.0, batch backend-sync) =================
   The cloud channel beside v3.9's local one. Same-device windows keep using
   BroadcastChannel (instant); this channel carries the shared model and the
   suite state between DEVICES through Paul's own Firebase project
   (pf3d-studio, europe-west2, Blaze):
     Firestore  users/{uid}/models/{checksum}   model metadata only (no geometry)
                users/{uid}/projects/{id}        project record + modelChecksum slot
                users/{uid}/suite/state          tasks, miles, delivs, vault, releases, seq, events (feed, cap 60)
                users/{uid}/usage/state          metering: storedBytes, downloadedBytesMonth, opsMonth, month, allowanceBytes, tier
     Storage    models/{uid}/{checksum}.bin      raw Float32Array tris bytes, application/octet-stream
   Identity is the checksum everywhere (IndexedDB key = Storage object name =
   Firestore doc id). Local IndexedDB stays the offline cache; the cloud copy
   is the copy every device reconciles against. The existing S.sync toggle
   gates BOTH channels; signed out, no cloud read or write is attempted.
   Debounce (quota): cloud model writes coalesce over 2 s, suite writes over
   5 s — never one write per render. Per upload the budget is 1 Storage put
   (only for a new checksum) + 1 metadata write + 1 project-slot write + at
   most 1 usage write.
   Conflicts: last-write-wins by rev/updatedAt, VISIBLE, never silent. A
   losing local change stays in the outbox marked superseded, with re-apply
   and discard actions. Simultaneous edits do NOT merge — that is a
   deliberate, recorded deviation from the briefs' parallel-revision rule
   (audit R2.3 remains the successor track). Design internal state does not
   sync in this batch (audit R2.2). No admin-console data of any kind is
   written to Firestore or Storage by this code.
   M5a contract, first page (schemaVersion 1): the models/{checksum}
   document is {schemaVersion, name, fmt, size, checksum, blobKey, kind,
   note, loadedAt, nTris, mn, mx, dims, vol, area, closed, openEdges,
   badEdges, nonManifold, verts, units, frame, params, fittedParams, fits,
   hasPf3dDoc, editRev, rev, projectId, updatedBy, originId, updatedAtMs,
   updatedAt(server)}; the Storage object is the tris bytes for that
   checksum and nothing else; the cross-device GeometryUpdated payload is
   exactly that document. Security rules (owner-only) are shown in the sync
   panel for pasting into the Firebase console. */
var CS={ started:false, unsubs:[], storage:null, deviceLabel:'', outbox:[], knownRev:{},
  usage:null, usageLoaded:false, lastSyncMs:0, lastNote:'', downloading:'', applying:false,
  modelTimer:null, suiteTimer:null, suiteSeenMs:0, pushBusy:false };
var CS_OUTBOX_KEY='pf3d-cloud-outbox-v1', CS_REV_KEY='pf3d-cloud-revs-v1', CS_DEV_KEY='pf3d-device-label';
var CS_MODEL_DEBOUNCE=2000, CS_SUITE_DEBOUNCE=5000;
var CS_TIERS={ hobbyist:{label:'Hobbyist', bytes:5*1024*1024*1024}, smallbusiness:{label:'Small business', bytes:50*1024*1024*1024} };
function csDeviceLabel(){ if(CS.deviceLabel) return CS.deviceLabel; var l=''; try{ l=localStorage.getItem(CS_DEV_KEY)||''; }catch(e){}
  if(!l) l=(typeof pf3dIsMobile==='function'&&pf3dIsMobile())?'Paul\u2019s phone':'This computer'; CS.deviceLabel=l; return l; }
function csSetDeviceLabel(v){ CS.deviceLabel=(v&&String(v).trim())||csDeviceLabel(); try{ localStorage.setItem(CS_DEV_KEY, CS.deviceLabel); }catch(e){} }
function csUid(){ return (typeof FB!=='undefined'&&FB.user&&FB.user.uid)?FB.user.uid:null; }
function csCanSync(){ return !!(S.sync && csUid() && typeof FB!=='undefined' && FB.db); }
function csStorage(){ if(CS.storage) return CS.storage; try{ if(typeof firebase!=='undefined'&&firebase.storage){ if(!firebase.apps||!firebase.apps.length) firebase.initializeApp(FB_CFG); CS.storage=firebase.storage(); } }catch(e){} return CS.storage; }
function csUserRef(){ return FB.db.collection('users').doc(csUid()); }
function csUsageRef(){ return csUserRef().collection('usage').doc('state'); }
function csFmtBytes(n){ n=n||0; if(n>=1073741824) return (n/1073741824).toFixed(2)+' GB'; if(n>=1048576) return (n/1048576).toFixed(1)+' MB'; if(n>=1024) return (n/1024).toFixed(1)+' KB'; return n+' B'; }
function csTimeStr(ms){ try{ return new Date(ms).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
function csMonth(){ var d=new Date(); return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2); }
function projById(id){ for(var i=0;i<S.projects.length;i++) if(S.projects[i].id===id) return S.projects[i]; return null; }
function csCurrentKey(){ if(!S.model) return null; return S.model.cloudKey||S.model.checksum||null; }
function csSaveOutbox(){ try{ localStorage.setItem(CS_OUTBOX_KEY, JSON.stringify(CS.outbox)); }catch(e){} csRenderStatus(); }
function csLoadOutbox(){ try{ CS.outbox=JSON.parse(localStorage.getItem(CS_OUTBOX_KEY)||'[]')||[]; }catch(e){ CS.outbox=[]; }
  try{ CS.knownRev=JSON.parse(localStorage.getItem(CS_REV_KEY)||'{}')||{}; }catch(e){ CS.knownRev={}; } }
function csSaveRevs(){ try{ localStorage.setItem(CS_REV_KEY, JSON.stringify(CS.knownRev)); }catch(e){} }
function csPendingCount(){ return CS.outbox.filter(function(e){ return !e.superseded; }).length; }
function csStatusInfo(){
  if(!csUid()) return {t:'Sign in to sync across devices', c:''};
  if(!S.sync) return {t:'Sync off — changes stay on this device', c:'warn'};
  if(CS.downloading) return {t:'Downloading model…', c:'busy'};
  if(CS.pushBusy) return {t:'Syncing…', c:'busy'};
  if(CS.outbox.some(function(e){ return e.superseded; })) return {t:'A change was superseded — tap to review', c:'warn'};
  if(!navigator.onLine) return {t:'Offline — '+csPendingCount()+' changes queued', c:'warn'};
  if(csPendingCount()) return {t:'Not synced yet — will retry', c:'busy'};
  if(CS.lastNote) return {t:CS.lastNote, c:'ok'};
  return {t:'Synced', c:'ok'}; }
function csRenderStatus(){ var b=document.getElementById('csStatusText'), d=document.getElementById('csDot'); if(!b) return;
  var i=csStatusInfo(); b.textContent=i.t; if(d) d.className='csdot'+(i.c?' '+i.c:'');
  var btn=document.getElementById('csStatus'); if(btn) btn.title='Cross-device sync: '+i.t+' — tap for the sync panel'; }
/* ---------- outbox (local queue in this browser; retries in order) ---------- */
function csEnqueue(entry){ entry.id='op'+Date.now().toString(36)+Math.random().toString(36).slice(2,7); entry.ts=Date.now(); entry.superseded=false;
  if(entry.kind==='model') CS.outbox=CS.outbox.filter(function(e){ return !(e.kind==='model'&&e.projectId===entry.projectId&&!e.superseded); });
  CS.outbox.push(entry); csSaveOutbox(); return entry; }
function csRemoveEntry(id){ CS.outbox=CS.outbox.filter(function(e){ return e.id!==id; }); csSaveOutbox(); }
function csEnqueueSuite(){ var ex=null; CS.outbox.forEach(function(e){ if(e.kind==='suite'&&!e.superseded) ex=e; });
  if(ex) ex.ts=Date.now(); else CS.outbox.push({id:'opsuite', kind:'suite', ts:Date.now(), superseded:false}); csSaveOutbox(); }
function csQueueSuite(){ if(CS.applying) return; csEnqueueSuite();
  if(CS.suiteTimer) clearTimeout(CS.suiteTimer);
  CS.suiteTimer=setTimeout(function(){ CS.suiteTimer=null; csFlushOutbox(); }, CS_SUITE_DEBOUNCE); }
function csScheduleModelPush(){ if(CS.modelTimer) clearTimeout(CS.modelTimer);
  CS.modelTimer=setTimeout(function(){ CS.modelTimer=null; csFlushOutbox(); }, CS_MODEL_DEBOUNCE); }
function csOnModelChanged(){ if(!S.model) return; var meta=modelMetaOf(S.model); if(!meta) return;
  csEnqueue({kind:'model', projectId:proj().id, blobKey:S.model.blobKey||S.model.checksum, meta:meta});
  csScheduleModelPush(); csRenderStatus(); }
/* ---------- usage metering (B12) ---------- */
function csAllowanceBytes(){ var u=CS.usage; if(u&&u.allowanceBytes) return u.allowanceBytes; var t=(u&&u.tier)||'hobbyist'; return (CS_TIERS[t]||CS_TIERS.hobbyist).bytes; }
function csLoadUsage(){ if(!csUid()||typeof FB==='undefined'||!FB.db) return Promise.resolve(null);
  if(CS.usageLoaded) return Promise.resolve(CS.usage);
  return csUsageRef().get().then(function(snap){ CS.usageLoaded=true;
    if(snap.exists){ CS.usage=snap.data(); if(CS.usage.month!==csMonth()){ CS.usage.downloadedBytesMonth=0; CS.usage.opsMonth=0; CS.usage.month=csMonth(); } }
    else CS.usage={storedBytes:0, downloadedBytesMonth:0, opsMonth:0, month:csMonth(), allowanceBytes:CS_TIERS.hobbyist.bytes, tier:'hobbyist'};
    return CS.usage;
  }).catch(function(){ CS.usageLoaded=true; if(!CS.usage) CS.usage={storedBytes:0, downloadedBytesMonth:0, opsMonth:0, month:csMonth(), allowanceBytes:CS_TIERS.hobbyist.bytes, tier:'hobbyist'}; return CS.usage; }); }
var csUsageTimer=null;
function csUsageAdd(dStored, dDown, dOps){ csLoadUsage().then(function(u){ if(!u) return;
  u.storedBytes=Math.max(0,(u.storedBytes||0)+dStored); u.downloadedBytesMonth=(u.downloadedBytesMonth||0)+dDown; u.opsMonth=(u.opsMonth||0)+dOps; u.month=csMonth(); u.allowanceBytes=csAllowanceBytes(); if(!u.tier) u.tier='hobbyist';
  if(csUsageTimer) clearTimeout(csUsageTimer);
  csUsageTimer=setTimeout(function(){ csUsageTimer=null; if(!csUid()||typeof FB==='undefined'||!FB.db) return;
    var w={}; for(var k in CS.usage) w[k]=CS.usage[k]; w.updatedAtMs=Date.now();
    csUsageRef().set(w,{merge:true}).catch(function(){}); }, 1200); }); }
function csRecomputeStored(){ var st=csStorage(); if(!st||!csUid()) return Promise.resolve(0);
  return st.ref().child('models/'+csUid()).listAll().then(function(res){ var items=res.items||[], total=0, chain=Promise.resolve();
    items.forEach(function(it){ chain=chain.then(function(){ return it.getMetadata().then(function(md){ total+=(md.size||0); }).catch(function(){}); }); });
    return chain.then(function(){ return csLoadUsage().then(function(u){ if(u){ u.storedBytes=total; csUsageAdd(0,0,0); } return total; }); });
  }).catch(function(){ return 0; }); }
function csCheckAllowance(addBytes){ return csLoadUsage().then(function(u){ var stored=(u&&u.storedBytes)||0, allow=csAllowanceBytes();
  if(stored+addBytes<=allow) return true;
  var tier=(u&&u.tier)||'hobbyist';
  toast('Cloud storage allowance reached: this model would take you to '+csFmtBytes(stored+addBytes)+' of your '+csFmtBytes(allow)+' '+((CS_TIERS[tier]||CS_TIERS.hobbyist).label)+' allowance — delete a model, upgrade your tier, or use cloud credits. The model stays on this device and was not uploaded.');
  if(typeof logEvent==='function') logEvent('TaskStatusChanged','Cloud upload refused — over the '+csFmtBytes(allow)+' storage allowance');
  return false; }); }
/* ---------- write path ---------- */
function csModelBuffer(entry){ if(S.model && (S.model.blobKey===entry.blobKey) && S.model.tris)
    return Promise.resolve(S.model.tris.buffer.slice(S.model.tris.byteOffset, S.model.tris.byteOffset+S.model.tris.byteLength));
  return modelLoadBlob(entry.blobKey); }
function csMetaDoc(meta, key, rev, projectId){
  var d={ schemaVersion:1, name:meta.name, fmt:meta.fmt, size:meta.size, checksum:key, blobKey:key, kind:meta.kind||'', note:meta.note||'',
    loadedAt:meta.loadedAt||new Date().toISOString(), nTris:meta.nTris, mn:meta.mn, mx:meta.mx, dims:meta.dims, vol:meta.vol, area:meta.area,
    closed:meta.closed, openEdges:meta.openEdges, badEdges:meta.badEdges, nonManifold:meta.nonManifold, verts:meta.verts,
    units:meta.units, frame:meta.frame, params:meta.params||null, fittedParams:meta.fittedParams||null, fits:meta.fits||null,
    hasPf3dDoc:!!meta.hasPf3dDoc, editRev:meta.editRev||0, rev:rev, projectId:projectId,
    updatedBy:csDeviceLabel(), originId:WIN_ID, updatedAtMs:Date.now() };
  var clean; try{ clean=JSON.parse(JSON.stringify(d)); }catch(e){ clean=d; }
  try{ clean.updatedAt=firebase.firestore.FieldValue.serverTimestamp(); }catch(e){}
  return clean; }
function csPushModel(entry){ var meta=entry.meta; if(!meta) return Promise.resolve('ok');
  var st=csStorage(); if(!st) return Promise.reject(new Error('Cloud Storage unavailable'));
  var state={};
  return csModelBuffer(entry).then(function(buf){ if(!buf) return null; state.buf=buf; return modelSha256(buf);
  }).then(function(hash){ if(!state.buf) return 'skip';
    var key=meta.editRev? (hash||meta.checksum) : (meta.checksum||hash); if(!key) return 'skip';
    state.key=key; state.bytes=state.buf.byteLength;
    state.ref=st.ref().child('models/'+csUid()+'/'+key+'.bin');
    return state.ref.getMetadata().then(function(){ state.exists=true; }, function(err){ if(err&&err.code==='storage/object-not-found') state.exists=false; else throw err; });
  }).then(function(res){ if(res==='skip') return 'skip';
    if(state.exists) return false;
    return csCheckAllowance(state.bytes).then(function(ok){ if(!ok){ var e=new Error('Over the storage allowance'); e.code='storage/allowance'; throw e; }
      return state.ref.put(new Blob([state.buf],{type:'application/octet-stream'})).then(function(){ return true; }); });
  }).then(function(uploaded){ if(uploaded==='skip') return 'skip'; state.uploaded=!!uploaded;
    state.docRef=csUserRef().collection('models').doc(state.key); return state.docRef.get();
  }).then(function(snap){ if(snap==='skip') return 'skip';
    var remote=(snap&&snap.exists)? snap.data() : null;
    if(remote && remote.originId && remote.originId!==WIN_ID && (remote.rev||0)>(CS.knownRev[state.key]||0)){
      entry.superseded=true; entry.supersededNote='Superseded by '+(remote.updatedBy||'another device')+' at '+csTimeStr(remote.updatedAtMs||Date.now());
      CS.lastNote=entry.supersededNote; csSaveOutbox(); csApplyRemoteModel(remote, false); return 'superseded'; }
    state.rev=(((remote&&remote.rev)||CS.knownRev[state.key]||0))+1;
    return state.docRef.set(csMetaDoc(meta, state.key, state.rev, entry.projectId)).then(function(){ return 'written'; });
  }).then(function(res){ if(res==='skip'||res==='superseded') return res;
    CS.knownRev[state.key]=state.rev; csSaveRevs();
    if(S.model && (S.model.blobKey===entry.blobKey)) S.model.cloudKey=state.key;
    return csUserRef().collection('projects').doc(entry.projectId).set({ name:(projById(entry.projectId)||{}).name||entry.projectId, modelChecksum:state.key, schemaVersion:1, updatedAtMs:Date.now(), updatedBy:csDeviceLabel(), originId:WIN_ID },{merge:true}).then(function(){
      csUsageAdd(state.uploaded?state.bytes:0, 0, state.uploaded?3:2); CS.lastNote=''; return 'ok'; });
  }); }
function csPushSuite(){ if(CS.applying) return Promise.resolve('ok');
  var doc={ schemaVersion:1, tasks:S.tasks, miles:S.miles, delivs:S.delivs, vault:S.vault, releases:S.releases, seq:S.seq,
    events:(S.events||[]).slice(0,60), activeMachine:(typeof PRT!=='undefined'? PRT.machine : null), printers:(S.profile&&S.profile.printers)||[], printerUnits:(S.profile&&S.profile.printerUnits)||[], printerOverrides:(S.profile&&S.profile.printerOverrides)||{}, printerTune:(S.profile&&S.profile.printerTune)||{}, customPrinters:(S.profile&&S.profile.customPrinters)||[], updatedBy:csDeviceLabel(), originId:WIN_ID, updatedAtMs:Date.now() };
  try{ doc.updatedAt=firebase.firestore.FieldValue.serverTimestamp(); }catch(e){}
  return csUserRef().collection('suite').doc('state').set(doc).then(function(){ csUsageAdd(0,0,1); return 'ok'; }); }
function csPushSlot(entry){ return csUserRef().collection('projects').doc(entry.projectId).set({ modelChecksum:entry.checksum||null, updatedAtMs:Date.now(), updatedBy:csDeviceLabel(), originId:WIN_ID },{merge:true}).then(function(){ csUsageAdd(0,0,1); return 'ok'; }); }
function csPushDelete(entry){ var st=csStorage(), key=entry.key, chain=Promise.resolve();
  if(st&&key) chain=chain.then(function(){ return st.ref().child('models/'+csUid()+'/'+key+'.bin').delete().catch(function(){}); });
  chain=chain.then(function(){ if(key) return csUserRef().collection('models').doc(key).delete().catch(function(){}); });
  chain=chain.then(function(){ return csUserRef().collection('projects').doc(entry.projectId).set({ modelChecksum:null, updatedAtMs:Date.now(), updatedBy:csDeviceLabel(), originId:WIN_ID },{merge:true}); });
  chain=chain.then(function(){ if(key){ delete CS.knownRev[key]; csSaveRevs(); } return csRecomputeStored().then(function(){ return 'ok'; }); });
  return chain; }
function csFlushOutbox(){ if(!csCanSync()||CS.pushBusy){ csRenderStatus(); return; }
  var entry=null; for(var i=0;i<CS.outbox.length;i++){ if(!CS.outbox[i].superseded){ entry=CS.outbox[i]; break; } }
  if(!entry){ csRenderStatus(); return; }
  CS.pushBusy=true; csRenderStatus();
  var done=function(res){ CS.pushBusy=false; if(res!=='superseded'){ csRemoveEntry(entry.id); CS.lastSyncMs=Date.now(); } csFlushOutbox(); };
  var fail=function(err){ CS.pushBusy=false; entry.lastError=(err&&err.code)||'error'; csSaveOutbox(); csRenderStatus(); };
  if(entry.kind==='model') csPushModel(entry).then(done, fail);
  else if(entry.kind==='suite') csPushSuite(entry).then(done, fail);
  else if(entry.kind==='slot') csPushSlot(entry).then(done, fail);
  else if(entry.kind==='delete') csPushDelete(entry).then(done, fail);
  else { CS.pushBusy=false; csRemoveEntry(entry.id); csFlushOutbox(); } }
/* ---------- read path: apply a remote model ---------- */
function csMetaFromDoc(d){ return { name:d.name, fmt:d.fmt, size:d.size, checksum:d.checksum, blobKey:d.checksum, kind:d.kind, note:d.note,
  loadedAt:d.loadedAt, nTris:d.nTris, mn:d.mn, mx:d.mx, dims:d.dims, vol:d.vol, area:d.area, closed:d.closed, openEdges:d.openEdges,
  badEdges:d.badEdges, nonManifold:d.nonManifold, verts:d.verts, units:d.units, frame:d.frame, params:d.params||null,
  fittedParams:d.fittedParams||null, fits:d.fits||null, hasPf3dDoc:!!d.hasPf3dDoc, editRev:d.editRev||0 }; }
function csApplyRemoteModel(data, force){ if(!data||!data.checksum) return; var key=data.checksum;
  if(S.model && S.model.checksum===key && S.model.tris){ CS.knownRev[key]=Math.max(CS.knownRev[key]||0, data.rev||0); csSaveRevs(); return; }
  if(!force && (data.rev||0)<=(CS.knownRev[key]||0)) return;
  CS.knownRev[key]=data.rev||0; csSaveRevs();
  var meta=csMetaFromDoc(data);
  if(!S.modelByProject) S.modelByProject={};
  if(data.projectId) S.modelByProject[data.projectId]=meta;
  var forActive=!S.model || data.projectId===proj().id || S.model.checksum===key;
  if(!forActive){ try{ _saveLocalOrig(); }catch(e){} csRenderStatus(); return; }
  CS.lastNote='Updated on '+(data.updatedBy||'another device')+' at '+csTimeStr(data.updatedAtMs||Date.now())+' — this device now shows that version';
  CS.applying=true; applyModelMeta(meta); CS.applying=false;
  if(S.model) S.model.cloudKey=key;
  try{ _saveLocalOrig(); }catch(e){}
  modelLoadBlob(key).then(function(buf){
    if(buf){ if(S.model&&S.model.checksum===key){ S.model.tris=new Float32Array(buf); S.model.needsReupload=false; modelSyncDesignBody(); } render(); csRenderStatus(); return; }
    var st=csStorage(); if(!st){ render(); return; }
    CS.downloading=data.name||'model'; csRenderStatus();
    st.ref().child('models/'+csUid()+'/'+key+'.bin').getDownloadURL().then(function(url){ return fetch(url); }).then(function(r){ return r.arrayBuffer(); }).then(function(ab){
      CS.downloading=''; modelSaveBlob(key, new Float32Array(ab));
      if(S.model&&S.model.checksum===key){ S.model.tris=new Float32Array(ab); S.model.needsReupload=false; modelSyncDesignBody(); }
      csUsageAdd(0, ab.byteLength, 1);
      if(typeof logEvent==='function') logEvent('GeometryUpdated','Model downloaded from your cloud account: '+(data.name||key));
      render(); csRenderStatus();
    }).catch(function(err){ CS.downloading=''; csRenderStatus();
      toast('Model was loaded from '+(data.name||'a file on another device')+' — its geometry could not be fetched, so re-upload the file to continue working on it.');
      render(); });
  }); }
function csHandleRemoteModel(d){ var key=d.checksum; if(!key) return;
  if((d.rev||0)<=(CS.knownRev[key]||0)) return;
  var pending=CS.outbox.filter(function(e){ return e.kind==='model'&&!e.superseded&&e.projectId===d.projectId; });
  if(pending.length && d.projectId===proj().id && S.model && S.model.checksum!==key){
    pending.forEach(function(e){ e.superseded=true; e.supersededNote='Superseded by '+(d.updatedBy||'another device')+' at '+csTimeStr(d.updatedAtMs||Date.now()); });
    csSaveOutbox();
    toast('This model was updated on '+(d.updatedBy||'another device')+'. Your unsynced change here was not discarded — it is in the sync panel, where you can re-apply or discard it.'); }
  csApplyRemoteModel(d, false); }
function csFetchModel(key){ if(!csUid()||typeof FB==='undefined'||!FB.db) return;
  csUserRef().collection('models').doc(key).get().then(function(snap){ if(snap.exists) csApplyRemoteModel(snap.data(), true); }).catch(function(){}); }
function csRehydrate(){ if(!csCanSync()) return; var pid=proj().id;
  csUserRef().collection('projects').doc(pid).get().then(function(snap){ if(!snap.exists) return;
    var key=(snap.data()||{}).modelChecksum; if(!key) return;
    if(S.model && (S.model.cloudKey===key||S.model.checksum===key) && S.model.tris) return;
    csFetchModel(key); }).catch(function(){}); }
/* ---------- listeners (one per collection, echo-suppressed) ---------- */
function csStart(){ if(CS.started){ csFlushOutbox(); return; }
  if(!csUid()||typeof FB==='undefined'||!FB.db){ csRenderStatus(); return; }
  CS.started=true; var base=csUserRef();
  var un1=base.collection('models').onSnapshot(function(snap){ if(!S.sync) return;
    snap.docChanges().forEach(function(ch){ var d=ch.doc.data(); if(!d) return;
      if(d.originId===WIN_ID){ if(d.checksum) CS.knownRev[d.checksum]=Math.max(CS.knownRev[d.checksum]||0, d.rev||0); return; }
      if(ch.type==='removed'){ if(S.model&&S.model.checksum===ch.doc.id){ CS.lastNote='Model deleted on '+(d.updatedBy||'another device')+' — this device now shows the empty state'; _modelClearOrig(); csRenderStatus(); } return; }
      csHandleRemoteModel(d); });
  }, function(err){});
  var un2=base.collection('projects').onSnapshot(function(snap){ if(!S.sync) return;
    snap.docChanges().forEach(function(ch){ if(ch.type==='removed') return; var d=ch.doc.data(); if(!d||d.originId===WIN_ID) return;
      if(ch.doc.id===proj().id){ var key=d.modelChecksum||null;
        if(key!==csCurrentKey()){ if(key) csFetchModel(key);
          else { CS.lastNote='Model cleared on '+(d.updatedBy||'another device')+' — this device now shows the empty state'; _modelClearOrig(); csRenderStatus(); } } } });
  }, function(err){});
  var un3=base.collection('suite').doc('state').onSnapshot(function(snap){ if(!S.sync||!snap.exists) return;
    var d=snap.data(); if(!d||d.originId===WIN_ID) return;
    if((d.updatedAtMs||0)<=CS.suiteSeenMs) return; CS.suiteSeenMs=d.updatedAtMs||0;
    CS.applying=true;
    if(d.tasks) S.tasks=d.tasks; if(d.miles) S.miles=d.miles; if(d.delivs) S.delivs=d.delivs;
    if(d.vault){ S.vault=d.vault; if(typeof suiteMigrate==='function') suiteMigrate(); }
    if(d.releases) S.releases=d.releases;
    if(Array.isArray(d.printers)||Array.isArray(d.printerUnits)||Array.isArray(d.customPrinters)){ if(!S.profile) S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com'}; if(Array.isArray(d.printers)) S.profile.printers=d.printers; if(Array.isArray(d.printerUnits)) S.profile.printerUnits=d.printerUnits; /* v5.18: per-printer units */ if(d.printerOverrides) S.profile.printerOverrides=d.printerOverrides; if(d.printerTune) S.profile.printerTune=d.printerTune; if(Array.isArray(d.customPrinters)) S.profile.customPrinters=d.customPrinters; }
    if(d.activeMachine && d.activeMachine!=='corexy220' && typeof PRT!=='undefined') PRT.machine=d.activeMachine; /* pre-v5.15 default 'corexy220' is not restored — see prtMachine() */
    if(typeof d.seq==='number'&&d.seq>S.seq) S.seq=d.seq;
    if(d.events) S.events=d.events;
    try{ _saveLocalOrig(); }catch(e){}
    CS.applying=false; render();
  }, function(err){});
  CS.unsubs=[un1,un2,un3];
  csLoadUsage().then(function(){ csRenderStatus(); });
  csRehydrate(); csFlushOutbox(); csRenderStatus(); }
function csStop(){ CS.unsubs.forEach(function(u){ try{ u(); }catch(e){} }); CS.unsubs=[]; CS.started=false; CS.downloading=''; csRenderStatus(); }
/* ---------- panel, re-apply / discard, delete, sync now ---------- */
var CS_FS_RULES='rules_version = \u20192\u2019;\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /profiles/{uid} {\n      allow read, write: if request.auth != null && request.auth.uid == uid;\n    }\n    match /users/{uid}/{document=**} {\n      allow read, write: if request.auth != null && request.auth.uid == uid;\n    }\n  }\n}';
var CS_ST_RULES='rules_version = \u20192\u2019;\nservice firebase.storage {\n  match /b/{bucket}/o {\n    match /models/{uid}/{file} {\n      allow read: if request.auth != null && request.auth.uid == uid;\n      allow write: if request.auth != null && request.auth.uid == uid\n        && request.resource.size < 200 * 1024 * 1024;\n    }\n  }\n}';
function csOpenPanel(){ var u=CS.usage||{}, allow=csAllowanceBytes(), stored=u.storedBytes||0;
  var sup=CS.outbox.filter(function(e){ return e.superseded; });
  var h='<dl class="kv">'
    +'<dt>Status</dt><dd>'+esc(csStatusInfo().t)+'</dd>'
    +'<dt>Last synced</dt><dd>'+(CS.lastSyncMs?csTimeStr(CS.lastSyncMs):'Not yet this session')+'</dd>'
    +'<dt>This device</dt><dd><span class="row"><input id="csDevLabel" value="'+esc(csDeviceLabel())+'" style="flex:1;min-width:0" aria-label="Device label"><button class="small" onclick="csSaveDevLabel()">Save</button></span></dd>'
    +'<dt>Queued changes</dt><dd>'+csPendingCount()+' waiting'+(navigator.onLine?'':' (offline — they send on reconnect)')+'</dd>'
    +'<dt>Cloud storage</dt><dd>'+csFmtBytes(stored)+' of '+csFmtBytes(allow)+' used · '+((CS_TIERS[u.tier||'hobbyist']||CS_TIERS.hobbyist).label)+' tier</dd>'
    +'<dt>Downloaded this month</dt><dd>'+csFmtBytes(u.downloadedBytesMonth||0)+'</dd></dl>';
  if(CS.lastNote) h+='<div class="note" style="margin-top:10px">'+esc(CS.lastNote)+'</div>';
  if(sup.length) h+='<h3 style="margin:14px 0 6px">Superseded changes</h3><p class="small mut">A newer version from another device won. These changes were not discarded — re-apply one to make it the newest version, or discard it. Simultaneous edits do not merge in this build.</p>'
    +sup.map(function(e){ return '<div class="card" style="margin-bottom:8px"><b>'+esc((e.meta&&e.meta.name)||'Model change')+'</b><div class="small mut">'+esc(e.supersededNote||'Superseded')+'</div><div class="row" style="margin-top:6px"><button class="small primary" onclick="csReapply(\''+e.id+'\')">Re-apply</button><button class="small" onclick="csDiscard(\''+e.id+'\')">Discard</button></div></div>'; }).join('');
  h+='<div class="row" style="margin-top:12px"><button class="primary" onclick="csSyncNow()">Sync now</button>'
    +(S.model?'<button onclick="csDeleteModel()">Delete model from all devices</button>':'')
    +'<button onclick="closeModal()">Close</button></div>';
  h+='<p class="small mut" style="margin-top:10px">What syncs: the shared model, each project\u2019s model slot, tasks, milestones, deliverables, the Vault register and releases, and the event feed. What does not: PF3DDesign\u2019s internal feature-tree state (it stays on the device that made it) and anything from the owner console (never synced). Upload cap 200 MB per model; models over 600k triangles are decimated for the viewport, exactly as on upload. Over your storage allowance an upload is refused with the reason — delete a model, upgrade your tier, or use cloud credits; nothing is billed silently. The education tier allowance is still to be set.</p>';
  h+='<details style="margin-top:10px"><summary class="small" style="cursor:pointer">Backend setup — security rules &amp; data contract (schema v1)</summary>'
    +'<p class="small mut" style="margin:8px 0 4px">Paste these into the Firebase console (project pf3d-studio) if they are not already live. They make every sync path owner-only: no other signed-in account, and no signed-out visitor, can read or write your models.</p>'
    +'<p class="small" style="margin:6px 0 2px"><b>Firestore rules</b></p><pre class="csrules">'+esc(CS_FS_RULES)+'</pre>'
    +'<p class="small" style="margin:8px 0 2px"><b>Storage rules</b></p><pre class="csrules">'+esc(CS_ST_RULES)+'</pre>'
    +'<p class="small mut" style="margin-top:6px">Data contract v1: Firestore users/{your id}/models/{checksum} holds metadata only (name, format, size, checksum, triangle count, bounding box, volume, area, mesh checks, units, frame, params, rev, projectId, updatedBy, updatedAt); Cloud Storage models/{your id}/{checksum}.bin holds the geometry bytes and nothing else. Geometry never goes in Firestore.</p></details>';
  modal('<h2>Cross-device sync</h2>'+h);
  csLoadUsage(); }
function csSaveDevLabel(){ var el=document.getElementById('csDevLabel'); if(el) csSetDeviceLabel(el.value);
  toast('This device is now labelled \u201C'+csDeviceLabel()+'\u201D for sync.'); csOpenPanel(); }
function csSyncNow(){ if(!csUid()){ toast('Sign in with Google to sync across devices.'); return; }
  if(!S.sync){ toast('Sync is off — turn it on in the top bar and nothing is held back.'); return; }
  csStart(); csFlushOutbox(); csRehydrate(); csRecomputeStored();
  toast('Syncing now — queued changes are being sent and this device is re-checking the cloud copy.'); }
function csReapply(id){ var e=null; CS.outbox.forEach(function(x){ if(x.id===id) e=x; }); if(!e||!e.meta) return;
  modelLoadBlob(e.blobKey).then(function(buf){
    if(!buf){ toast('That change\u2019s geometry is no longer stored on this device — re-upload the file to re-apply it.'); return; }
    applyModelMeta(e.meta);
    if(S.model){ S.model.tris=new Float32Array(buf); S.model.needsReupload=false; S.model.blobKey=e.blobKey; S.model.cloudKey=null; modelSyncDesignBody(); }
    if(!S.modelByProject) S.modelByProject={}; S.modelByProject[e.projectId]=e.meta;
    e.superseded=false; e.supersededNote=''; csSaveOutbox(); csScheduleModelPush(); render(); csOpenPanel();
    toast('Change re-applied — it will sync as the newest version.'); }); }
function csDiscard(id){ csRemoveEntry(id); csOpenPanel(); }
function csDeleteModel(){ if(!S.model) return; var key=csCurrentKey()||S.model.checksum, pid=proj().id;
  csEnqueue({kind:'delete', projectId:pid, key:key});
  _modelClearOrig(); csFlushOutbox(); closeModal();
  toast('Model deleted — it will be removed from your other devices too, and its cloud storage freed.'); }
/* ---------- hooks into the existing app (wrap, never rewrite) ---------- */
var _setSharedModelOrig=setSharedModel;
setSharedModel=function(rec, file){ _setSharedModelOrig(rec, file); csOnModelChanged(); };
var _modelSetTrisOrig=modelSetTris;
modelSetTris=function(t, w){ _modelSetTrisOrig(t, w); if(S.model) S.model.cloudKey=null; csOnModelChanged(); };
var _modelClearOrig=modelClear;
modelClear=function(){ var pid=proj().id; _modelClearOrig(); csEnqueue({kind:'slot', projectId:pid, checksum:null}); csScheduleModelPush(); };
var _switchProjectOrig=switchProject;
switchProject=function(i){ _switchProjectOrig(i); if(csCanSync()) csRehydrate(); };
var _saveLocalOrig=saveLocal;
saveLocal=function(){ _saveLocalOrig(); csQueueSuite(); };
if(typeof fbApplyUser==='function'){ var _fbApplyUserOrig=fbApplyUser;
  fbApplyUser=function(user){ _fbApplyUserOrig(user); if(user){ if(S.sync) csStart(); } else csStop(); }; }
if(typeof mobileToggleSync==='function'){ var _mobileToggleSyncOrig=mobileToggleSync;
  mobileToggleSync=function(){ _mobileToggleSyncOrig(); if(S.sync){ csStart(); csFlushOutbox(); } else csStop(); }; }
var _syncToggleEl=document.getElementById('syncToggle');
if(_syncToggleEl) _syncToggleEl.addEventListener('click', function(){ if(S.sync){ csStart(); csFlushOutbox(); } else csStop(); });
window.addEventListener('online', function(){ csRenderStatus(); csFlushOutbox(); });
window.addEventListener('offline', function(){ csRenderStatus(); });
setInterval(function(){ csRenderStatus(); }, 8000);
csLoadOutbox(); csDeviceLabel(); csRenderStatus();
setTimeout(function(){ if(typeof FB!=='undefined'&&FB.user&&S.sync) csStart(); }, 1200);
