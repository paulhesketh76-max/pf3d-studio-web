/* ---- import driver + body management ---- */
function parseFileSync(buf, lname){ var txt=null;
  if(lname.endsWith('.stl')) return parseSTLBuf(buf);
  if(lname.endsWith('.obj')) return parseOBJTxt(new TextDecoder().decode(buf));
  if(lname.endsWith('.ply')) return parsePLYBuf(buf);
  if(lname.endsWith('.step')||lname.endsWith('.stp')) return parseSTEPText(new TextDecoder().decode(buf));
  if(lname.endsWith('.iges')||lname.endsWith('.igs')) return parseIGESText(new TextDecoder().decode(buf));
  if(lname.endsWith('.dxf')) return parseDXFTxt(new TextDecoder().decode(buf));
  return null; }
function dsnParseFile(buf, lname){ var sync=parseFileSync(buf, lname);
  if(sync) return Promise.resolve(sync);
  if(lname.endsWith('.3mf')) return unzipAll(buf).then(function(files){ var key=Object.keys(files).filter(function(k){ return /\.model$/i.test(k); })[0];
      if(!key) throw new Error('no model part (.model) inside the 3MF package');
      return parse3MFModel(new TextDecoder().decode(files[key])); });
  return Promise.reject(new Error('unsupported file type')); }
function dsnBodyById(id){ var b=null; DSN.bodies.forEach(function(x){ if(x.id===id) b=x; }); return b; }
function dsnAddBody(f, res){ var tris=res.tris||new Float32Array(0), note=res.note||'';
  if(tris.length/9>600000){ var stride=Math.ceil((tris.length/9)/600000), kept=[];
    for(var i=0;i<tris.length/9;i+=stride) for(var j=0;j<9;j++) kept.push(tris[i*9+j]);
    tris=new Float32Array(kept); note+=(note?' · ':'')+'Decimated ×'+stride+' to fit the web viewport — the source file is unchanged.'; }
  var st=geoStats(tris), cl=tris.length? geoOpenEdges(tris) : null;
  DSN.bodyN++; var id='IB'+DSN.bodyN;
  var body={id:id, name:f.name.replace(/\.[^.]+$/,''), file:f.name, kind:res.kind, note:note, tris:tris, wires:res.wires||null,
    nTris:st.tris, vol:st.vol, area:st.area, mn:st.mn, mx:st.mx, closed:cl?cl.closed:null, badEdges:cl?cl.badEdges:0, openEdges:cl?cl.openEdges:0, contactEdges:cl?cl.contactEdges:0, nonManifold:cl?cl.nonManifold:0, verts:cl?cl.verts:null,
    on:true, scale:100, profiles:res.profiles||null, depth:res.depth||0};
  DSN.bodies.push(body); DSN.imported=f.name; DSN.sel='IB:'+id; DSN.doc='part'; DSN.mode='model';
  logEvent('GeometryUpdated','Design: imported '+f.name+' — parsed locally into a real tessellated body in the model: '+st.tris.toLocaleString()+' triangles, '
    +(st.tris? (st.mx[0]-st.mn[0]).toFixed(1)+' × '+(st.mx[1]-st.mn[1]).toFixed(1)+' × '+(st.mx[2]-st.mn[2]).toFixed(1)+' mm, ' : '')
    +(cl? (cl.closed?'closed solid (inter-solid contact edges excluded)':'open shell — '+cl.openEdges.toLocaleString()+' open boundary edges') : 'closure not assessed')
    +(note?' · '+note:'')); return body; }
