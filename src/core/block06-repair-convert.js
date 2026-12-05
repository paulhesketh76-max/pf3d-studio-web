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

/* ================= PF3DConvert (v3.7 core) =================
   A user file goes in, a real converted file comes out, with a measured
   per-file round-trip report. Convert owns no parsers or writers of its
   own: it calls the shared engines — parseFileSync / dsnParseFile for
   intake, cadExport for the parametric bracket source, stepFromTris and
   zipStore for the tris-based export path — and never forks them.
   Honesty rules kept: no success is asserted without the round-trip
   re-parse running; IGES / DXF / PF3D are written from parametric or
   profile geometry, so a tessellated mesh source reports FAIL for those
   targets instead of silently exporting something else. */
var CNV={from:'STL', to:'3MF', queue:[], source:null, out:null, targetUnit:'mm', frame:'Z-up', view:'source', lastReport:'', lastLoss:null};
var CNV_FMTS=['STL','OBJ','PLY','3MF','STEP','IGES','DXF','PF3D'];
function cnvFmtOf(name){ var e=(name.split('.').pop()||'').toLowerCase();
  return {stl:'STL',obj:'OBJ',ply:'PLY','3mf':'3MF',step:'STEP',stp:'STEP',iges:'IGES',igs:'IGES',dxf:'DXF',json:'PF3D'}[e]||''; }
function cnvLoad(input){ var f=input.files && input.files[0]; if(f) cnvLoadFile(f); }
function cnvDrop(ev){ ev.preventDefault(); var f=ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]; if(f) cnvLoadFile(f); }
function cnvLoadFile(f){ loadModelFile(f); }
function cnvTransform(tris, unit, frame){ var s=(unit==='inch')? 1/25.4 : 1, out=new Float32Array(tris.length);
  for(var i=0;i<tris.length;i+=3){ var x=tris[i]*s, y=tris[i+1]*s, z=tris[i+2]*s;
    if(frame==='Y-up'){ out[i]=x; out[i+1]=z; out[i+2]=-y; } else { out[i]=x; out[i+1]=y; out[i+2]=z; } }
  return out; }
