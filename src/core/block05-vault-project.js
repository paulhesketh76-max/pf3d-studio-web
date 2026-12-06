/* ================= PFVault (v3.7 core) =================
   A register that is real in the local model: stable asset ids, per-asset
   revision history, check-out locks, approve → release with pinned
   snapshots, deterministic checksums (SHA-256 via crypto.subtle where
   available, FNV-1a fallback — labelled, never random), search/filter/tags,
   and persistence in the shared suite store (pf3d-suite-v1). It is still a
   local model: no server storage, no multi-user locking enforcement. */
var vaultSel=0, VLT={q:'', st:'', openRev:''};
function vaultSelAsset(){ return S.vault[vaultSel] || S.vault[0]; }
function vaultRowsHTML(){ var q=VLT.q.toLowerCase();
  var html=S.vault.map(function(v,i){ var r=vaultLatest(v); if(!r) return '';
    if(q && (v.name+' '+v.type+' '+r.by+' '+(v.tags||'')).toLowerCase().indexOf(q)<0) return '';
    if(VLT.st && r.st!==VLT.st) return '';
    var revList='';
    if(VLT.openRev===v.id){ revList='<tr><td colspan="6"><div class="small" style="padding:4px 2px">'+v.revisions.map(function(rv){ return '<div class="mono" style="padding:2px 0">Rev '+rv.letter+' · '+rv.st+' · '+esc(rv.sum)+' · '+esc(rv.by)+' · '+esc(rv.when)+(rv.note?' — '+esc(rv.note):'')+'</div>'; }).join('')+'</div></td></tr>'; }
    return '<tr class="'+(vaultSel===i?'sel':'')+' clickable" onclick="vaultSel='+i+';render()"><td><b>'+esc(v.name)+'</b><br><span class="tiny mut">'+esc(v.type)+(v.tags?' · '+esc(v.tags):'')+'</span></td><td class="mono">'+r.letter+'</td><td>'+r.st+(v.lockedBy?'<br><span class="tiny warn">Checked out by '+esc(v.lockedBy)+'</span>':'')+'</td><td class="mono tiny">'+esc(r.sum)+'</td><td class="tiny mut">'+esc(r.when)+'</td><td><button class="small ghost" onclick="event.stopPropagation();VLT.openRev=VLT.openRev===\''+v.id+'\'?\'\':\''+v.id+'\';render()">'+v.revisions.length+' rev'+(v.revisions.length>1?'s':'')+'</button></td></tr>'+revList;
  }).join('');
  return html || '<tr><td colspan="6" class="mut">No assets match the current search / filter.</td></tr>'; }