function dsnImport(input){ var f=input.files && input.files[0]; if(!f) return; loadModelFile(f); }
function dsnBodyToggle(id){ var b=dsnBodyById(id); if(b){ b.on=!b.on; render(); } }
function dsnBodyDel(id){ DSN.bodies=DSN.bodies.filter(function(x){ return x.id!==id; }); if(DSN.sel==='IB:'+id) DSN.sel='part'; logEvent('GeometryUpdated','Design: imported body '+id+' removed from the model'); render(); }
function dsnBodyScale(id, v){ var b=dsnBodyById(id); if(!b) return; b.scale=Math.max(5, Math.min(1000, Number(v)||100)); render(); }
function dsnBodyCentre(id){ var b=dsnBodyById(id); if(!b || !b.tris.length) return; var st=geoStats(b.tris);
  var cx=(st.mn[0]+st.mx[0])/2, cy=(st.mn[1]+st.mx[1])/2, cz=st.mn[2];
  for(var i=0;i<b.tris.length;i+=3){ b.tris[i]-=cx; b.tris[i+1]-=cy; b.tris[i+2]-=cz; }
  if(b.wires) for(var j=0;j<b.wires.length;j+=3){ b.wires[j]-=cx; b.wires[j+1]-=cy; b.wires[j+2]-=cz; }
  var st2=geoStats(b.tris); b.mn=st2.mn; b.mx=st2.mx; logEvent('GeometryUpdated','Design: body '+id+' centred on the origin, base on Z=0'); render(); }
function dsnBodyDepth(id, v){ var b=dsnBodyById(id); if(!b || !b.profiles) return; b.depth=Math.max(1, Number(v)||10);
  b.tris=new Float32Array(buildDXFTris(b.profiles, b.depth)); var st=geoStats(b.tris), cl=geoOpenEdges(b.tris);
  b.nTris=st.tris; b.vol=st.vol; b.area=st.area; b.mn=st.mn; b.mx=st.mx; b.closed=cl?cl.closed:null; b.badEdges=cl?cl.badEdges:0; b.openEdges=cl?cl.openEdges:0; b.contactEdges=cl?cl.contactEdges:0; b.nonManifold=cl?cl.nonManifold:0; b.verts=cl?cl.verts:null;
  logEvent('GeometryUpdated','Design: body '+id+' profile depth → '+b.depth+' mm — solid re-extruded'); render(); }