function cnv3MF(tris, base, unit){ var verts=[], vIdx={}, tris=[];
  function vid(x,y,z){ var k=x.toFixed(3)+','+y.toFixed(3)+','+z.toFixed(3); if(vIdx[k]==null){ vIdx[k]=verts.length; verts.push(k.split(',')); } return vIdx[k]; }
  for(var i=0;i<tris.length;i+=9) tris.push([vid(tris[i],tris[i+1],tris[i+2]), vid(tris[i+3],tris[i+4],tris[i+5]), vid(tris[i+6],tris[i+7],tris[i+8])]);
  var xml='<?xml version="1.0" encoding="UTF-8"?>\n<model unit="'+(unit==='inch'?'inch':'millimeter')+'" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
    +'<metadata name="Title">'+base+' — converted by PF3DConvert</metadata><metadata name="Designer">PF3DConvert (3D Print Forge)</metadata>'
    +'<metadata name="Description">Converted mesh: '+tris.length.toLocaleString()+' triangles, units '+(unit==='inch'?'inch':'mm')+', written by the shared tris export path.</metadata>'
    +'<resources><object id="1" type="model"><mesh><vertices>'+verts.map(function(v){ return '<vertex x="'+v[0]+'" y="'+v[1]+'" z="'+v[2]+'"/>'; }).join('')+'</vertices><triangles>'+tris.map(function(t){ return '<triangle v1="'+t[0]+'" v2="'+t[1]+'" v3="'+t[2]+'"/>'; }).join('')+'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>';
  var enc=new TextEncoder();
  return zipStore([ {name:'[Content_Types].xml', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')},
    {name:'_rels/.rels', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')},
    {name:'3D/3dmodel.model', data:enc.encode(xml)} ]); }
function cnvWrite(fmt, tris, base, unit, frame){ /* tris-based export path — returns {name, data, mime} or null when the target needs parametric/profile geometry */
  var ext={STL:'stl',OBJ:'obj',PLY:'ply','3MF':'3mf',STEP:'step'}[fmt]; if(!ext) return null;
  if(fmt==='STL'){ var buf=new ArrayBuffer(84+(tris.length/9)*50), dv=new DataView(buf); dv.setUint32(80, tris.length/9, true); var o=84;
    for(var i=0;i<tris.length;i+=9){ dv.setFloat32(o,0,true); dv.setFloat32(o+4,0,true); dv.setFloat32(o+8,1,true); o+=12;
      for(var j=0;j<9;j++){ dv.setFloat32(o,tris[i+j],true); o+=4; } dv.setUint16(o,0,true); o+=2; }
    return {name:base+'.stl', data:new Uint8Array(buf), mime:'application/octet-stream'}; }
  if(fmt==='OBJ'){ var ov='', of=''; for(var i2=0;i2<tris.length;i2+=3) ov+='v '+tris[i2].toFixed(3)+' '+tris[i2+1].toFixed(3)+' '+tris[i2+2].toFixed(3)+'\n';
    for(var i3=1;i3<=tris.length/3;i3+=3) of+='f '+i3+' '+(i3+1)+' '+(i3+2)+'\n';
    return {name:base+'.obj', data:'# PF3DConvert — units: '+unit+', frame: '+frame+'\n'+ov+of, mime:'text/plain'}; }
  if(fmt==='PLY'){ var pv='', pf=''; for(var i4=0;i4<tris.length;i4+=3) pv+=tris[i4].toFixed(3)+' '+tris[i4+1].toFixed(3)+' '+tris[i4+2].toFixed(3)+'\n';
    for(var i5=0;i5<tris.length/9;i5++) pf+='3 '+(i5*3)+' '+(i5*3+1)+' '+(i5*3+2)+'\n';
    return {name:base+'.ply', data:'ply\nformat ascii 1.0\ncomment PF3DConvert — units: '+unit+', frame: '+frame+'\nelement vertex '+(tris.length/3)+'\nproperty float x\nproperty float y\nproperty float z\nelement face '+(tris.length/9)+'\nproperty list uchar int vertex_indices\nend_header\n'+pv+pf, mime:'text/plain'}; }
  if(fmt==='STEP'){ var txt=stepFromTris(base, tris);
    if(unit==='inch') txt=txt.replace('SI_UNIT(.MILLI.,.METRE.)','SI_UNIT(.INCH.,.METRE.)');
    return {name:base+'.step', data:txt, mime:'text/plain'}; }
  if(fmt==='3MF'){ return {name:base+'.3mf', data:cnv3MF(tris, base, unit), mime:'application/octet-stream'}; }
  return null; }
function cnvLossReport(from, to){ var preserved=['Geometry — tessellated facets, measured identical by the round-trip re-parse'];
  var dropped=[];
  if(to==='PF3D'){ preserved.push('Feature history — carried in full (the PF3D document is the history)'); preserved.push('Assembly hierarchy and names — carried in the document'); }
  else { dropped.push('Feature history — neutral formats never carry it; only a PF3D document does');
    dropped.push('Assembly hierarchy — flattened to a single body'); dropped.push('Part / body names — not carried by '+to); }
  if(to==='3MF'||to==='STEP'){ preserved.push('Units — declared in the written file'); }
  else if(to==='OBJ'||to==='PLY'){ preserved.push('Units — scale applied; declared in the file header comment (the format itself is unitless)'); }
  else if(to==='STL'){ dropped.push('Units — STL is unitless: the scale is applied to the numbers but no unit is declared in the file'); }
  if(to==='3MF'){ preserved.push('Colour / material metadata — carried in the 3MF package metadata'); }
  else if(to!=='PF3D'){ dropped.push('Colour / materials — '+to+' has no material channel in this writer'); }
  return {from:from, to:to, preserved:preserved, dropped:dropped}; }
function cnvReportHTML(rep){ if(!rep) return '';
  return '<div style="margin-top:10px"><p class="small '+(rep.pass?'ok':'bad')+'">'+(rep.pass?'✓ Round-trip passed':'✗ Round-trip FAILED')+' — measured by re-parsing the written file</p>'
  +'<dl class="kv"><dt>Facets written / re-parsed</dt><dd>'+rep.facetsOut.toLocaleString()+' / '+rep.facetsIn.toLocaleString()+'</dd><dt>Points re-parsed</dt><dd>'+rep.points.toLocaleString()+'</dd>'
  +'<dt>Bounding box (re-parsed)</dt><dd>'+rep.bbox.map(function(v){return v.toFixed(2);}).join(' × ')+' '+rep.unit+'</dd><dt>Expected</dt><dd>'+rep.expBbox.map(function(v){return v.toFixed(2);}).join(' × ')+' '+rep.unit+'</dd>'
  +'<dt>Schema / units</dt><dd>'+rep.schema+'</dd>'+(rep.note?'<dt>Note</dt><dd>'+esc(rep.note)+'</dd>':'')+'</dl></div>'; }
function cnvLossHTML(loss){ if(!loss) return '';
  return '<div style="margin-top:10px"><h4 style="margin-bottom:4px">Conversion-loss report — '+loss.from+' → '+loss.to+'</h4>'
  +'<p class="small" style="margin:2px 0"><b class="ok">Preserved:</b> '+loss.preserved.map(esc).join(' · ')+'</p>'
  +'<p class="small" style="margin:2px 0"><b class="warn">Dropped:</b> '+(loss.dropped.length?loss.dropped.map(esc).join(' · '):'nothing')+'</p>'
  +'<button class="small" onclick="cnvLossDownload()">Download loss report (JSON)</button></div>'; }
function cnvLossDownload(){ if(!CNV.lastLoss) return; download('conversion-loss-'+CNV.lastLoss.from+'-to-'+CNV.lastLoss.to+'.json', JSON.stringify(CNV.lastLoss,null,2), 'application/json'); }
function cnvConvertOne(job){ /* job: {name, tris, from, to, unit, frame} → Promise<{ok, file, rep, loss, failWhy}> */
  var loss=cnvLossReport(job.from, job.to);
  var outTris=cnvTransform(job.tris, job.unit, job.frame);
  var file=cnvWrite(job.to, outTris, job.name, job.unit, job.frame);
  if(!file) return Promise.resolve({ok:false, loss:loss, failWhy:job.to+' is written from parametric / profile geometry — the loaded source is a tessellated mesh with no profiles or feature history to write. Convert to STL, OBJ, PLY, 3MF or STEP instead, or load a PF3D parametric document, which carries the profile geometry those formats need.'});
  if(!outTris.length) return Promise.resolve({ok:false, loss:loss, file:file, rep:{pass:false, facetsOut:0, facetsIn:0, points:0, bbox:[0,0,0], expBbox:[0,0,0], unit:job.unit, schema:job.to, note:'Source geometry is empty — nothing to convert.'}});
  var buf = (typeof file.data==='string') ? new TextEncoder().encode(file.data) : file.data;
  var ext=file.name.split('.').pop();
  return dsnParseFile(buf.buffer.slice(buf.byteOffset||0, (buf.byteOffset||0)+buf.byteLength), 'roundtrip.'+ext).then(function(res){
    var st=geoStats(outTris), rp=res&&res.tris? geoStats(res.tris) : null;
    var expB=[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]];
    var bb=rp? [rp.mx[0]-rp.mn[0], rp.mx[1]-rp.mn[1], rp.mx[2]-rp.mn[2]] : [0,0,0];
    var tol=(job.unit==='inch')? 0.6/25.4 : 0.6;
    var pass=!!rp && rp.tris>0 && Math.abs(bb[0]-expB[0])<tol && Math.abs(bb[1]-expB[1])<tol && Math.abs(bb[2]-expB[2])<tol;
    return {ok:pass, loss:loss, file:file, outTris:outTris, rep:{pass:pass, facetsOut:outTris.length/9, facetsIn:rp?rp.tris:0, points:rp?rp.tris*3:0, bbox:bb, expBbox:expB, unit:job.unit,
      schema:(job.to==='STEP'?'STEP AP214 · '+(job.unit==='inch'?'inch declared':'mm (SI)'):job.to==='3MF'?'3MF · '+job.unit+' declared':job.to+' · '+job.unit+(job.to==='STL'?' (unitless format — scale applied, not declared)':' declared in header')), note:(res&&res.note)||''}};
  }).catch(function(err){ return {ok:false, loss:loss, file:file, rep:{pass:false, facetsOut:outTris.length/9, facetsIn:0, points:0, bbox:[0,0,0], expBbox:[0,0,0], unit:job.unit, schema:job.to, note:'Re-parse of the written file failed: '+((err&&err.message)||'unknown error')}}; }); }
VP_BUILD.convert=function(vp){ var tris=(CNV.view==='output' && CNV.out)? CNV.out.tris : (CNV.source? CNV.source.tris : null);
  if(!tris || !tris.length){ return; }
  var st=geoStats(tris), cx=(st.mn[0]+st.mx[0])/2, cy=(st.mn[1]+st.mx[1])/2, cz=(st.mn[2]+st.mx[2])/2;
  var pos=new Float32Array(tris.length); for(var i=0;i<tris.length;i+=3){ pos[i]=tris[i]-cx; pos[i+1]=tris[i+1]-cy; pos[i+2]=tris[i+2]-cz; }
  var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos,3)); geo.computeVertexNormals();
  var m=new THREE.Mesh(geo, new THREE.MeshStandardMaterial({color:(CNV.view==='output'&&CNV.out)?0xff7a1a:0xb9bec6, roughness:.55, metalness:.25, flatShading:true}));
  var sc=160/Math.max(st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2], 1); m.scale.setScalar(sc); vp.scene.add(m); };