RENDER.vault=function(app){
  var step=S.step.vault;
  var rail=[{title:'PFVault',items:[{id:'assets',label:'Assets',n:S.vault.length},{id:'approvals',label:'Approvals'},{id:'releases',label:'Releases',n:S.releases.length}]}];
  var center='', insp='';
  var v=vaultSelAsset(), r=v?vaultLatest(v):null;
  var bottom='';
  if(v && r){ var evts=S.events.filter(function(e){ return e.detail.indexOf(v.name)>=0; }).slice(0,6);
    bottom='<div style="margin-top:10px"><h4>Revision timeline — '+esc(v.name)+'</h4><div class="log">'
      + v.revisions.map(function(rv){ return '<div><span class="t">'+esc(rv.when)+'</span> <b style="color:var(--sil)">Rev '+rv.letter+'</b> — '+rv.st+' · '+esc(rv.by)+' · <span class="mono">'+esc(rv.sum)+'</span>'+(rv.note?' · '+esc(rv.note):'')+'</div>'; }).join('')
      + evts.map(function(e){ return '<div><span class="t">'+e.t+'</span> <b style="color:var(--sil)">'+e.type+'</b> — '+esc(e.detail)+'</div>'; }).join('')
      + '</div></div>'; }
  if(step==='assets' && !v){ center='<h2 style="font-size:17px;margin-bottom:8px">Assets — '+esc(proj().name)+'</h2><div class="card menucard" style="text-align:center;padding:26px 18px"><h3 style="margin-top:0">No assets yet</h3><p class="mut">No assets yet — upload a model to register your first asset.</p><div class="row" style="justify-content:center">'+modelUploadBtn()+'<button onclick="vaultAdd()"'+(modelLoaded()?'':' disabled')+'>Register uploaded model</button></div></div>'; insp=inspSection('Register','<p class="small mut">Upload a model anywhere in the suite, then register it here — the asset carries the file\'s real SHA-256 checksum.</p>'); }
  else if(step==='assets'){ center='<h2 style="font-size:17px;margin-bottom:8px">Assets — '+esc(proj().name)+'</h2><p class="small mut">Originals are preserved and immutable; derivatives are separate assets with their own revisions and checksums. The register persists in this browser (local store) — it is a local model, not server storage.</p>'
    +'<div class="qs" style="margin:0 0 10px"><input id="vaultQ" type="search" placeholder="Search name, type, author, tags…" value="'+esc(VLT.q)+'" oninput="VLT.q=this.value;var tb=document.getElementById(\'vaultRows\');if(tb)tb.innerHTML=vaultRowsHTML()"><select id="vaultStF" onchange="VLT.st=this.value;render()"><option value="">All statuses</option>'+['Draft','In review','Approved','Released','Source'].map(function(s){ return '<option'+(VLT.st===s?' selected':'')+'>'+s+'</option>'; }).join('')+'</select></div>'
    +'<div style="overflow:auto"><table><thead><tr><th>Asset</th><th>Rev</th><th>Status</th><th>Checksum</th><th>Modified</th><th>History</th></tr></thead><tbody id="vaultRows">'+vaultRowsHTML()+'</tbody></table></div>'
    +'<div class="row" style="margin-top:10px"><button onclick="vaultAdd()"'+(modelLoaded()?'':' disabled')+'>Register uploaded model</button><button onclick="vaultCheckout()">Check out selected</button><button onclick="vaultCheckin()">Check in (new revision)</button></div>';
    insp=inspSection('Selected asset', kv([['Name',esc(v.name)],['Asset ID',v.id],['Type',v.type],['Revision',r.letter+' ('+r.revId+')'],['Status',r.st],['Checksum',esc(r.sum)],['File SHA-256', r.fileSum? esc(r.fileSum) : '— (not an uploaded file)'],['Checksum basis','SHA-256 of the revision record payload where the browser provides crypto.subtle; otherwise the labelled FNV-1a fallback. Record metadata only — this build stores no file bytes.'],['Author',r.by],['Modified',r.when],['Lock',v.lockedBy?('Checked out by '+esc(v.lockedBy)+' · '+esc(v.lockedAt)):'Not checked out']]))
      +inspSection('Tags','<div class="field"><label>Tags (comma-separated)</label><input id="vaultTags" value="'+esc(v.tags||'')+'"></div><button class="small" onclick="vaultSaveTags()">Save tags</button>')
      +inspSection('Actions','<div class="row"><button class="small" onclick="vaultApprove(\''+v.id+'\')">Approve</button><button class="small" onclick="vaultRelease(\''+v.id+'\')">Release</button></div><p class="small mut" style="margin-top:6px">Release is only possible from Approved, and pins this exact revision + checksum.</p>')
      +inspSection('Traceability','<p class="small mut">Source, revision, parameters, kernel version, author, timestamp and validation evidence travel with every asset.</p>'); }
  else if(step==='approvals'){ center='<h2 style="font-size:17px;margin-bottom:8px">Approvals</h2>'+(S.vault.filter(function(x){ var lr=vaultLatest(x); return lr && (lr.st==='In review'||lr.st==='Draft'); }).map(function(x){ var lr=vaultLatest(x); return '<div class="card menucard" style="margin-bottom:10px"><div class="spread"><div><b>'+esc(x.name)+'</b> <span class="chip">'+lr.st+'</span><div class="tiny mut">Rev '+lr.letter+' · '+esc(lr.when)+' · checksum '+esc(lr.sum)+'</div></div><div class="row"><button class="primary small" onclick="vaultApprove(\''+x.id+'\')">Approve</button><button class="small" onclick="vaultReject(\''+x.id+'\')">Return for changes</button></div></div></div>'; }).join('') || '<p class="mut">Nothing awaiting approval.</p>')+'<p class="small mut">Human approval gate: approval moves an asset to “Approved” only — a separate Release action pins it. Both are recorded as events.</p>';
    insp=inspSection('Policy','<p class="small mut">AI may propose; only a person approves a release. Approvals are written to the event bus and the audit trail.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Releases</h2>'+(S.releases.length? '<table><thead><tr><th>Release</th><th>Asset</th><th>Pinned revision</th><th>Checksum</th><th>Released</th><th></th></tr></thead><tbody>'+S.releases.map(function(rel){ return '<tr><td><b>'+rel.id+'</b></td><td>'+esc(rel.assetName)+'</td><td class="mono">Rev '+rel.letter+'</td><td class="mono tiny">'+esc(rel.sum)+'</td><td class="tiny mut">'+esc(rel.when)+' · '+esc(rel.by)+'</td><td><button class="small" onclick="vaultManifest(\''+rel.id+'\')">Download manifest</button></td></tr>'; }).join('')+'</tbody></table>' : '<p class="mut">No releases yet — approve an asset, then use Release. A release pins the exact revision and checksum at release time.</p>');
    insp=inspSection('Release rule','<p class="small mut">A release pins exact asset revisions and checksums — it never floats to “latest”. The manifest serialises the pinned snapshot taken at release time, so later edits to the asset do not change it.</p>'); }
  return wsFrame(app, rail, center, insp, bottom);
};
function vaultAdd(){ if(!modelLoaded()){ toast('No model loaded — upload a model first, then register it.'); return; }
  var res=vaultRegisterAsset(S.model.name, 'Uploaded model ('+S.model.fmt+')', {note:'Registered from the shared uploaded model — '+S.model.nTris.toLocaleString()+' triangles, '+fmt(S.model.dims[0],1)+' × '+fmt(S.model.dims[1],1)+' × '+fmt(S.model.dims[2],1)+' mm', st:'Draft', fileSum:S.model.checksum||''});
  logEvent('AssetRevisionCreated','Vault: uploaded model '+S.model.name+' registered as Rev '+res.rev.letter+' (draft)'); toast('Registered in Vault as Rev '+res.rev.letter+' (draft).'); render(); }
function vaultCheckout(){ var v=vaultSelAsset(); if(!v) return;
  if(v.lockedBy){ toast('Already checked out by '+v.lockedBy+' ('+v.lockedAt+') — check-out blocked, nothing changed.'); logEvent('AssetCheckedOut', v.name+' — check-out refused: already checked out by '+v.lockedBy); return; }
  v.lockedBy=actorName(); v.lockedAt=stampNow(); saveLocal();
  toast('Checked out: '+v.name+' Rev '+v.rev+' (read-only source preserved; check-in creates a new revision).'); logEvent('AssetCheckedOut', v.name+' Rev '+v.rev+' checked out by '+v.lockedBy); render(); }
function vaultCheckin(){ var v=vaultSelAsset(); if(!v) return;
  if(!v.lockedBy){ toast('Not checked out — check in the selected asset after checking it out.'); return; }
  var holder=v.lockedBy; v.lockedBy=''; v.lockedAt='';
  var rev=vaultNewRevision(v, {note:'Check-in by '+holder, st:'Draft'});
  logEvent('AssetRevisionCreated', v.name+' checked in by '+holder+' — new Rev '+rev.letter+' created, lock cleared'); toast('Checked in — new Rev '+rev.letter+' created and the lock cleared.'); render(); }
function vaultApprove(id){ var v=vaultById(id); if(!v) return; var r=vaultLatest(v); if(!r) return;
  if(r.st==='Released'){ toast('Already released — approval state is pinned.'); return; }
  r.st='Approved'; syncVaultMirror(v); saveLocal();
  logEvent('AssetRevisionCreated', v.name+' Rev '+r.letter+' approved by '+actorName()); toast('Approved: '+v.name+' Rev '+r.letter);
  projectInboundEvent({type:'vault.approved', app:'vault', detail:v.name+' Rev '+r.letter+' approved'}); render(); }
function vaultReject(id){ var v=vaultById(id); if(!v) return; var r=vaultLatest(v); if(!r) return;
  r.st='Draft'; syncVaultMirror(v); saveLocal();
  logEvent('TaskStatusChanged', v.name+' returned for changes'); toast('Returned for changes: '+v.name); render(); }
function vaultRelease(id){ var v=vaultById(id); if(!v) return; var r=vaultLatest(v); if(!r) return;
  if(r.st!=='Approved'){ toast('Only an Approved asset can be released — current status: '+r.st+'.'); return; }
  var rel={id:'REL-'+String(S.releases.length+1).padStart(3,'0'), assetId:v.id, revId:r.revId, letter:r.letter, sum:r.sum, assetName:v.name, by:actorName(), when:stampNow(),
    snapshot:JSON.parse(JSON.stringify(v))};
  S.releases.unshift(rel); r.st='Released'; syncVaultMirror(v); saveLocal();
  logEvent('AssetRevisionCreated','Vault release '+rel.id+': '+v.name+' pinned at Rev '+r.letter+' ('+r.sum+')'); toast('Released: '+v.name+' Rev '+r.letter+' — pinned as '+rel.id+'.'); render(); }
function vaultManifest(relId){ var rel=null; S.releases.forEach(function(x){ if(x.id===relId) rel=x; }); if(!rel) return;
  download(rel.id.toLowerCase()+'-manifest.json', JSON.stringify({release:rel.id, assetId:rel.assetId, revId:rel.revId, pinnedRevision:rel.letter, checksum:rel.sum, releasedBy:rel.by, releasedAt:rel.when, snapshot:rel.snapshot},null,2), 'application/json');
  logEvent('AssetRevisionCreated','Vault: manifest downloaded for '+rel.id+' (pinned snapshot, not live state)'); }
function vaultSaveTags(){ var v=vaultSelAsset(); var el=document.getElementById('vaultTags'); if(!v||!el) return;
  v.tags=el.value.trim(); saveLocal(); logEvent('TaskStatusChanged','Vault: tags updated on '+v.name+' → '+(v.tags||'(none)')); toast('Tags saved on '+v.name+'.'); render(); }

/* ================= PF3DProject (v3.7 core) =================
   Per-project tasks / milestones / deliverables (every record carries the
   project id `pid`), an explicit status workflow, milestone sign-off that
   records who/when and requires linked evidence, a read-only timeline, and
   persistence in the shared suite store (pf3d-suite-v1).
   Inbound contract (P9): specialist apps report outcomes by calling
   projectInboundEvent({type, app, detail, taskId?, done?}) — defined types:
   'vault.approved', 'inspect.signed', 'print.released'. Project logs the
   receipt on the event bus and, for tasks linked to that app in the active
   project, advances Not started → In progress (or Done when the payload
   carries done:true with its evidence in `detail`). */
var PRJ={selTask:'', selDeliv:''};
var TASK_STATES=['Not started','In progress','Blocked','Done'];
function taskById(id){ for(var i=0;i<S.tasks.length;i++) if(S.tasks[i].id===id) return S.tasks[i]; return null; }
function fmtDate(iso){ if(!iso || iso==='—') return '—'; var p=String(iso).split('-'); if(p.length!==3) return iso;
  return Number(p[2])+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(p[1])-1]+' '+p[0]; }