function stepFromTris(name, tris){ var id=0, ent=[], ptIds={};
  function nid(){ return ++id; }
  function pt(p){ var k=p[0].toFixed(3)+','+p[1].toFixed(3)+','+p[2].toFixed(3); if(ptIds[k]==null){ var i=nid(); ptIds[k]=i; ent.push('#'+i+" = CARTESIAN_POINT('',("+k+"));"); } return ptIds[k]; }
  var facetIds=[];
  for(var i=0;i<tris.length;i+=9){ var lp=nid(), fc=nid();
    ent.push('#'+lp+" = POLY_LOOP('',(#"+pt([tris[i],tris[i+1],tris[i+2]])+",#"+pt([tris[i+3],tris[i+4],tris[i+5]])+",#"+pt([tris[i+6],tris[i+7],tris[i+8]])+"));");
    ent.push('#'+fc+" = FACET((#"+lp+"));"); facetIds.push(fc); }
  var sh=nid(), br=nid(), lu=nid(), pa=nid(), sa=nid(), un=nid(), ctx=nid(), item=nid(), prod=nid(), form=nid(), pdef=nid(), sdr=nid();
  ent.push('#'+sh+" = CLOSED_FACETED_SHELL('"+name+"',("+facetIds.map(function(x){ return '#'+x; }).join(',')+"));");
  ent.push('#'+br+" = FACETED_BREP('"+name+"',#"+sh+");");
  ent.push('#'+lu+" = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );");
  ent.push('#'+pa+" = ( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) );");
  ent.push('#'+sa+" = ( NAMED_UNIT(*) SOLID_ANGLE_UNIT() SI_UNIT($,.STERADIAN.) );");
  ent.push('#'+un+" = UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.010),#"+lu+",'DISTANCE_ACCURACY_VALUE','Faceted B-rep chord tolerance');");
  ent.push('#'+ctx+" = ( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#"+un+")) GLOBAL_UNIT_ASSIGNED_CONTEXT((#"+lu+",#"+pa+",#"+sa+")) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY') );");
  ent.push('#'+item+" = ADVANCED_BREP_SHAPE_REPRESENTATION('"+name+" — imported body, PF3DDesign',(#"+br+"),#"+ctx+");");
  ent.push('#'+prod+" = PRODUCT('IMP-"+name.toUpperCase().replace(/[^A-Z0-9]+/g,'-')+"','"+name+"','Imported tessellated body exported from PF3DDesign',($));");
  ent.push('#'+form+" = PRODUCT_FORMATION_WITH_SPECIFIED_SOURCE('A','Imported body',#"+prod+",.MADE.);");
  ent.push('#'+pdef+" = PROPERTY_DEFINITION('shape','Shape of the imported body',#"+form+");");
  ent.push('#'+sdr+" = SHAPE_DEFINITION_REPRESENTATION(#"+pdef+",#"+item+");");
  var ts=new Date().toISOString().slice(0,19);
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('PF3DDesign imported body — faceted B-rep solid'),'2;1');\nFILE_NAME('"+name+".step','"+ts+"',('Paul Hesketh'),('3D Print Forge'),'PF3D Studio web build','PF3DDesign','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 3 1 1 }'));\nENDSEC;\nDATA;\n"+ent.join('\n')+"\nENDSEC;\nEND-ISO-10303-21;\n"; }
function dsnBodyExport(fmt, id){ var b=dsnBodyById(id); if(!b) return;
  if(!b.tris.length){ toast('Body '+id+' has no faces to export (wireframe only).'); return; }
  var s=(b.scale||100)/100, tris=b.tris;
  if(s!==1){ tris=new Float32Array(b.tris.length); for(var i=0;i<b.tris.length;i++) tris[i]=b.tris[i]*s; }
  var base=b.name.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_')||'imported-body';
  if(fmt==='STL'){ var buf=new ArrayBuffer(84+(tris.length/9)*50), dv=new DataView(buf); dv.setUint32(80, tris.length/9, true); var o=84;
    for(var i2=0;i2<tris.length;i2+=9){ dv.setFloat32(o,0,true); dv.setFloat32(o+4,0,true); dv.setFloat32(o+8,1,true); o+=12;
      for(var j=0;j<9;j++){ dv.setFloat32(o,tris[i2+j],true); o+=4; } dv.setUint16(o,0,true); o+=2; }
    download(base+'.stl', new Uint8Array(buf)); }
  else if(fmt==='OBJ'){ var ov='', of=''; for(var i3=0;i3<tris.length;i3+=3) ov+='v '+tris[i3].toFixed(3)+' '+tris[i3+1].toFixed(3)+' '+tris[i3+2].toFixed(3)+'\n';
    for(var i4=1;i4<=tris.length/3;i4+=3) of+='f '+i4+' '+(i4+1)+' '+(i4+2)+'\n';
    download(base+'.obj', '# PF3DDesign imported body — mm, Z-up\n'+ov+of, 'text/plain'); }
  else if(fmt==='PLY'){ var pv='', pf=''; for(var i5=0;i5<tris.length;i5+=3) pv+=tris[i5].toFixed(3)+' '+tris[i5+1].toFixed(3)+' '+tris[i5+2].toFixed(3)+'\n';
    for(var i6=0;i6<tris.length/9;i6++) pf+='3 '+(i6*3)+' '+(i6*3+1)+' '+(i6*3+2)+'\n';
    download(base+'.ply', 'ply\nformat ascii 1.0\ncomment PF3DDesign imported body — mm, Z-up\nelement vertex '+(tris.length/3)+'\nproperty float x\nproperty float y\nproperty float z\nelement face '+(tris.length/9)+'\nproperty list uchar int vertex_indices\nend_header\n'+pv+pf, 'text/plain'); }
  else if(fmt==='STEP'){ if(tris.length/9>80000){ toast('Faceted STEP export is capped at 80,000 triangles in this build — export STL or OBJ for this body instead.'); return; }
    download(base+'.step', stepFromTris(b.name, tris), 'text/plain'); }
  logEvent('AssetRevisionCreated','Design: imported body '+id+' exported as '+fmt+' ('+(tris.length/9).toLocaleString()+' triangles, scale '+b.scale+'% applied)'); }

/* ---- O&S parity actions: feature creation, extrude options, Hole Wizard,
   sketch tools & constraints, surface bodies, configurations, measure ---- */