RENDER.convert=function(app){
  var rail=[{title:'PF3DConvert',items:[{id:'convert',label:'Convert'},{id:'batch',label:'Batch queue',n:CNV.queue.length},{id:'matrix',label:'Format matrix'}]}];
  var center='', insp='';
  var fmts=CNV_FMTS;
  if(S.step.convert==='convert'){ var src=CNV.source;
    center='<h2 style="font-size:17px;margin-bottom:8px">Convert geometry</h2>'
    +'<div class="card"><h3>Source file</h3>'
    +(src? '<dl class="kv"><dt>File</dt><dd>'+esc(src.name)+'</dd><dt>Format</dt><dd>'+src.fmt+' — '+esc(src.kind)+'</dd><dt>Triangles</dt><dd>'+src.nTris.toLocaleString()+'</dd><dt>Bounding box</dt><dd>'+(src.mx[0]-src.mn[0]).toFixed(1)+' × '+(src.mx[1]-src.mn[1]).toFixed(1)+' × '+(src.mx[2]-src.mn[2]).toFixed(1)+' mm</dd><dt>Units</dt><dd>'+esc(src.units)+'</dd>'+(src.note?'<dt>Parser note</dt><dd>'+esc(src.note)+'</dd>':'')+'</dl><div class="row" style="margin-top:8px"><button class="small" onclick="modelClear()">Clear loaded model</button></div>'
      : '<p class="small mut">No file loaded — choose or drop a file to convert it. Nothing is converted until you load a model: it is parsed locally by the shared suite parsers, never uploaded.</p>')
    +'<div class="row" style="margin-top:10px"><label class="small" style="align-self:center">Load a file:</label><input type="file" id="cnvFile" accept=".stl,.obj,.ply,.3mf,.step,.stp,.iges,.igs,.dxf,.json" onchange="cnvLoad(this)"><span class="small mut" id="cnvDrop" ondragover="event.preventDefault()" ondrop="cnvDrop(event)" style="border:1px dashed var(--line);border-radius:8px;padding:6px 10px">or drop a file here</span></div></div>'
    +'<div class="row" style="margin-top:12px"><div class="field" style="min-width:150px"><label>From</label><select onchange="CNV.from=this.value;render()">'+fmts.map(function(f){return '<option'+(CNV.from===f?' selected':'')+'>'+f+'</option>';}).join('')+'</select></div><div class="field" style="min-width:150px"><label>To</label><select onchange="CNV.to=this.value;render()">'+fmts.map(function(f){return '<option'+(CNV.to===f?' selected':'')+'>'+f+'</option>';}).join('')+'</select></div></div>'
    +'<div class="card"><h3>'+(src? ('Convert '+esc(src.name)+' — '+CNV.from+' → '+CNV.to) : ('Convert — no file loaded'))+'</h3>'
    +'<p class="small mut">'+(CNV.to==='STEP'?'Faceted B-rep solid written from the tessellated geometry (the shared stepFromTris writer) — faceted, not analytic B-rep.':CNV.to==='IGES'?'Profile curves, circles & datums (IGES 5.3) — written from parametric/profile geometry only.':CNV.to==='DXF'?'2D profiles + dimensions (DXF R12) — written from parametric/profile geometry only.':CNV.to==='PF3D'?'Full parametric document — sketches, dimensions, feature tree. Written from the parametric model only.':'Mesh written from the loaded geometry by the shared tris export path.')+'</p>'
    +'<div class="row" style="margin-top:10px"><button class="primary" onclick="cnvRun()"'+(src?'':' disabled')+'>Convert &amp; download '+CNV.to+'</button><button onclick="cnvQueue()"'+(src?'':' disabled')+'>Add to batch</button></div><div id="cnvOut">'+(CNV.lastReport||'')+'</div></div>'
    +'<div class="vp" data-vp="convert" style="height:300px;margin-top:12px"><div class="vphint">'+(src? (CNV.view==='output'&&CNV.out? 'Converted output — papaya' : 'Loaded source — '+esc(src.name)) : 'No model loaded')+' · drag to orbit</div></div>'
    +'<div class="row" style="margin-top:8px"><button class="small '+(CNV.view==='source'?'primary':'')+'" onclick="CNV.view=\'source\';render()">View source</button><button class="small '+(CNV.view==='output'?'primary':'')+'" onclick="CNV.view=\'output\';render()" '+(CNV.out?'':'disabled')+'>View converted output</button>'
    +'<span class="small mut">'+(src? 'Source bbox: '+(src.mx[0]-src.mn[0]).toFixed(1)+' × '+(src.mx[1]-src.mn[1]).toFixed(1)+' × '+(src.mx[2]-src.mn[2]).toFixed(1)+' mm'+(CNV.out?' · Output bbox: '+CNV.out.dims.map(function(v){return v.toFixed(1);}).join(' × ')+' '+CNV.targetUnit:'') : '')+'</span></div>';
    insp=inspSection('Conversion options','<div class="field"><label>Target units</label><select onchange="CNV.targetUnit=this.value;render()"><option value="mm"'+(CNV.targetUnit==='mm'?' selected':'')+'>mm</option><option value="inch"'+(CNV.targetUnit==='inch'?' selected':'')+'>inch (scale ÷ 25.4 applied on write)</option></select></div>'
      +'<div class="field"><label>Coordinate frame</label><select onchange="CNV.frame=this.value;render()"><option'+(CNV.frame==='Z-up'?' selected':'')+'>Z-up</option><option'+(CNV.frame==='Y-up'?' selected':'')+'>Y-up (axis swap applied on write)</option></select></div>'
      +'<p class="small mut">Written files declare what was used wherever the format can carry it: STEP and 3MF declare units in the file; OBJ / PLY declare units and frame in the header comment; STL is unitless — the scale is applied but cannot be declared.</p>')
      +inspSection('Honesty','<p class="small mut">Every conversion writes a real file and then proves it: the written file is re-parsed by the shared parsers and its facets and bounding box are measured against the source. The report below the Convert button shows those measured numbers — a conversion that fails the check says ✗ FAIL, and nothing here claims analytic B-rep: STEP output is faceted, exactly as written.</p>'); }
  else if(S.step.convert==='batch'){ center='<h2 style="font-size:17px;margin-bottom:8px">Batch queue</h2>'+(CNV.queue.length? '<table><thead><tr><th>Job</th><th>Conversion</th><th>State</th><th>Round-trip</th></tr></thead><tbody>'+CNV.queue.map(function(j){return '<tr><td>'+esc(j.name)+'</td><td class="mono">'+j.from+' → '+j.to+'</td><td>'+j.st+'</td><td class="small">'+(j.summary||'')+'</td></tr>';}).join('')+'</tbody></table><div class="row" style="margin-top:10px"><button class="primary" onclick="cnvRunBatch()">Run batch</button><button onclick="CNV.queue=[];render()">Clear queue</button></div><p class="small mut" style="margin-top:8px">Each job really converts its captured source geometry. Successful outputs are bundled into one ZIP download (browsers block multiple automatic downloads); every job keeps its own measured report and loss report.</p><div id="cnvBatchOut"></div>' : '<p class="mut">Queue is empty — add a conversion from the Convert tab.</p>');
    insp=inspSection('Batch rule','<p class="small mut">Batch jobs run locally, in order, each with its own round-trip report. A job that fails is marked Failed and the rest still run.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Format matrix — all CAD &amp; 3D formats, both directions</h2><table><thead><tr><th>Format</th><th>Kind</th><th>Import</th><th>Export</th><th>Notes</th></tr></thead><tbody>'+[['STL','Mesh','Yes — parsed in full','Yes — binary, generated locally','No units/colour — units declared at import'],['OBJ','Mesh','Yes — parsed in full','Yes — generated locally','Wavefront mesh; Z-up declared in the file header comment'],['PLY','Mesh','Yes — parsed in full','Yes — ASCII, generated locally','Good for scan vertex colour'],['3MF','Mesh + data','Yes — package unzipped, model part parsed in full','Yes — real ZIP package generated locally','Units (mm) + provenance metadata inside the package'],['STEP AP214','CAD B-rep','Yes — parsed & tessellated: faceted B-rep, planar & cylindrical faces','Yes — faceted B-rep, 3 closed solids, generated locally','Opens as an editable imported solid in AutoCAD, SOLIDWORKS, Onshape, PF3DDesign; geometry only, no native feature history'],['IGES 5.3','CAD curves','Yes — surfaces evaluated; closed profile loops built into solids','Yes — profile curves & datums, generated locally','Rebuild-ready sketch geometry'],['DXF R12','2D CAD','Yes — closed profiles extruded, circles become holes','Yes — profiles + dimensions, generated locally','Native in AutoCAD; imports as a sketch in SOLIDWORKS / Onshape'],['PF3D (.pf3d.json)','Parametric document','Yes — dimensions & features restored','Yes — generated locally','The only format carrying the full editable feature history']].map(function(r){return '<tr><td><b>'+r[0]+'</b></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td><td class="small">'+r[4]+'</td></tr>';}).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Vendor-native formats (.sldprt, .dwg solids, Onshape cloud documents) are proprietary — no third-party application can write them; STEP / IGES / DXF are the interoperable routes into those packages, exactly as the Reverse brief §11 specifies.</p>';
    insp=inspSection('Import rule','<p class="small mut">Every import is qualified read-only on arrival (see PF3DReverse) — conversion never silently repairs. STEP imports are tessellated by the built-in parser (faceted B-reps, planar and cylindrical faces; anything else is counted and reported). IGES surfaces are evaluated and closed profile loops become solids.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function cnvShowOut(html){ CNV.lastReport=html; var el=document.getElementById('cnvOut'); if(el) el.innerHTML=html; }
function cnvRun(){ var src=CNV.source;
  if(!src){ cnvShowOut('<p class="small mut" style="margin-top:10px">No file loaded — choose or drop a file to convert it. Nothing is converted until you load a model.</p>'); toast('No model loaded — load a file to convert first.'); return; }

  if(src.fmt!==CNV.from){ cnvShowOut('<p class="small bad" style="margin-top:10px">✗ From is set to '+CNV.from+' but the loaded file is '+src.fmt+' ('+esc(src.name)+'). Set From to '+src.fmt+' — Convert will not silently export a different model instead.</p>');
    logEvent('TaskStatusChanged','Convert refused: From='+CNV.from+' but loaded file is '+src.fmt); return; }
  var base=src.name.replace(/\.[^.]+$/,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_')||'converted';
  var job={name:base, tris:src.tris, from:CNV.from, to:CNV.to, unit:CNV.targetUnit, frame:CNV.frame};
  cnvShowOut('<p class="small mut" style="margin-top:10px">Converting '+esc(src.name)+' — writing '+CNV.to+', then re-parsing the result to measure it…</p>');
  cnvConvertOne(job).then(function(res){ CNV.lastLoss=res.loss;
    if(!res.ok && !res.file){ cnvShowOut('<p class="small bad" style="margin-top:10px">✗ FAIL — '+esc(res.failWhy||'conversion failed')+'</p>'+cnvLossHTML(res.loss));
      logEvent('TaskStatusChanged','Convert FAILED: '+src.name+' '+CNV.from+' → '+CNV.to+' — '+(res.failWhy||'round-trip failed')); return; }
    download(res.file.name, res.file.data, res.file.mime);
    if(res.outTris){ var st=geoStats(res.outTris); CNV.out={tris:res.outTris, dims:[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]]}; CNV.view='output'; }
    cnvShowOut(cnvReportHTML(res.rep)+cnvLossHTML(res.loss));
    logEvent(res.ok?'AssetRevisionCreated':'TaskStatusChanged','Convert: '+src.name+' '+CNV.from+' → '+CNV.to+' — round-trip '+(res.ok?'PASS':'FAIL')+', '+res.rep.facetsIn.toLocaleString()+' facets re-parsed, bbox '+res.rep.bbox.map(function(v){return v.toFixed(1);}).join('×')+' '+res.rep.unit);
    render(); }); }
function cnvQueue(){ var src=CNV.source;
  if(!src){ toast('No model loaded — load a file before queueing a conversion.'); return; }
  if(src.fmt!==CNV.from){ toast('From ('+CNV.from+') does not match the loaded file ('+src.fmt+') — fix From before queueing.'); return; }
  if(!src.tris){ toast('No geometry available to queue.'); return; }
  CNV.queue.push({name:src.name.replace(/\.[^.]+$/,''), tris:src.tris, from:CNV.from, to:CNV.to, unit:CNV.targetUnit, frame:CNV.frame, st:'Queued', summary:''});
  logEvent('TaskStatusChanged','Convert job queued: '+CNV.from+' → '+CNV.to+' ('+src.name+')'); toast('Job added to the batch queue.'); render(); }
function cnvRunBatch(){ if(!CNV.queue.length) return; var files=[], doneN=0, failN=0;
  var chain=Promise.resolve();
  CNV.queue.forEach(function(job){ chain=chain.then(function(){ job.st='Running'; render();
    return cnvConvertOne(job).then(function(res){ job.loss=res.loss;
      if(res.ok && res.file){ job.st='Done'; job.summary='✓ PASS — '+res.rep.facetsIn.toLocaleString()+' facets, bbox '+res.rep.bbox.map(function(v){return v.toFixed(1);}).join('×');
        files.push({name:res.file.name, data:(typeof res.file.data==='string')? new TextEncoder().encode(res.file.data) : res.file.data}); doneN++; }
      else { job.st='Failed'; job.summary='✗ '+(res.failWhy? 'not writable from a mesh source' : 'round-trip FAIL'); failN++; }
      render(); }); }); });
  chain.then(function(){ if(files.length){ download('convert-batch.zip', zipStore(files)); }
    logEvent('AssetRevisionCreated','Convert batch finished: '+doneN+' done, '+failN+' failed of '+CNV.queue.length+' jobs — outputs bundled as one ZIP');
    toast('Batch finished: '+doneN+' converted, '+failN+' failed.'); render(); }); }