function projectInboundEvent(evt){ if(!evt || !evt.type) return;
  var label={'vault.approved':'Vault approval','inspect.signed':'Inspect sign-off','print.released':'Print release'}[evt.type]||evt.type;
  var touched=0;
  S.tasks.forEach(function(t){ if(t.pid!==proj().id) return;
    if(evt.taskId){ if(t.id!==evt.taskId) return; }
    else if(t.app!==evt.app) return;
    if(t.st==='Done') return;
    if(evt.done){ t.st='Done'; } else if(t.st==='Not started'){ t.st='In progress'; }
    touched++; });
  if(touched) saveLocal();
  logEvent('Project.Inbound', label+' received from '+appById(evt.app||'project').name+': '+(evt.detail||'')+(touched?' — '+touched+' linked task'+(touched>1?'s':'')+' updated in '+proj().name:' — logged, no open linked task in '+proj().name));
  if(S.route==='project') render(); }
RENDER.project=function(app){
  var step=S.step.project;
  var tasks=projTasks(), miles=projMiles(), delivs=projDelivs();
  var rail=[{title:'PF3DProject',items:[{id:'tasks',label:'Tasks',n:tasks.length},{id:'milestones',label:'Milestones',n:miles.length},{id:'deliverables',label:'Deliverables',n:delivs.length},{id:'timeline',label:'Timeline'}]}];
  var done=tasks.filter(function(t){return t.st==='Done';}).length;
  var center='', insp='';
  var appOpts=function(cur){ return APPS.filter(function(a){ return !a.ownerOnly; }).map(function(a){ return '<option value="'+a.id+'"'+(a.id===cur?' selected':'')+'>'+a.name+'</option>'; }).join(''); };
  var stOpts=function(cur){ return TASK_STATES.map(function(s){ return '<option'+(s===cur?' selected':'')+'>'+s+'</option>'; }).join(''); };
  if(step==='tasks'){ var sel=taskById(PRJ.selTask);
    center=(proj().model? '' : '<div class="note" style="margin-bottom:12px">No model attached to this project yet. <button class="small" style="margin-left:8px" onclick="modelMenuUpload()">Upload model</button></div>')+'<h2 style="font-size:17px;margin-bottom:8px">Tasks — '+esc(proj().name)+'</h2>'
    +'<div class="spread" style="margin-bottom:6px"><span class="small mut">'+done+' of '+tasks.length+' done · '+tasks.filter(function(t){return t.st==="Blocked";}).length+' blocked</span><span class="small mut">Tasks are scoped to this project and persist in this browser.</span></div>'
    +'<div class="bar" style="margin-bottom:12px"><i class="ok" style="width:'+(tasks.length?Math.round(done/tasks.length*100):0)+'%"></i></div>'
    +(tasks.length? '<table><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Status</th><th>App</th></tr></thead><tbody>'
    + tasks.map(function(t){ return '<tr class="'+(PRJ.selTask===t.id?'sel':'')+' clickable" onclick="PRJ.selTask=\''+t.id+'\';render()"><td>'+esc(t.t)+'</td><td>'+esc(t.who)+'</td><td class="mono">'+fmtDate(t.due)+'</td><td><select onchange="event.stopPropagation();taskSetStatus(\''+t.id+'\',this.value)" onclick="event.stopPropagation()">'+stOpts(t.st)+'</select></td><td><button class="small ghost" onclick="event.stopPropagation();openApp(\''+t.app+'\')">'+appById(t.app).name+'</button></td></tr>'; }).join('')+'</tbody></table>' : '<p class="mut">No tasks in this project yet — add the first one below.</p>')
    +'<div class="card menucard" style="margin-top:12px"><h3>Add task</h3><div class="row"><input id="ntTask" placeholder="Task title" style="flex:2;min-width:160px"><input id="ntOwner" placeholder="Owner" value="'+esc(actorName())+'" style="flex:1;min-width:110px"><input id="ntDue" type="date" style="flex:1;min-width:140px"><select id="ntApp" style="flex:1;min-width:140px">'+appOpts('project')+'</select><button class="primary" onclick="taskAdd()">Add task</button></div></div>';
    insp=inspSection('Progress', kv([['Tasks',tasks.length],['Done',done],['In progress',tasks.filter(function(t){return t.st==='In progress';}).length],['Blocked',tasks.filter(function(t){return t.st==='Blocked';}).length],['Project',esc(proj().name)]]))
      + (sel? inspSection('Edit task — '+esc(sel.t), '<div class="field"><label>Title</label><input id="etTitle" value="'+esc(sel.t)+'"></div><div class="field"><label>Owner</label><input id="etOwner" value="'+esc(sel.who)+'"></div><div class="field"><label>Due date</label><input id="etDue" type="date" value="'+esc(sel.due||'')+'"></div><div class="field"><label>Status</label><select id="etStatus">'+stOpts(sel.st)+'</select></div><div class="field"><label>Linked app</label><select id="etApp">'+appOpts(sel.app)+'</select></div><div class="row"><button class="primary small" onclick="taskSaveEdit(\''+sel.id+'\')">Save changes</button><button class="small" onclick="taskDeleteAsk(\''+sel.id+'\')">Delete task</button></div>')
        : inspSection('Edit task','<p class="small mut">Select a task row to edit its owner, due date, status and linked app, or to delete it.</p>')); }
  else if(step==='milestones'){ center='<h2 style="font-size:17px;margin-bottom:8px">Milestones — '+esc(proj().name)+'</h2>'
    + miles.map(function(m){ return '<div class="card menucard" style="margin-bottom:9px"><div class="spread"><div><b>'+esc(m.n)+'</b><div class="tiny mut">'+fmtDate(m.d)+(m.done?' · reached by '+esc(m.reachedBy||'')+' · '+esc(m.reachedAt||'')+(m.evidence?' · evidence: '+esc(m.evidence):''):'')+'</div></div>'+(m.done?'<span class="chip st-Tested">Reached</span>':'<button class="small" onclick="mileReachAsk(\''+m.id+'\')">Mark reached</button>')+'</div></div>'; }).join('')
    +'<div class="card menucard" style="margin-top:12px"><h3>Add milestone</h3><div class="row"><input id="nmName" placeholder="Milestone name" style="flex:2;min-width:160px"><input id="nmDate" type="date" style="flex:1;min-width:140px"><button class="primary" onclick="mileAdd()">Add milestone</button></div></div>';
    insp=inspSection('Rule','<p class="small mut">A milestone is reached by explicit sign-off, never automatically when its date passes. Sign-off records who and when, and requires linked evidence — a deliverable from this project or a Vault revision — chosen in the confirmation step.</p>'); }
  else if(step==='deliverables'){ var dsel=null; delivs.forEach(function(d){ if(d.id===PRJ.selDeliv) dsel=d; });
    center='<h2 style="font-size:17px;margin-bottom:8px">Deliverables — '+esc(proj().name)+'</h2>'
    +(delivs.length? '<table><thead><tr><th>Deliverable</th><th>Source app</th><th>Vault asset</th><th>Status</th><th></th></tr></thead><tbody>'
    + delivs.map(function(d){ var va=d.vaultId?vaultById(d.vaultId):null; return '<tr class="'+(PRJ.selDeliv===d.id?'sel':'')+' clickable" onclick="PRJ.selDeliv=\''+d.id+'\';render()"><td>'+esc(d.name)+'</td><td>'+appById(d.from).name+'</td><td>'+(va?esc(va.name)+' · Rev '+va.rev:'—')+'</td><td><select onchange="event.stopPropagation();delivSetStatus(\''+d.id+'\',this.value)" onclick="event.stopPropagation()">'+['Draft','In progress','Ready','Released'].map(function(s){ return '<option'+(s===d.st?' selected':'')+'>'+s+'</option>'; }).join('')+'</select></td><td>'+(va?'<button class="small ghost" onclick="event.stopPropagation();delivOpenVault(\''+d.id+'\')">Open in Vault</button>':'')+'</td></tr>'; }).join('')+'</tbody></table>' : '<p class="mut">No deliverables registered for this project yet.</p>')
    +'<div class="card menucard" style="margin-top:12px"><h3>Add deliverable</h3><div class="row"><input id="ndName" placeholder="Deliverable name" style="flex:2;min-width:160px"><select id="ndFrom" style="flex:1;min-width:140px">'+appOpts('design')+'</select><select id="ndVault" style="flex:1;min-width:160px"><option value="">No Vault link</option>'+S.vault.map(function(v){ return '<option value="'+v.id+'">'+esc(v.name)+' · Rev '+v.rev+'</option>'; }).join('')+'</select><button class="primary" onclick="delivAdd()">Add deliverable</button></div></div>';
    insp=inspSection('Traceability','<p class="small mut">Each deliverable links back to the Vault asset revision it was produced from — use “Open in Vault” to follow the link.</p>')
      + (dsel? inspSection('Selected deliverable', kv([['Name',esc(dsel.name)],['Source app',appById(dsel.from).name],['Status',dsel.st],['Vault asset',dsel.vaultId?esc((vaultById(dsel.vaultId)||{}).name||dsel.vaultId):'—']])) : inspSection('Selected deliverable','<p class="small mut">Select a deliverable row to inspect it.</p>')); }
  else { /* timeline — simple Gantt, one bar per task from creation to due date */
    var all=tasks.slice().sort(function(a,b){ return (a.created||'')<(b.created||'')?-1:1; });
    var t0=Date.parse('2026-11-24'), t1=Date.parse('2026-12-20');
    all.forEach(function(t){ var c=Date.parse(t.created||''); var d=Date.parse(t.due||''); if(c && c<t0) t0=c; if(d && d>t1) t1=d; });
    var span=Math.max(1, t1-t0);
    center='<h2 style="font-size:17px;margin-bottom:8px">Timeline — '+esc(proj().name)+'</h2><p class="small mut">One bar per task, from the day it was created to its due date. Read-only in this core build.</p>'
    + (all.length? all.map(function(t){ var c=Date.parse(t.created||'')||t0, d=Date.parse(t.due||'')||c; var l=Math.max(0,(c-t0)/span*100), w=Math.max(3,(d-c)/span*100);
        return '<div style="margin-bottom:10px"><div class="spread"><span class="small"><b>'+esc(t.t)+'</b></span><span class="tiny mut">'+fmtDate(t.created)+' → '+fmtDate(t.due)+' · '+t.st+'</span></div><div class="bar" style="height:14px"><i class="'+(t.st==='Done'?'ok':'')+'" style="margin-left:'+l+'%;width:'+w+'%"></i></div></div>'; }).join('')
      : '<p class="mut">No tasks to plot yet.</p>');
    insp=inspSection('Timeline','<p class="small mut">Bars are computed from each task\u2019s stored created and due dates in this project — switch project and the timeline changes with it.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function taskAdd(){ var v=document.getElementById('ntTask').value.trim(); if(!v){ toast('Give the task a title first.'); return; }
  var t={id:'T'+Date.now().toString(36), pid:proj().id, t:v, who:document.getElementById('ntOwner').value.trim()||actorName(), due:document.getElementById('ntDue').value||'', created:new Date().toISOString().slice(0,10), st:'Not started', app:document.getElementById('ntApp').value};
  S.tasks.push(t); saveLocal(); logEvent('TaskStatusChanged','Task added in '+proj().name+': '+v+' (owner '+t.who+', due '+(t.due?fmtDate(t.due):'no date')+', app '+appById(t.app).name+') by '+actorName()); PRJ.selTask=t.id; render(); }
function taskSetStatus(id, st){ var t=taskById(id); if(!t) return; var old=t.st; t.st=st; saveLocal();
  logEvent('TaskStatusChanged', t.t+' → '+st+' (was '+old+') by '+actorName()); render(); }
function taskSaveEdit(id){ var t=taskById(id); if(!t) return;
  t.t=document.getElementById('etTitle').value.trim()||t.t; t.who=document.getElementById('etOwner').value.trim()||t.who;
  t.due=document.getElementById('etDue').value||''; t.st=document.getElementById('etStatus').value; t.app=document.getElementById('etApp').value;
  saveLocal(); logEvent('TaskStatusChanged','Task edited: '+t.t+' — owner '+t.who+', due '+(t.due?fmtDate(t.due):'no date')+', status '+t.st+', app '+appById(t.app).name+' by '+actorName()); toast('Task updated.'); render(); }
function taskDeleteAsk(id){ var t=taskById(id); if(!t) return;
  modal('<h2>Delete task</h2><p class="small">Delete “'+esc(t.t)+'” from '+esc(proj().name)+'? This cannot be undone.</p><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="taskDelete(\''+id+'\')">Delete task</button></div>'); }
function taskDelete(id){ var t=taskById(id); if(!t) return; S.tasks=S.tasks.filter(function(x){ return x.id!==id; }); if(PRJ.selTask===id) PRJ.selTask='';
  saveLocal(); closeModal(); logEvent('TaskStatusChanged','Task deleted: '+t.t+' by '+actorName()); render(); }
function mileAdd(){ var v=document.getElementById('nmName').value.trim(); if(!v){ toast('Give the milestone a name first.'); return; }
  var m={id:'M'+Date.now().toString(36), pid:proj().id, n:v, d:document.getElementById('nmDate').value||'', done:false, reachedBy:'', reachedAt:'', evidence:''};
  S.miles.push(m); saveLocal(); logEvent('TaskStatusChanged','Milestone added in '+proj().name+': '+v+' ('+fmtDate(m.d)+') by '+actorName()); render(); }
function mileReachAsk(id){ var m=null; S.miles.forEach(function(x){ if(x.id===id) m=x; }); if(!m) return;
  var evOpts=projDelivs().map(function(d){ return '<option value="deliv:'+d.id+'">Deliverable — '+esc(d.name)+'</option>'; }).join('')
    + S.vault.map(function(v){ return '<option value="vault:'+v.id+':'+v.rev+'">Vault — '+esc(v.name)+' · Rev '+v.rev+'</option>'; }).join('');
  modal('<h2>Sign off milestone</h2><p class="small">“'+esc(m.n)+'” is signed off by <b>'+esc(actorName())+'</b>. Sign-off requires linked evidence — pick the deliverable or Vault revision that proves it. A date passing never reaches a milestone on its own.</p><div class="field"><label>Evidence</label><select id="mileEvidence"><option value="">— choose evidence —</option>'+evOpts+'</select></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="mileReach(\''+id+'\')">Sign off as reached</button></div>'); }
function mileReach(id){ var m=null; S.miles.forEach(function(x){ if(x.id===id) m=x; }); if(!m) return;
  var sel=document.getElementById('mileEvidence'); var ev=sel.value; if(!ev){ toast('Choose the evidence first — sign-off without evidence is not recorded.'); return; }
  m.done=true; m.reachedBy=actorName(); m.reachedAt=new Date().toISOString().slice(0,10); m.evidenceId=ev; m.evidence=sel.options[sel.selectedIndex].text;
  saveLocal(); closeModal(); logEvent('TaskStatusChanged','Milestone reached: '+m.n+' — signed off by '+m.reachedBy+' on '+m.reachedAt+', evidence: '+ev); toast('Milestone signed off: '+m.n); render(); }
function delivAdd(){ var v=document.getElementById('ndName').value.trim(); if(!v){ toast('Give the deliverable a name first.'); return; }
  var d={id:'D'+Date.now().toString(36), pid:proj().id, name:v, from:document.getElementById('ndFrom').value, vaultId:document.getElementById('ndVault').value, st:'Draft'};
  S.delivs.push(d); saveLocal(); logEvent('TaskStatusChanged','Deliverable added in '+proj().name+': '+v+' (from '+appById(d.from).name+') by '+actorName()); PRJ.selDeliv=d.id; render(); }
function delivSetStatus(id, st){ var d=null; S.delivs.forEach(function(x){ if(x.id===id) d=x; }); if(!d) return;
  if(st==='Released'){ var rel=d.vaultId && S.releases.some(function(r){ return r.assetId===d.vaultId; }); if(!rel){ toast('Cannot mark Released — the linked Vault asset holds no released revision. Release it in PFVault first; the status is derived from Vault, not set here.'); return; } }
  var old=d.st; d.st=st; saveLocal();
  logEvent('TaskStatusChanged','Deliverable '+d.name+' → '+st+' (was '+old+') by '+actorName()); render(); }
function delivOpenVault(id){ var d=null; S.delivs.forEach(function(x){ if(x.id===id) d=x; }); if(!d || !d.vaultId) return;
  for(var i=0;i<S.vault.length;i++) if(S.vault[i].id===d.vaultId) vaultSel=i;
  logEvent('TaskStatusChanged','Deliverable '+d.name+' — followed its link to Vault asset '+d.vaultId); openApp('vault'); }