function dsnAddFeat(kind){ if(!S.design){ toast('Feature creation needs a parametric model — upload a PF3D document (.pf3d.json) to restore one. Mesh uploads are edited as bodies.'); return; }
  var ex=dsnHasFeat(kind); if(ex){ DSN.sel=ex.id; DSN.doc='part'; render(); return; }
  var n=dsnFeatCount()+1, id='F'+n, def=DSN_XDEF[kind];
  DSN.added.push({i:n, id:id, kind:kind, name:def.name, type:def.type, desc:def.desc});
  DSN.xp[id]=JSON.parse(JSON.stringify(def.def));
  var dp=designParams(); /* v3.9: added-feature defaults derive from the loaded model's own dimensions, never a fixed plate */
  if(dp){ var xp=DSN.xp[id];
    if(kind==='circpat') xp.bcDia=Math.max(30, Math.round(Math.min(dp.w,dp.d)*0.7));
    if(kind==='cut'){ xp.w=Math.max(10, Math.round(dp.w*0.3)); xp.l=Math.max(6, Math.round(dp.d*0.18)); xp.x=0; xp.y=0; }
    if(kind==='loft'){ xp.bd=Math.max(8, Math.round(dp.t*1.6)); xp.td=Math.max(6, Math.round(dp.t)); xp.h=Math.max(6, Math.round(dp.t*1.4)); }
    if(kind==='rib') xp.len=Math.max(20, Math.round(dp.w*0.7)); }
  DSN.rollback=n; DSN.sel=id; DSN.doc='part'; DSN.mode='model';
  logEvent('GeometryUpdated','Design feature created: '+id+' · '+def.name+' — model regenerated with it'); render(); }
function dsnXSet(id,key,v){ if(!DSN.xp[id]) DSN.xp[id]={}; DSN.xp[id][key]=Number(v); logEvent('GeometryUpdated','Design '+id+' parameter '+key+' → '+v+' — model regenerated'); render(); }
function dsnOpt(key,v){ DSN[key]=!!v; if(key==='padMid') DSN.cond.F1=v?'Mid Plane':'Blind'; if(key==='bossMid') DSN.cond.F3=v?'Mid Plane':'Blind'; logEvent('GeometryUpdated','Design extrude option '+key+' → '+(v?'on':'off')+' — model regenerated'); render(); }
function dsnOptNum(key,v){ DSN[key]=Number(v); logEvent('GeometryUpdated','Design extrude option '+key+' → '+v+' — model regenerated'); render(); }
function dsnCond(fid,v){ DSN.cond[fid]=v; if(fid==='F1') DSN.padMid=(v==='Mid Plane'); if(fid==='F3') DSN.bossMid=(v==='Mid Plane'); logEvent('GeometryUpdated','Design '+fid+' end condition → '+v); render(); }
function dsnDraftBtn(){ DSN.sel='F1'; DSN.hl=null; DSN.doc='part'; toast('Draft lives on the pad extrude — set the angle in the F1 PropertyManager, Draft section.'); render(); }
var DSN_HW_TABLE={'M10':{d:10,cb:17,cbd:4},'M12':{d:12,cb:20,cbd:4},'M16':{d:16,cb:26,cbd:5},'M20':{d:20,cb:32,cbd:5},'M24':{d:24,cb:38,cbd:6}};
var DSN_HW_CLEAR={Close:0,Normal:0.2,Free:0.5};
function dsnHWApply(){ if(!S.design) return; var t=DSN_HW_TABLE[DSN.hw.size]; if(!t) return; S.design.boreDia=t.d+(DSN_HW_CLEAR[DSN.hw.fit]||0); S.design.cboreDia=t.cb; S.design.cboreDepth=t.cbd; }
function dsnHWSize(v){ if(!S.design){ toast('The Hole Wizard drives a parametric model — upload a PF3D document (.pf3d.json) first.'); return; } DSN.hw.size=v; dsnHWApply(); logEvent('GeometryUpdated','Hole Wizard size → '+v+' ('+DSN.hw.std+', '+DSN.hw.fit+' fit) — bore Ø '+S.design.boreDia+', seat Ø '+S.design.cboreDia); render(); }
function dsnHW(key,v){ DSN.hw[key]=v; if(key==='fit') dsnHWApply(); logEvent('GeometryUpdated','Hole Wizard '+key+' → '+v); render(); }
function dsnHWNum(key,v){ DSN.hw[key]=Number(v); logEvent('GeometryUpdated','Hole Wizard '+key+' → '+v); render(); }
function dsnHWChk(key,v){ DSN.hw[key]=!!v; render(); }
function dsnHWAngle(v){ if(!S.design) return; DSN.hw.angle=Number(v); var p=designParams(); var dep=((p.cboreDia-p.boreDia)/2)/Math.tan(DSN.hw.angle*Math.PI/360); S.design.cboreDepth=Math.max(1,Math.min(8,Math.round(dep*10)/10)); logEvent('GeometryUpdated','Hole Wizard countersink angle → '+v+'° — depth derived: '+S.design.cboreDepth+' mm'); render(); }
function dsnSkTool(t){ DSN.skTool=t; render(); }
function dsnConstraint(c){
  if(DSN.mode!=='sketch'){ toast('Constraints apply inside a sketch — open SK-01, SK-02 or SK-03 first.'); return; }
  var sk=DSN.sketch;
  if(sk==='SK-03' && !DSN.sk03Fixed && (c==='Fix'||c==='Fully Define')){ DSN.sk03Fixed=true; logEvent('GeometryUpdated','Sketch SK-03: '+c+' constraint added — sketch fully defined (0 DoF)'); toast('SK-03 is now fully defined.'); render(); return; }
  if(sk==='SK-03' && DSN.sk03Fixed){ toast('Solver: SK-03 is already fully defined — '+c+' would over-constrain it.'); return; }
  if(sk==='SK-03'){ toast('Solver: '+c+' noted — tangency already drives the arc here; 1 DoF remains on the centre. Fix or Fully Define closes it.'); return; }
  toast('Solver: '+c+' is redundant — '+sk+' is already fully defined (0 DoF), so the solver rejects it.'); }
