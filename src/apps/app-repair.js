/* ================= PF3DRepair ================= */
var RPR={ran:false, fixed:0};
function repairChecks(){ var m=S.model; if(!m) return [];
  var deg=meshDegenerateCount(m.tris);
  return [
   ['Non-manifold edges', m.nonManifold? m.nonManifold.toLocaleString()+' edges shared by more than 2 faces':'0 found', 'Stitch + re-triangulate — PLANNED', m.nonManifold?'Open':'Clean'],
   ['Boundary edges', m.openEdges? m.openEdges.toLocaleString()+' open edges — shell is not closed':'0 — closed shell', 'Fill — PLANNED', m.openEdges?'Open':'Clean'],
   ['Degenerate faces', deg.toLocaleString()+' faces with near-zero area', 'Remove faces — real heal, runs below', deg?'Open':'Clean'],
   ['Normal consistency', m.badEdges? m.badEdges.toLocaleString()+' bad edges':'Consistent winding', 'Unify winding — PLANNED', m.badEdges?'Open':'Clean'],
   ['Watertight', m.closed?'Yes — closed volume':'No', '—', m.closed?'Clean':'Open'],
   ['Duplicate vertices','Not measured in this build','Weld on the derivative only — PLANNED','—']]; }
RENDER.repair=function(app){
  var hasM=modelLoaded(), m=S.model;
  var checks=hasM? repairChecks() : [];
  var rail=[{title:'PF3DRepair',items:[{id:'checks',label:'Validation checks',n:checks.length},{id:'history',label:'Repair history'}]}];
  var center='', insp='';
  if(S.step.repair==='checks'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DRepair','validate it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Validation — '+esc(m.name)+'</h2><table><thead><tr><th>Check</th><th>Finding (measured)</th><th>Heal</th><th>State</th></tr></thead><tbody>'+checks.map(function(c){ return '<tr><td><b>'+c[0]+'</b></td><td class="small">'+c[1]+'</td><td class="small">'+c[2]+'</td><td>'+(c[3]==='Clean'?'<span class="ok">Clean</span>':c[3]==='Open'?'<span class="warn">Open</span>':'<span class="mut">—</span>')+'</td></tr>'; }).join('')+'</tbody></table><div class="row" style="margin-top:12px"><button class="primary" onclick="repairRun()">Run healing on a derivative (remove degenerate faces)</button>'+(RPR.ran?'<button onclick="repairSendVault()">Send healed derivative to Vault</button>':'')+'<button onclick="openApp(\'reverse\')">Back to the immutable source</button></div><p class="small mut" style="margin-top:8px">Honest scope: the only heal that exists in this build is degenerate-face removal, computed from the loaded triangles. Stitching, filling, winding unification and vertex welding are PLANNED — they are listed above, not faked. Non-destructive rule: healing writes a new revision of the shared model; the imported file is never edited.</p>'; }
    insp=inspSection('Before you heal','<p class="small mut">Every heal is listed with its method before it runs. Inferred geometry is flagged as inferred in the derivative\'s metadata — it is not measured data.</p>'); }
  else { if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DRepair','validate it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Repair history</h2><div class="log">'+(RPR.ran?'<div><span class="t">'+nowT()+'</span> Derivative created: '+esc(m.name)+' — healed revision (edit '+(m.editRev||0)+') — '+RPR.fixed+' degenerate face(s) removed, source file untouched</div>':'<div>No repairs run yet this session.</div>')+'</div>'; }
    insp=inspSection('Provenance','<p class="small mut">Derivatives carry: source checksum, heal list, parameters, kernel version, author, timestamp.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function repairRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded — upload a model to validate it.'); return; }
  var before=m.nTris; meshRemoveDegenerateSilent();
  if(S.model.nTris===before){ RPR.ran=false; toast('No degenerate faces to remove — the remaining heals (stitch, fill, weld) are PLANNED in this build, so no derivative was created.'); render(); return; }
  RPR.ran=true; RPR.fixed=before-S.model.nTris;
  logEvent('GeometryUpdated','Repair: healed derivative created ('+RPR.fixed+' degenerate face(s) removed, source file untouched)');
  toast('Healed derivative created — '+RPR.fixed+' degenerate face(s) removed. Use “Send healed derivative to Vault” to register it.'); render(); }
function meshRemoveDegenerateSilent(){ var m=S.model, t=m.tris, out=[];
  for(var i=0;i<t.length;i+=9){ var ax=t[i],ay=t[i+1],az=t[i+2], bx=t[i+3],by=t[i+4],bz=t[i+5], cx=t[i+6],cy=t[i+7],cz=t[i+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12) continue;
    for(var j=0;j<9;j++) out.push(t[i+j]); }
  if(out.length!==t.length) modelSetTris(new Float32Array(out), 'degenerate faces removed (Repair)'); }
function repairSendVault(){ if(!RPR.ran){ toast('Run healing first — there is no derivative to send yet.'); return; }
  var m=S.model; if(!m){ toast('No model loaded.'); return; }
  var src=null; S.vault.forEach(function(v){ if(v.fileSum && v.fileSum===m.checksum && !src) src=v; });
  var note='Healed derivative from PF3DRepair — '+RPR.fixed+' degenerate face(s) removed from the loaded model (edit revision '+(m.editRev||0)+'); source file untouched';
  if(src){ var rev=vaultNewRevision(src, {note:note, st:'In review', srcId:src.id, fileSum:m.checksum});
    logEvent('AssetRevisionCreated','Repair: healed derivative registered in Vault as a new revision of '+src.name+' — '+src.id+' Rev '+rev.letter+' (source revision untouched)');
    toast('Healed derivative registered in Vault as '+src.id+' Rev '+rev.letter+'.'); }
  else { var a=vaultRegisterAsset(m.name.replace(/\.[^.]+$/,'')+' — healed derivative', 'Mesh', {note:note, st:'In review', fileSum:m.checksum});
    logEvent('AssetRevisionCreated','Repair: healed derivative registered in Vault as '+(a? a.id : 'a new asset'));
    toast('Healed derivative registered in Vault.'); }
  RPR.ran=false; render(); }