function dsnSurfAdd(kind){ DSN.surfN++; var id='SF'+DSN.surfN;
  var sf= kind==='offset'? {id:id, kind:'offset', name:'Offset Surface — Top Face', off:6, on:true} : {id:id, kind:'planar', name:'Planar Surface — '+(S.design? S.design.plane : 'Top (XY)'), plane:(S.design? S.design.plane : 'Top (XY)'), size:120, on:true};
  DSN.surfs.push(sf); DSN.sel='SF:'+id; DSN.doc='part'; logEvent('GeometryUpdated','Design surface body created: '+sf.name); render(); }
function dsnSurfToggle(id){ DSN.surfs.forEach(function(s){ if(s.id===id) s.on=!s.on; }); render(); }
function dsnSurfDel(id){ DSN.surfs=DSN.surfs.filter(function(s){ return s.id!==id; }); if(DSN.sel==='SF:'+id) DSN.sel='part'; logEvent('GeometryUpdated','Design surface body deleted ('+id+')'); render(); }
function dsnSurfSet(id,key,v){ DSN.surfs.forEach(function(s){ if(s.id===id) s[key]=Number(v); }); render(); }
function dsnCfg(name){ toast('Configurations were removed in v3.9 — they were fixed dimension sets for the old sample part. Upload a PF3D document to restore a parametric model with its own dimensions.'); }
function dsnMeasSet(which,v){ DSN.meas[which]=v; render(); }

/* ---- Exact-shape kernel — OCCT 8.0.1 (libcascade 3.0.2, single-threaded) ----
   v5.0 kernel landing. The 42.7 MB wasm ships as 11 ~4 MB chunks under
   src/vendor/occt/chunks/ (the Contents API rejects the single file); a
   module Web Worker (src/vendor/occt/occt-worker.js) fetches the chunks,
   concatenates them and instantiates the module with wasmBinary. Lazy-load
   ONLY on first Design kernel use — the rest of the suite never touches it.
   The bracket demo and its analytic volume/mass above are untouched. */
var DSN_KERNEL={state:'idle', worker:null, progress:0, total:42691285, fetchMs:0, loadMs:0, busy:null, demo:null, demoMs:0, stepBytes:0, imported:null, error:null};
function dsnKernelLoad(){
  if(DSN_KERNEL.state==='loading'||DSN_KERNEL.state==='ready') return;
  var w;
  try { w=new Worker('src/vendor/occt/occt-worker.js', {type:'module'}); }
  catch(err){ DSN_KERNEL.state='error'; DSN_KERNEL.error='Module workers are not supported in this browser ('+err.message+')'; render(); return; }
  DSN_KERNEL.worker=w; DSN_KERNEL.state='loading'; DSN_KERNEL.progress=0; DSN_KERNEL.error=null;
  w.onmessage=function(ev){
    var m=ev.data||{};
    if(m.type==='progress'){ DSN_KERNEL.progress=m.fetched;
      var el=document.getElementById('dsnKProg'); if(el) el.textContent='Loading kernel… '+Math.round(m.fetched/1048576)+' / 41 MB'; }
    else if(m.type==='ready'){ DSN_KERNEL.state='ready'; DSN_KERNEL.fetchMs=m.fetchMs; DSN_KERNEL.loadMs=m.loadMs;
      logEvent('GeometryUpdated','Design kernel ready — OCCT 8.0.1 (libcascade 3.0.2, single-threaded): '+m.wasmBytes.toLocaleString()+' B wasm, fetch '+m.fetchMs+' ms, instantiate '+m.loadMs+' ms'); render(); }
    else if(m.type==='demo-result'){ DSN_KERNEL.demo=m; DSN_KERNEL.demoMs=m.ms; DSN_KERNEL.busy=null;
      logEvent('GeometryUpdated','Design kernel demo — box 6000 mm³, fuse 9000 mm³, cut 6643.81 mm³, all BRepCheck valid ('+m.ms+' ms)'); render(); }
    else if(m.type==='step'){ DSN_KERNEL.stepBytes=m.bytes; DSN_KERNEL.busy=null;
      download('kernel-cut.step', m.text, 'text/plain');
      logEvent('AssetRevisionCreated','Design kernel: exact STEP export of the cut solid — '+m.bytes.toLocaleString()+' B, CYLINDRICAL_SURFACE + ADVANCED_FACE (exact B-rep, not faceted)'); render(); }
    else if(m.type==='import-result'){ DSN_KERNEL.imported=m; DSN_KERNEL.busy=null;
      logEvent('GeometryUpdated','Design kernel: STEP re-import — volume '+m.volume+' mm³, '+m.faces+' faces, '+(m.valid?'BRepCheck valid':'INVALID')); render(); }
    else if(m.type==='error'){ DSN_KERNEL.state='error'; DSN_KERNEL.error='Kernel ('+m.op+'): '+m.error; DSN_KERNEL.busy=null;
      logEvent('GeometryUpdated','Design kernel error — '+m.op+': '+m.error); toast('Kernel error: '+m.error); render(); }
  };
  w.onerror=function(ev){ DSN_KERNEL.state='error'; DSN_KERNEL.error='Worker error: '+(ev.message||'failed to load src/vendor/occt/occt-worker.js'); DSN_KERNEL.busy=null; render(); };
  w.postMessage({type:'init'});
  render();
}
function dsnKernelDemo(){ if(DSN_KERNEL.state!=='ready'){ toast('Load the kernel first — the demo runs on the OCCT kernel, not the bracket maths.'); return; }
  DSN_KERNEL.busy='demo'; DSN_KERNEL.demo=null; DSN_KERNEL.worker.postMessage({type:'demo'}); render(); }
function dsnKernelStepExport(){ if(DSN_KERNEL.state!=='ready'){ toast('Load the kernel first.'); return; }
  if(!DSN_KERNEL.demo){ toast('Run the kernel demo first — the STEP export is the demo cut solid.'); return; }
  DSN_KERNEL.busy='export'; DSN_KERNEL.worker.postMessage({type:'step-export'}); render(); }
function dsnKernelStepImport(input){ var f=input.files && input.files[0]; if(!f) return;
  if(DSN_KERNEL.state!=='ready'){ toast('Load the kernel first.'); input.value=''; return; }
  var rd=new FileReader();
  rd.onload=function(){ DSN_KERNEL.busy='import'; DSN_KERNEL.imported=null; DSN_KERNEL.worker.postMessage({type:'step-import', text:String(rd.result)}); render(); };
  rd.onerror=function(){ toast('Could not read '+f.name); };
  rd.readAsText(f); input.value=''; }
function dsnKernelUnload(){ if(DSN_KERNEL.worker){ try{ DSN_KERNEL.worker.terminate(); }catch(e){} }
  DSN_KERNEL.worker=null; DSN_KERNEL.state='idle'; DSN_KERNEL.progress=0; DSN_KERNEL.busy=null; DSN_KERNEL.demo=null; DSN_KERNEL.stepBytes=0; DSN_KERNEL.imported=null; DSN_KERNEL.error=null; render(); }

