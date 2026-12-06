var CADIC={
 extrude:ico('<path d="M5 21h14"/><path d="M6 21v-6h12v6"/><path d="M12 15V4M8.5 7.5 12 4l3.5 3.5"/>'),
 revolve:ico('<path d="M12 3v18" stroke-dasharray="3 3"/><path d="M12 5c4 1.5 6 4 6 7s-2 5.5-6 7"/>'),
 hole:ico('<circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/>'),
 chamfer:ico('<path d="M4 20h16V9l-5-5H4v16Z"/><path d="M15 4l5 5"/>'),
 pattern:ico('<circle cx="6.5" cy="6.5" r="2.3"/><circle cx="17.5" cy="6.5" r="2.3"/><circle cx="6.5" cy="17.5" r="2.3"/><circle cx="17.5" cy="17.5" r="2.3"/>'),
 sketch:ico('<path d="M4 20l1.2-4.2L16.6 4.4a2.05 2.05 0 0 1 2.9 0l.1.1a2.05 2.05 0 0 1 0 2.9L8.2 18.8 4 20Z"/><path d="m14.5 6.5 3 3"/>'),
 exit:ico('<path d="M4 12.5 9.5 18 20 6.5"/>'),
 section:ico('<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M12 5v14"/><path d="M4 5h8v14H4z" fill="currentColor" stroke="none" opacity=".4"/>'),
 mass:ico('<path d="M12 3 4 20h16L12 3Z"/><path d="M12 10v5M9.5 17.5h5"/>'),
 roll:ico('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
 eye:ico('<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>'),
 cube:ico('<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 20 7.5M12 12 4 7.5M12 12v9"/>'),
 plane:ico('<path d="M4 17 20 13V5L4 9v8Z"/><path d="M4 9l8 2 8-2"/>'),
 feat:ico('<path d="M5 20V9l7-5 7 5v11"/><path d="M5 20h14"/>'),
 tree:ico('<path d="M5 4v16M5 8h6M5 14h6"/><circle cx="15.5" cy="8" r="2"/><circle cx="15.5" cy="14" r="2"/>'),
 fillet:ico('<path d="M4 20V10a6 6 0 0 1 6-6h10"/><path d="M4 20h16"/>'),
 shell:ico('<path d="M4 8l8-4 8 4v8l-8 4-8-4V8Z"/><path d="M7.5 9.8 12 7.6l4.5 2.2v5L12 17l-4.5-2.2v-5Z"/>'),
 mirror:ico('<path d="M12 3v18" stroke-dasharray="3 3"/><path d="M8 8 4 12l4 4"/><path d="m16 8 4 4-4 4"/>'),
 sweep:ico('<path d="M4 19c6-1 4-8 9-9 3-.6 5 1 7 0"/><circle cx="6" cy="17" r="2.4"/>'),
 loft:ico('<circle cx="12" cy="6" r="3.4"/><path d="M8.6 6 6 18h12L15.4 6"/><circle cx="12" cy="18" r="6" stroke-dasharray="3 3"/>'),
 rib:ico('<path d="M4 20h16"/><path d="M7 20V8l9 12"/>'),
 cut:ico('<rect x="5" y="5" width="14" height="14" rx="1"/><path d="m9 9 6 6M15 9l-6 6"/>'),
 line:ico('<path d="M5 19 19 5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>'),
 cline:ico('<path d="M3 12h18" stroke-dasharray="7 3 2 3"/>'),
 rect:ico('<rect x="4" y="6" width="16" height="12"/>'),
 arc:ico('<path d="M5 19a10 10 0 0 1 14-8"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="11" r="1.6"/>'),
 slot:ico('<rect x="3" y="8" width="18" height="8" rx="4"/>'),
 spline:ico('<path d="M4 18c4-10 8 2 12-8"/><circle cx="4" cy="18" r="1.5"/><circle cx="20" cy="10" r="1.5"/>'),
 ellipse:ico('<ellipse cx="12" cy="12" rx="8.5" ry="5"/>'),
 point:ico('<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/>'),
 trim:ico('<path d="M5 5l14 14M19 5 5 19" opacity=".45"/><path d="M4 15h7"/>'),
 offset:ico('<rect x="4" y="4" width="12" height="12" rx="1"/><rect x="8" y="8" width="12" height="12" rx="1" stroke-dasharray="3 3"/>'),
 dim:ico('<path d="M4 17h16M4 17l3-3M4 17l3 3M20 17l-3-3M20 17l-3 3M7 12v7M17 12v7"/>'),
 cons:ico('<path d="M6 6h12M6 18h12"/><circle cx="12" cy="6" r="1.7" fill="currentColor"/><circle cx="12" cy="18" r="1.7" fill="currentColor"/>'),
 measure:ico('<path d="M3 17 17 3l4 4L7 21l-4-4Z"/><path d="m8 16 1.8 1.8M11 13l1.8 1.8M14 10l1.8 1.8"/>'),
 surf:ico('<path d="M4 16c5-7 11-7 16 0-5 3-11 3-16 0Z"/><path d="M4 16c5-2.5 11-2.5 16 0" stroke-dasharray="3 3"/>'),
 define:ico('<path d="M4 12.5 9.5 18 20 6.5"/><path d="M4 5h16" stroke-dasharray="3 3"/>')
};
VP_BUILD.design=function(vp){ var p=designParams(); if(!p) return; var parametric=!!S.design;
  p.flags={ bore:dsnOn(DSN_FEATS[1]), boss:dsnOn(DSN_FEATS[2]), holes:dsnOn(DSN_FEATS[3]), dome:dsnOn(DSN_FEATS[4]) };
  p.edgeBreak=(parametric && dsnOn(DSN_FEATS[5]))? (S.design.edgeBreak||0) : 0;
  var xf=function(kind){ var f=null; DSN.added.forEach(function(a){ if(a.kind===kind) f=a; }); return (f && dsnOn(f))? DSN.xp[f.id] : null; };
  var fx=xf('fillet'); p.filletR=fx? fx.r : 0;
  p.padRev=DSN.padRev; p.padMid=DSN.padMid; p.draftDeg=DSN.padDraftOn? DSN.padDraft : 0;
  p.csink=DSN.hw.type==='Countersink'; p.noCbore=DSN.hw.type==='Hole'; p.boreBlind=DSN.hw.end==='Blind'? DSN.hw.blind : 0;
  p.bossMid=DSN.bossMid; p.bossThru=DSN.cond.F3==='Through All'; p.bossDraftDeg=DSN.bossDraftOn? DSN.bossDraft : 0;
  if(!DSN.mergeF3) p.bossAltColor=0x9fb6c9;
  var cp=xf('circpat'); if(cp) p.bolt={dia:cp.bcDia, n:cp.n, holeDia:cp.dia};
  var ct=xf('cut'); if(ct) p.slot={w:ct.w, l:ct.l, x:ct.x, y:ct.y};
  if(xf('mirror')) p.mirrorDome=true;
  var sw=xf('sweep'); if(sw) p.bead={dia:sw.dia};
  var lf=xf('loft'); if(lf) p.stud={bd:lf.bd, td:lf.td, h:lf.h};
  var rb=xf('rib'); if(rb) p.rib={th:rb.th, h:rb.h, len:rb.len};
  var g=parametric? bracketGroup(p, 0xc9ced4) : new THREE.Group();
  if(DSN.display==='wire'){ g.traverse(function(o){ if(o.isMesh) o.material=new THREE.MeshBasicMaterial({color:0xc9ced4,wireframe:true}); }); }
  else if(DSN.display==='edges'){ g.traverse(function(o){ if(o.isMesh && o.geometry && o.geometry.type!=='SphereGeometry'){ try{ o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry,28), new THREE.LineBasicMaterial({color:0x2e3238}))); }catch(e){} } }); }
  if(DSN.section){ vp.renderer.localClippingEnabled=true; var cp=new THREE.Plane(new THREE.Vector3(0,0,-1),(p.t+p.bossH)/2);
    g.traverse(function(o){ if(o.isMesh){ o.material=o.material.clone(); o.material.clippingPlanes=[cp]; } }); }
  vp.scene.add(g);
  var topZd=(DSN.padMid? -p.t/2 : (DSN.padRev? -p.t : 0))+p.t;
  DSN.surfs.forEach(function(sf){ if(!sf.on) return; var sm=new THREE.MeshBasicMaterial({color:0x7fb4c7,transparent:true,opacity:.26,side:THREE.DoubleSide});
    var mesh;
    if(sf.kind==='offset'){ mesh=new THREE.Mesh(new THREE.PlaneGeometry(p.w,p.d), sm); mesh.position.z=topZd+sf.off; }
    else { mesh=new THREE.Mesh(new THREE.PlaneGeometry(sf.size,sf.size), sm);
      if(sf.plane.indexOf('Front')===0){ mesh.rotation.x=Math.PI/2; mesh.position.z=topZd/2; }
      else if(sf.plane.indexOf('Right')===0){ mesh.rotation.y=Math.PI/2; mesh.position.z=topZd/2; }
      else mesh.position.z=topZd; }
    vp.scene.add(mesh); });
  DSN.bodies.forEach(function(b){ if(!b.on) return; var grp=new THREE.Group();
    if(b.tris.length){ var bg=new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(b.tris,3)); bg.computeVertexNormals();
      var bmat=matStd(0x86a8c8,.45,.3); bmat.side=THREE.DoubleSide; var bmesh=new THREE.Mesh(bg,bmat);
      if(DSN.display==='wire'){ bmesh.material=new THREE.MeshBasicMaterial({color:0x86a8c8,wireframe:true,side:THREE.DoubleSide}); }
      else if(DSN.display==='edges' && b.nTris<=20000){ try{ bmesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(bg,28), new THREE.LineBasicMaterial({color:0x22303c}))); }catch(e){} }
      if(DSN.section){ vp.renderer.localClippingEnabled=true; bmesh.material=bmesh.material.clone(); bmesh.material.clippingPlanes=[new THREE.Plane(new THREE.Vector3(0,0,-1),(p.t+p.bossH)/2)]; }
      grp.add(bmesh); }
    if(b.wires && b.wires.length){ var wg=new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(b.wires,3)); grp.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({color:0xd8b28a}))); }
    var bs=(b.scale||100)/100; grp.scale.set(bs,bs,bs); vp.scene.add(grp); });
  vp.scene.add(new THREE.AxesHelper(64));
  if(DSN.planes && parametric){ var pl=new THREE.Mesh(new THREE.PlaneGeometry(p.w+56,p.d+56), new THREE.MeshBasicMaterial({color:0xff7a1a,transparent:true,opacity:.12,side:THREE.DoubleSide}));
    var pn=S.design.plane;
    if(pn.indexOf('Front')===0||pn.indexOf('Bore')===0) pl.rotation.x=Math.PI/2;
    else if(pn.indexOf('Right')===0) pl.rotation.y=Math.PI/2;
    else if(pn.indexOf('Boss')===0) pl.position.z=p.t+p.bossH;
    else if(pn.indexOf('Dome')===0) pl.position.z=p.t;
    else pl.position.z=p.t+p.bossH+2;
    vp.scene.add(pl); }
  var V={iso:[175,155,195],front:[0,-290,40],back:[0,290,40],top:[0,0,330],right:[290,0,40],left:[-290,0,40]}[DSN.view]||[175,155,195];
  vp.camera.position.set(V[0],V[1],V[2]); vp.controls.target.set(0,0,10); vp.controls.update(); };
function dsnTree(){
  var all=dsnAllFeats(), nBodies=(DSN.mergeF3?1:2)+DSN.bodies.length;
  var h='<div class="tree"><div class="troot">'+ico('<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 20 7.5M12 12 4 7.5M12 12v9"/>')+'<span>'+(S.model? esc(S.model.name.replace(/\.[^.]+$/,'')) : 'No model')+' ('+DSN.cfg+') <span class="mut" style="font-weight:400">· Part Studio</span></span></div>';
  h+='<div class="tgrp">Bodies</div>';
  h+='<button class="trow'+(DSN.sel==='part'?' on':'')+'" onclick="dsnSel(\'part\')"><span class="tic">'+CADIC.cube+'</span><span>Solid bodies</span><span class="st">'+nBodies+' bod'+(nBodies===1?'y':'ies')+'</span></button>';
  DSN.surfs.forEach(function(sf){ h+='<button class="trow'+(DSN.sel==='SF:'+sf.id?' on':'')+'" onclick="dsnSel(\'SF:'+sf.id+'\')"><span class="tic">'+CADIC.plane+'</span><span>'+sf.name+'</span><span class="vis">'+(sf.on?'shown':'hidden')+'</span></button>'; });
  DSN.bodies.forEach(function(b){ h+='<button class="trow'+(DSN.sel==='IB:'+b.id?' on':'')+'" onclick="dsnSel(\'IB:'+b.id+'\')"><span class="tic">'+CADIC.cube+'</span><span>'+esc(b.name)+'</span><span class="st">'+(b.nTris? b.nTris.toLocaleString()+' tris' : 'wireframe')+'</span><span class="vis">'+(b.on?'shown':'hidden')+'</span></button>'; });
  h+='<div class="tgrp">Origin — datum planes</div>';
  (S.design? ['Top (XY)','Front (XZ)','Right (YZ)','Boss face','Bore axis plane','Dome tangent'] : ['Top (XY)','Front (XZ)','Right (YZ)']).forEach(function(nm){ var act=!!S.design && S.design.plane===nm;
    h+='<button class="trow'+(DSN.sel==='PL:'+nm?' on':'')+'" onclick="dsnPlaneRow(\''+nm+'\')"><span class="tic">'+CADIC.plane+'</span><span>'+nm+'</span>'+(act?'<span class="act" title="Active sketch plane">●</span>':'')+'</button>'; });
  h+='<div class="tgrp">Feature tree — build order</div>';
  var shownSk={};
  all.forEach(function(f){
    if(f.sketch && !shownSk[f.sketch]){ shownSk[f.sketch]=1; var sk=DSN_SK[f.sketch];
      h+='<button class="trow'+(DSN.sel===f.sketch?' on':'')+'" onclick="dsnSel(\''+f.sketch+'\')"><span class="tic">'+CADIC.sketch+'</span><span>'+sk.name+'</span><span class="st">sketch</span></button>'; }
    var on=dsnOn(f);
    h+='<button class="trow'+(DSN.sel===f.id?' on':'')+(on?'':' sup')+'" onclick="dsnSel(\''+f.id+'\')"><span class="tic">'+CADIC.feat+'</span><span>'+f.id+' · '+f.name+'</span><span class="st">'+(DSN.suppr[f.id]?'suppressed':f.i>DSN.rollback?'rolled back':f.type)+'</span></button>'; });
  if(!all.length) h+='<div class="trow"><span class="mut">No features — upload a model</span></div>';
  h+='<div class="troll"><label>Rollback bar — model rebuilds without later features</label><input type="range" min="1" max="'+all.length+'" step="1" value="'+DSN.rollback+'" onchange="dsnRoll(this.value)"><div class="row" style="margin-top:5px"><button class="small" onclick="dsnRoll('+all.length+')">Roll to end</button><span class="tiny mut">'+dsnActiveCount()+' of '+all.length+' features in the model</span></div></div></div>';
  return h;
}
function dsnTool(icon,label,fn,on,dis){ return '<button class="tool'+(on?' on':'')+'" onclick="'+fn+'"'+(dis?' disabled':'')+'><span class="tic">'+icon+'</span><span>'+label+'</span></button>'; }
function dsnToolS(icon,label,fn,on,dis){ return '<button class="tool sm'+(on?' on':'')+'" onclick="'+fn+'"'+(dis?' disabled':'')+'><span class="tic">'+icon+'</span><span>'+label+'</span></button>'; }
function dsnGrp(label, inner){ return '<div class="rgrp"><div class="rgrow">'+inner+'</div><div class="rglabel">'+label+'</div></div>'; }
function dsnHasFeat(kind){ for(var i=0;i<DSN.added.length;i++) if(DSN.added[i].kind===kind) return DSN.added[i]; return null; }
function dsnRibbon(){
  var h='<div class="ribbon">';
  if(DSN.mode==='sketch'){
    h+='<div class="rtabs"><button class="on">Sketch</button><span class="tiny mut" style="margin-left:auto;align-self:center;padding-right:6px">Editing '+DSN.sketch+' on '+DSN_SK[DSN.sketch].plane+' · '+dsnDof(DSN.sketch)+'</span></div><div class="rtools">';
    var T=function(ic,lb){ return dsnToolS(ic,lb,'dsnSkTool(\''+lb+'\')',DSN.skTool===lb); };
    h+=dsnGrp('Entities', T(CADIC.point,'Select')+T(CADIC.line,'Line')+T(CADIC.cline,'Centreline')+T(CADIC.rect,'Rectangle')+T(CADIC.hole,'Circle')+T(CADIC.arc,'Arc')+T(ico('<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9L12 3Z"/>'),'Polygon')+T(CADIC.slot,'Slot')+T(CADIC.spline,'Spline')+T(CADIC.ellipse,'Ellipse')+T(CADIC.point,'Point')+T(ico('<path d="M5 5h14M12 5v13"/>'),'Text'))
      +dsnGrp('Modify', T(CADIC.trim,'Trim')+T(CADIC.line,'Extend')+T(CADIC.offset,'Offset')+T(CADIC.mirror,'Mirror')+T(CADIC.fillet,'Sketch fillet'))
      +dsnGrp('Dimension', dsnToolS(CADIC.dim,'Smart dimension','dsnSkTool(\'Smart dimension\')',DSN.skTool==='Smart dimension')+dsnToolS(CADIC.define,'Fully define','dsnConstraint(\'Fully Define\')'))
      +dsnGrp('Constraints', ['Coincident','Horizontal','Vertical','Parallel','Perpendicular','Tangent','Concentric','Equal','Symmetric','Midpoint','Fix'].map(function(c){ return dsnToolS(CADIC.cons,c,'dsnConstraint(\''+c+'\')'); }).join(''))
      +dsnGrp('Sketch', dsnToolS(CADIC.exit,'Exit sketch','dsnExitSketch()'));
    return h+'</div></div>';
  }
  var actTab=DSN.rtab;
  h+='<div class="rtabs">'+[['features','Features'],['sketch','Sketch'],['surfaces','Surfaces'],['evaluate','Evaluate'],['view','View']].map(function(t){ return '<button class="'+(actTab===t[0]?'on':'')+'" onclick="dsnTab(\''+t[0]+'\')">'+t[1]+'</button>'; }).join('')+'<span class="tiny mut" style="margin-left:auto;align-self:center;padding-right:6px">Part Studio — '+(S.model? esc(S.model.name):'No model loaded')+' · '+DSN.cfg+' configuration</span></div><div class="rtools">';
  if(actTab==='features'){
    var A=function(kind,ic,lb){ var f=dsnHasFeat(kind); return dsnToolS(ic,lb,'dsnAddFeat(\''+kind+'\')', f && DSN.sel===f.id, !S.design); };
    h+=dsnGrp('Boss / Base', dsnToolS(CADIC.extrude,'Extrude','dsnSel(\'F1\')',DSN.sel==='F1',!S.design)+dsnToolS(CADIC.revolve,'Revolve','dsnSel(\'F5\')',DSN.sel==='F5',!S.design)+A('sweep',CADIC.sweep,'Sweep')+A('loft',CADIC.loft,'Loft'))
      +dsnGrp('Cuts', A('cut',CADIC.cut,'Extruded cut')+dsnToolS(CADIC.hole,'Hole Wizard','dsnSel(\'F2\')',DSN.sel==='F2',!S.design))
      +dsnGrp('Dress-up', A('fillet',CADIC.fillet,'Fillet')+dsnToolS(CADIC.chamfer,'Chamfer','dsnSel(\'F6\')',DSN.sel==='F6',!S.design)+A('shell',CADIC.shell,'Shell')+dsnToolS(CADIC.extrude,'Draft','dsnDraftBtn()',DSN.hl==='padDraft')+A('rib',CADIC.rib,'Rib'))
      +dsnGrp('Patterns', dsnToolS(CADIC.pattern,'Linear pattern','dsnSel(\'F4\')',DSN.sel==='F4',!S.design)+A('circpat',CADIC.pattern,'Circular pattern')+A('mirror',CADIC.mirror,'Mirror'))
      +dsnGrp('Tree', dsnToolS(CADIC.roll,'Roll to end','dsnRoll('+dsnFeatCount()+')',false,DSN.rollback===dsnFeatCount())+dsnToolS(CADIC.eye,'Suppress','dsnSupprSel()',false,!dsnFeat(DSN.sel)));
  } else if(actTab==='sketch'){
    h+=dsnGrp('Sketches', Object.keys(DSN_SK).map(function(sk){ return dsnToolS(CADIC.sketch, sk, 'dsnEditSketch(\''+sk+'\')', false); }).join(''))
      +'<span class="small mut" style="align-self:center;padding:0 8px">Open a sketch and the ribbon switches to the full sketch toolbar — entities, modify, Smart Dimension and the constraint set — as in SolidWorks and Onshape. Sketch dimensions and constraints drive the features built from them.</span>';
  } else if(actTab==='surfaces'){
    h+=dsnGrp('Surfaces', dsnToolS(CADIC.surf,'Offset surface','dsnSurfAdd(\'offset\')')+dsnToolS(CADIC.plane,'Planar surface','dsnSurfAdd(\'planar\')'))
      +'<span class="small mut" style="align-self:center;padding:0 8px">'+(DSN.surfs.length? DSN.surfs.length+' surface bod'+(DSN.surfs.length===1?'y':'ies')+' in the tree — select one to set its offset / size, hide it or delete it.' : 'No surface bodies yet. Offset and planar surfaces appear in the tree under Bodies and render translucent in the graphics area.')+'</span>';
  } else if(actTab==='evaluate'){
    h+=dsnGrp('Evaluate', dsnToolS(CADIC.section,'Section view','dsnSection()',DSN.section)+dsnToolS(CADIC.mass,'Mass properties','dsnSel(\'part\')',DSN.sel==='part')+dsnToolS(CADIC.measure,'Measure','dsnSel(\'measure\')',DSN.sel==='measure')+dsnToolS(CADIC.tree,'Feature tree','dsnSel(\'F1\')'))
      +'<span class="small mut" style="align-self:center;padding:0 8px">Volume '+fmt(designVol()/1000,2)+' cm³ · Mass '+fmt(designVol()/1000*matById(proj().material).density,0)+' g in '+matById(proj().material).name+' · updates with the tree state</span>';
  } else {
    h+=dsnGrp('Standard views', [['iso','Iso'],['front','Front'],['back','Back'],['top','Top'],['left','Left'],['right','Right']].map(function(v){ return dsnToolS(CADIC.cube, v[1], 'dsnView(\''+v[0]+'\')', DSN.view===v[0]); }).join(''))
      +dsnGrp('Display', [['shaded','Shaded'],['edges','Shaded + edges'],['wire','Wireframe']].map(function(m){ return dsnToolS(CADIC.eye, m[1], 'dsnDisplay(\''+m[0]+'\')', DSN.display===m[0]); }).join(''))
      +dsnGrp('Reference', dsnToolS(CADIC.plane,'Datum planes','dsnPlanesT()',DSN.planes));
  }
  return h+'</div></div>';
}
function dsnGraphics(){
  var p=designParams();
  if(DSN.doc==='drawing'){ if(!S.design) return '<div style="padding:14px;overflow:auto;flex:1"><div class="card" style="max-width:760px"><h3>Drawing sheet</h3><p class="small mut">A drawing is generated from a parametric model. '+(modelLoaded()? 'The loaded model is a mesh — upload a PF3D document (.pf3d.json) to restore an editable parametric model and generate its drawing.' : 'No model loaded — upload a PF3D document (.pf3d.json) to restore an editable parametric model and generate its drawing.')+'</p><div class="row" style="margin-top:10px">'+modelUploadBtn()+'</div></div></div>';
    return '<div style="padding:14px;overflow:auto;flex:1"><div class="card" style="max-width:760px"><h3>Drawing sheet — generated from '+(S.model? esc(S.model.name) : 'the loaded model')+'</h3><p class="small mut">Front / top / section A–A views derive from the parametric model, so a dimension change redraws the sheet. Full drawing generation (tolerances, GD&T frames, title blocks) is a later phase of the brief.</p><dl class="kv" style="margin-top:8px"><dt>Sheet size</dt><dd>A3</dd><dt>Scale</dt><dd>1:1</dd><dt>Views</dt><dd>Front · Top · Section A–A</dd><dt>Key dims</dt><dd>'+p.w+' × '+p.d+' × '+(p.t+p.bossH)+' mm · bore Ø'+p.boreDia+' · boss Ø'+p.bossDia+'</dd></dl><div class="row" style="margin-top:10px"><button onclick="download(\'drawing-notes.txt\',\''+(S.model? esc(S.model.name) : 'Model')+' drawing notes\\nOverall: '+p.w+' x '+p.d+' x '+(p.t+p.bossH)+' mm\\nBore: Ø'+p.boreDia+' with Ø'+p.cboreDia+' x '+p.cboreDepth+' counterbore\\nCorner holes: 4 x Ø'+p.holeDia+'\\nMaterial: '+matById(proj().material).name+'\\nGenerated by PF3DDesign\',\'text/plain\')">Download drawing notes</button></div></div></div>'; }
  if(!S.design && !modelLoaded() && DSN.mode!=='sketch'){ return '<div style="padding:14px;overflow:auto;flex:1">'+modelEmptyState('PF3DDesign','design it')+'<p class="small mut" style="text-align:center;margin-top:10px">A PF3D document (.pf3d.json) restores an editable parametric model; STL, STEP, OBJ and the other formats arrive as imported bodies. The Import… button below is the second entry point.</p></div>'; }
  if(DSN.mode==='sketch'){ var sk=DSN_SK[DSN.sketch];
    var dofOkNow=sk.dofOk || (DSN.sketch==='SK-03' && DSN.sk03Fixed);
    return '<div class="sketchwrap"><div class="sketchbar"><span class="chip">'+sk.name+'</span><span class="chip">Plane: '+sk.plane+'</span><span class="chip '+(dofOkNow?'st-Tested':'st-Implemented')+'">'+dsnDof(DSN.sketch)+'</span><span class="chip">Tool: '+DSN.skTool+'</span><span style="margin-left:auto"><button class="primary small" onclick="dsnExitSketch()">✓ Exit sketch</button></span></div>'+dsnSketchSVG(DSN.sketch)+'<div class="vpstat">Sketch toolbar is in the ribbon above · click a dimension in the sketch to edit it in the PropertyManager</div></div>'; }
  return '<div class="vp cad-vp" data-vp="design"><div class="vptools"><button class="small" onclick="dsnView(\'iso\')">Iso</button><button class="small" onclick="dsnSection()">'+(DSN.section?'Section: on':'Section')+'</button><button class="small" onclick="dsnSel(\'part\')">Mass props</button></div>'
    +'<div class="viewcube"><div class="vc-t">View</div><div class="row"><button class="'+(DSN.view==='top'?'on':'')+'" onclick="dsnView(\'top\')">Top</button><button class="'+(DSN.view==='iso'?'on':'')+'" onclick="dsnView(\'iso\')">Iso</button></div><div class="row"><button class="'+(DSN.view==='front'?'on':'')+'" onclick="dsnView(\'front\')">Front</button><button class="'+(DSN.view==='right'?'on':'')+'" onclick="dsnView(\'right\')">Right</button></div></div>'
    +'<div class="vphint">Drag to orbit · right-drag pan · wheel zoom'+(DSN.section?' · section plane at Z = '+fmt((p.t+p.bossH)/2,1)+' mm':'')+'</div><div class="vpstat">'+DSN.view+' · '+(DSN.display==='edges'?'shaded + edges':DSN.display)+' · '+dsnActiveCount()+'/'+dsnFeatCount()+' features</div></div>';
}
function dsnSketchSVG(sk){
  var p=designParams();
  if(sk==='SK-02'){ var cx=340, cy=225, R=118;
    return '<svg viewBox="0 0 680 470" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sketch SK-02, boss profile">'
    +'<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="rgba(201,206,212,.06)" stroke="#c9ced4" stroke-width="1.6"/>'
    +'<line x1="'+(cx-152)+'" y1="'+cy+'" x2="'+(cx+152)+'" y2="'+cy+'" stroke="#555c66" stroke-dasharray="10 4 2 4"/><line x1="'+cx+'" y1="'+(cy-152)+'" x2="'+cx+'" y2="'+(cy+152)+'" stroke="#555c66" stroke-dasharray="10 4 2 4"/>'
    +'<circle cx="'+cx+'" cy="'+cy+'" r="3" fill="#ff8f3d"/>'
    +'<g class="skdim" onclick="dsnDim(\'F3\',\'bossDia\')"><line x1="'+(cx-R)+'" y1="'+(cy+172)+'" x2="'+(cx+R)+'" y2="'+(cy+172)+'" stroke="#ff8f3d"/><line x1="'+(cx-R)+'" y1="'+(cy+164)+'" x2="'+(cx-R)+'" y2="'+(cy+180)+'" stroke="#ff8f3d"/><line x1="'+(cx+R)+'" y1="'+(cy+164)+'" x2="'+(cx+R)+'" y2="'+(cy+180)+'" stroke="#ff8f3d"/><text x="'+cx+'" y="'+(cy+196)+'" fill="#ffb03a" font-size="14" text-anchor="middle" font-family="ui-monospace,monospace">Ø '+p.bossDia+' — boss diameter (driving)</text></g>'
    +'<text x="'+(cx+12)+'" y="'+(cy-10)+'" fill="#8b929c" font-size="11.5">centre coincident with the bore axis</text></svg>'; }
  if(sk==='SK-03'){ var cx2=340, by=336, R2=p.domeR*9;
    return '<svg viewBox="0 0 680 470" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sketch SK-03, dome profile">'
    +'<line x1="60" y1="'+by+'" x2="620" y2="'+by+'" stroke="#c9ced4" stroke-width="1.6"/>'
    +'<line x1="60" y1="'+by+'" x2="620" y2="'+by+'" stroke="#555c66" stroke-dasharray="2 6" transform="translate(0 10)"/>'
    +'<path d="M '+(cx2-R2)+' '+by+' A '+R2+' '+R2+' 0 0 1 '+(cx2+R2)+' '+by+'" fill="rgba(255,143,61,.1)" stroke="#ff8f3d" stroke-width="1.8"/>'
    +'<line x1="'+cx2+'" y1="'+(by-R2-34)+'" x2="'+cx2+'" y2="'+(by+26)+'" stroke="#555c66" stroke-dasharray="10 4 2 4"/>'
    +'<g class="skdim" onclick="dsnDim(\'F5\',\'domeR\')"><line x1="'+cx2+'" y1="'+by+'" x2="'+(cx2+R2*0.707)+'" y2="'+(by-R2*0.707)+'" stroke="#ff8f3d"/><text x="'+(cx2+R2*0.707+10)+'" y="'+(by-R2*0.707)+'" fill="#ffb03a" font-size="14" font-family="ui-monospace,monospace">R '+p.domeR+' (driving)</text></g>'
    +'<circle cx="'+cx2+'" cy="'+by+'" r="3" fill="#ff8f3d"/>'
    +'<text x="70" y="'+(by+30)+'" fill="#8b929c" font-size="11.5">plate top line — arc is tangent here</text>'
    +(DSN.sk03Fixed? '<text x="70" y="60" fill="#3fce7c" font-size="12.5">Fully defined — the Fix constraint on the arc centre closed the last degree of freedom.</text>' : '<text x="70" y="60" fill="#ffb03a" font-size="12.5">1 DoF remains — the arc centre is tangent-driven but not dimensioned, so the sketch stays flagged.</text>')+'</svg>'; }
  var W=680,H=470,padL=88,padT=66,padB=80,padR=92;
  var s=Math.min((W-padL-padR)/p.w,(H-padT-padB)/p.d);
  var pw=p.w*s, ph=p.d*s, ox=padL+(W-padL-padR-pw)/2, oy=padT+(H-padT-padB-ph)/2;
  var cx=ox+pw/2, cy=oy+ph/2, ins=p.holeInset*s;
  var holeR=Math.max(3,p.holeDia/2*s), boreR=p.boreDia/2*s, cbR=p.cboreDia/2*s;
  var pts=[[ox+ins,oy+ins],[ox+pw-ins,oy+ins],[ox+ins,oy+ph-ins],[ox+pw-ins,oy+ph-ins]];
  var h='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sketch SK-01, base profile">';
  h+='<rect x="'+ox+'" y="'+oy+'" width="'+pw+'" height="'+ph+'" fill="rgba(201,206,212,.06)" stroke="#c9ced4" stroke-width="1.6"/>';
  h+='<line x1="'+(ox-16)+'" y1="'+cy+'" x2="'+(ox+pw+16)+'" y2="'+cy+'" stroke="#555c66" stroke-dasharray="10 4 2 4"/><line x1="'+cx+'" y1="'+(oy-16)+'" x2="'+cx+'" y2="'+(oy+ph+16)+'" stroke="#555c66" stroke-dasharray="10 4 2 4"/>';
  h+='<circle cx="'+cx+'" cy="'+cy+'" r="'+cbR+'" fill="none" stroke="#7fb4c7" stroke-dasharray="4 3"/>';
  h+='<circle cx="'+cx+'" cy="'+cy+'" r="'+boreR+'" fill="rgba(10,11,13,.55)" stroke="#c9ced4" stroke-width="1.4"/>';
  pts.forEach(function(pt){ h+='<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="'+holeR+'" fill="rgba(10,11,13,.55)" stroke="#c9ced4" stroke-width="1.3"/><path d="M '+(pt[0]-5)+' '+pt[1]+' h10 M '+pt[0]+' '+(pt[1]-5)+' v10" stroke="#555c66" fill="none"/>'; });
  [[ox,oy],[ox+pw,oy],[ox,oy+ph],[ox+pw,oy+ph]].forEach(function(pt){ h+='<rect x="'+(pt[0]-3.5)+'" y="'+(pt[1]-3.5)+'" width="7" height="7" fill="#3fce7c"/>'; });
  var wy=oy+ph+34;
  h+='<g class="skdim" onclick="dsnDim(\'F1\',\'w\')"><line x1="'+ox+'" y1="'+wy+'" x2="'+(ox+pw)+'" y2="'+wy+'" stroke="#ff8f3d"/><line x1="'+ox+'" y1="'+(wy-6)+'" x2="'+ox+'" y2="'+(wy+6)+'" stroke="#ff8f3d"/><line x1="'+(ox+pw)+'" y1="'+(wy-6)+'" x2="'+(ox+pw)+'" y2="'+(wy+6)+'" stroke="#ff8f3d"/><text x="'+cx+'" y="'+(wy+19)+'" fill="#ffb03a" font-size="13.5" text-anchor="middle" font-family="ui-monospace,monospace">'+p.w+' — plate width</text></g>';
  var dx=ox+pw+36;
  h+='<g class="skdim" onclick="dsnDim(\'F1\',\'d\')"><line x1="'+dx+'" y1="'+oy+'" x2="'+dx+'" y2="'+(oy+ph)+'" stroke="#ff8f3d"/><line x1="'+(dx-6)+'" y1="'+oy+'" x2="'+(dx+6)+'" y2="'+oy+'" stroke="#ff8f3d"/><line x1="'+(dx-6)+'" y1="'+(oy+ph)+'" x2="'+(dx+6)+'" y2="'+(oy+ph)+'" stroke="#ff8f3d"/><text x="'+(dx+17)+'" y="'+cy+'" fill="#ffb03a" font-size="13.5" text-anchor="middle" font-family="ui-monospace,monospace" transform="rotate(90 '+(dx+17)+' '+cy+')">'+p.d+' — plate depth</text></g>';
  var ne=pts[1];
  h+='<g class="skdim" onclick="dsnDim(\'F4\',\'holeDia\')"><line x1="'+ne[0]+'" y1="'+ne[1]+'" x2="'+(ne[0]+54)+'" y2="'+(ne[1]-38)+'" stroke="#7fb4c7"/><text x="'+(ne[0]+58)+'" y="'+(ne[1]-40)+'" fill="#cfe6ee" font-size="12.5" font-family="ui-monospace,monospace">Ø'+p.holeDia+' ×4</text></g>';
  h+='<g class="skdim" onclick="dsnDim(\'F2\',\'boreDia\')"><line x1="'+cx+'" y1="'+(cy+boreR)+'" x2="'+(cx-72)+'" y2="'+(cy+62)+'" stroke="#7fb4c7"/><text x="'+(cx-76)+'" y="'+(cy+78)+'" fill="#cfe6ee" font-size="12.5" text-anchor="end" font-family="ui-monospace,monospace">Ø'+p.boreDia+' bore · Ø'+p.cboreDia+' cbore</text></g>';
  h+='<g class="skdim" onclick="dsnDim(\'F4\',\'holeInset\')"><line x1="'+ox+'" y1="'+(oy-18)+'" x2="'+(ox+ins)+'" y2="'+(oy-18)+'" stroke="#ff8f3d"/><line x1="'+ox+'" y1="'+(oy-23)+'" x2="'+ox+'" y2="'+(oy-13)+'" stroke="#ff8f3d"/><line x1="'+(ox+ins)+'" y1="'+(oy-23)+'" x2="'+(ox+ins)+'" y2="'+(oy-13)+'" stroke="#ff8f3d"/><text x="'+(ox+ins/2)+'" y="'+(oy-25)+'" fill="#ffb03a" font-size="11.5" text-anchor="middle" font-family="ui-monospace,monospace">'+p.holeInset+' inset</text></g>';
  return h+'</svg>';
}
function dsnSec(t,b){ return '<div class="pmsec"><h5>'+t+'</h5>'+b+'</div>'; }
function dsnField(label,key,min,max,step){
  var v=S.design? S.design[key] : 0;
  return '<div class="pmfield'+(DSN.hl===key?' hl':'')+'"><label>'+label+'</label><div class="pmin"><input type="number" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" onchange="designSet(\''+key+'\',this.value)"><span>mm</span></div><input type="range" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" oninput="designSet(\''+key+'\',this.value)"></div>';
}
function dsnChk(label, expr, on){ return '<label class="pmcheck"><input type="checkbox" '+(on?'checked':'')+' onchange="'+expr+'"> '+label+'</label>'; }
function dsnSelField(label, options, cur, onchange){ return '<div class="pmfield"><label>'+label+'</label><select onchange="'+onchange+'">'+options.map(function(o){ return '<option'+(o===cur?' selected':'')+'>'+o+'</option>'; }).join('')+'</select></div>'; }
function dsnCondSel(fid){ return dsnSelField('End condition', ['Blind','Through All','Up To Next','Up To Surface','Offset From Surface','Mid Plane'], DSN.cond[fid], 'dsnCond(\''+fid+'\',this.value)'); }
function dsnNField(label,key,min,max,step,unit){
  var v=DSN[key];
  return '<div class="pmfield"><label>'+label+'</label><div class="pmin"><input type="number" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" onchange="dsnOptNum(\''+key+'\',this.value)"><span>'+(unit||'mm')+'</span></div><input type="range" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" oninput="dsnOptNum(\''+key+'\',this.value)"></div>';
}
function dsnXField(id,label,key,min,max,step){
  var v=(DSN.xp[id]||{})[key];
  return '<div class="pmfield"><label>'+label+'</label><div class="pmin"><input type="number" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" onchange="dsnXSet(\''+id+'\',\''+key+'\',this.value)"><span>mm</span></div><input type="range" min="'+min+'" max="'+max+'" step="'+(step||1)+'" value="'+v+'" oninput="dsnXSet(\''+id+'\',\''+key+'\',this.value)"></div>';
}
function dsnXPM(f){ var id=f.id, x=DSN.xp[id]||{}, b='';
  if(f.kind==='fillet') b=dsnXField(id,'Fillet radius','r',0.5,6,0.5)+'<p class="tiny mut">Constant radius, rolling ball — applied to the plate edges.</p>';
  else if(f.kind==='shell') b=dsnXField(id,'Wall thickness','wall',1,4,0.5)+'<p class="tiny mut">Top face is the opening face. Mass properties and volume account for the hollow; the preview keeps the outer solid, as a shell preview does until the feature is committed in the full kernel.</p>';
  else if(f.kind==='circpat') b=dsnXField(id,'Bolt circle Ø','bcDia',40,110)+dsnXField(id,'Hole Ø','dia',3,12,0.5)+'<div class="pmfield"><label>Instances</label><div class="pmin"><input type="number" min="3" max="12" step="1" value="'+x.n+'" onchange="dsnXSet(\''+id+'\',\'n\',this.value)"><span>×</span></div></div><p class="tiny mut">Equal spacing about the bore axis, first hole at 30°.</p>';
  else if(f.kind==='mirror') b='<p class="small" style="color:var(--ink2)">Mirror plane: <b>Right (YZ)</b> — the F5 dome is mirrored to the opposite corner of the plate. Suppress or roll back to remove the mirrored copy.</p>';
  else if(f.kind==='sweep') b=dsnXField(id,'Profile Ø (SK-02 circle)','dia',3,12,0.5)+'<p class="tiny mut">Profile swept along the front plate edge, tangent to the top face.</p>';
  else if(f.kind==='loft') b=dsnXField(id,'Base Ø','bd',10,30)+dsnXField(id,'Top Ø','td',6,24)+dsnXField(id,'Height','h',6,30)+'<p class="tiny mut">Loft between the base and top circles, ruled (straight) sides, on the corner opposite the dome.</p>';
  else if(f.kind==='rib') b=dsnXField(id,'Thickness','th',1.5,6,0.5)+dsnXField(id,'Height','h',6,20)+dsnXField(id,'Length','len',40,110)+'<p class="tiny mut">Rib stands on the top face, running along X toward the back edge.</p>';
  else if(f.kind==='cut') b=dsnXField(id,'Slot width (X)','w',16,60)+dsnXField(id,'Slot length (Y)','l',8,30)+dsnXField(id,'Centre X offset','x',-30,30)+dsnXField(id,'Centre Y offset','y',-30,30)+'<p class="tiny mut">End condition: Through All. The preview shows the true opening — keep the slot clear of the bore and corner holes.</p>';
  return dsnSec(f.type+' parameters', b);
}
function dsnPoint(name){ if(S.design){ var p=designParams(), ins=p.holeInset, topZ=p.t+(dsnOn(DSN_FEATS[2])?p.bossH:0);
    var pts={ 'NE hole centre':[p.w/2-ins,p.d/2-ins,p.t], 'SW hole centre':[-p.w/2+ins,-p.d/2+ins,p.t], 'NW hole centre':[-p.w/2+ins,p.d/2-ins,p.t], 'SE hole centre':[p.w/2-ins,-p.d/2+ins,p.t],
      'Bore centre (top)':[0,0,p.t], 'Boss top centre':[0,0,topZ], 'Dome centre':[-p.w/2+26,-p.d/2+22,p.t], 'Plate corner (NE top)':[p.w/2,p.d/2,p.t], 'Origin':[0,0,0] };
    if(pts[name]) return pts[name]; }
  if(S.model){ var mn=S.model.mn, mx=S.model.mx, cx=(mn[0]+mx[0])/2, cy=(mn[1]+mx[1])/2;
    var mp={ 'BBox corner (NE top)':[mx[0],mx[1],mx[2]], 'BBox corner (NW top)':[mn[0],mx[1],mx[2]], 'BBox corner (SE top)':[mx[0],mn[1],mx[2]], 'BBox corner (SW top)':[mn[0],mn[1],mx[2]], 'BBox centre (top)':[cx,cy,mx[2]], 'Centroid':[cx,cy,(mn[2]+mx[2])/2], 'Origin':[0,0,0] };
    return mp[name]||[0,0,0]; }
  return [0,0,0]; }
function dsnKernelSec(){
  var k=DSN_KERNEL, b='';
  if(k.state==='idle') b+='<p class="small mut">Not loaded — the kernel loads lazily, only when you use it. Nothing is downloaded until you press Load kernel, and the rest of the suite never touches it.</p>';
  else if(k.state==='loading') b+='<p class="small" id="dsnKProg">Loading kernel… '+Math.round(k.progress/1048576)+' / 41 MB</p><p class="tiny mut">Fetching the 11 wasm chunks, then compiling. First load only — then cached.</p>';
  else if(k.state==='ready') b+='<p class="small ok">Ready — OCCT 8.0.1 · libcascade 3.0.2 · single-threaded WASM · 42,691,285 B · fetch '+k.fetchMs+' ms · instantiate '+k.loadMs+' ms</p>';
  else if(k.state==='error') b+='<p class="small warn">Kernel failed to load: '+esc(k.error||'unknown error')+'</p><p class="tiny mut">The bracket demo above still works — it does not use the kernel. Reload the page and try Load kernel again.</p>';
  b+='<div class="row" style="margin-top:8px">'
    +'<button class="primary small" onclick="dsnKernelLoad()"'+(k.state==='loading'||k.state==='ready'?' disabled':'')+'>Load kernel</button>'
    +'<button class="small" onclick="dsnKernelDemo()"'+(k.state!=='ready'||k.busy?' disabled':'')+'>'+(k.busy==='demo'?'Running demo…':'Run box · fuse · cut demo')+'</button>'
    +'<button class="small" onclick="dsnKernelStepExport()"'+(k.state!=='ready'||!k.demo||k.busy?' disabled':'')+'>'+(k.busy==='export'?'Exporting…':'Export exact STEP')+'</button>'
    +'<label class="small" style="display:inline-flex;align-items:center;padding:4px 10px;border:1px solid var(--line2);border-radius:6px;cursor:pointer;color:var(--ink2)">Import STEP…<input type="file" accept=".step,.stp" style="display:none" onchange="dsnKernelStepImport(this)"'+(k.state!=='ready'||k.busy?' disabled':'')+'></label>'
    +(k.state!=='idle'? '<button class="small" onclick="dsnKernelUnload()">Unload kernel</button>':'')
    +'</div>';
  if(k.demo){ var d=k.demo;
    b+='<p class="small" style="margin:10px 0 2px"><b>Kernel demo — exact volumes (spike numbers, re-run live)</b></p>'+kv([['Box 10 × 20 × 30', d.box.volume+' mm³ · '+d.box.faces+' faces · '+d.box.edges+' edges · '+(d.box.valid?'valid':'INVALID')+' (expected 6000)'],['Fuse + box @ x=5', d.fused.volume+' mm³ · '+d.fused.faces+' faces · '+(d.fused.valid?'valid':'INVALID')+' (expected 9000)'],['Cut — cylinder r=5 h=40', d.cut.volume+' mm³ · '+d.cut.faces+' faces · '+d.cut.edges+' edges · '+(d.cut.valid?'valid':'INVALID')+' (expected 6643.81)'],['Demo time', k.demoMs+' ms']])
      +'<p class="tiny mut">Volumes are computed by the kernel (BRepGProp), not the bracket maths — the same operations the spike proved, now running in the app.</p>'; }
  if(k.stepBytes) b+='<p class="small" style="margin-top:8px">Exact STEP exported — '+k.stepBytes.toLocaleString()+' B, CYLINDRICAL_SURFACE + ADVANCED_FACE (exact B-rep, not the faceted export the old STEP button wrote).</p>';
  if(k.imported){ var im=k.imported;
    b+='<p class="small" style="margin:10px 0 2px"><b>STEP re-import — round-trip check</b></p>'+kv([['Volume', im.volume+' mm³ (cut solid: 6643.81)'],['Faces', im.faces],['Edges', im.edges],['BRepCheck', im.valid?'Valid':'INVALID']])
      +'<p class="tiny mut">A matching volume means the STEP file round-tripped as exact geometry — import it back and compare, or open it in another CAD tool.</p>'; }
  b+='<p class="tiny mut" style="margin-top:8px">First load downloads the full 42.7 MB wasm — GitHub Pages serves the chunks uncompressed — plus a few seconds to compile. Sketcher, constraint solver, drawings and assemblies are later work on top of this kernel; the bracket demo and its analytic volume above are unchanged.</p>';
  return dsnSec('Exact-shape kernel — OCCT 8.0.1', b);
}
function dsnPM(){
  var p=designParams(), sel=DSN.sel, h='', f=dsnFeat(sel);
  if(!S.design && !modelLoaded()) return '<h3>PropertyManager</h3><p class="small mut">No model loaded — upload a model to design it. A PF3D document (.pf3d.json) restores an editable parametric model; other formats arrive as imported bodies you can select in the tree.</p><div class="row">'+modelUploadBtn('small')+'</div>'+dsnKernelSec();
  if(!p) p={w:0,d:0,t:0,holeDia:0,boreDia:0,cboreDia:0,cboreDepth:0,bossDia:0,bossH:0,domeR:0,holeInset:0};
  if(f){ h+='<h3>PropertyManager — '+f.id+'</h3>';
    h+=dsnSec(f.name+' · '+f.type, '<p class="small" style="color:var(--ink2)">'+f.desc+'</p>'
      + kv([['State', DSN.suppr[f.id]?'<span class="warn">Suppressed (manual)</span>': f.i>DSN.rollback? '<span class="warn">Suppressed (rollback bar)</span>' : '<span class="ok">Regenerated</span>'],['Based on', f.sketch? f.sketch+' · on '+DSN_SK[f.sketch].plane : '— (direct feature, no sketch)'],['Tree position', f.i+' of '+dsnFeatCount()]])
      + '<div class="row" style="margin-top:9px">'
      + (f.sketch? '<button class="small" onclick="dsnEditSketch(\''+f.sketch+'\')">Edit sketch</button>':'')
      + '<button class="small" onclick="dsnSuppr(\''+f.id+'\')">'+(DSN.suppr[f.id]?'Unsuppress':'Suppress')+' feature</button>'
      + (f.i<DSN.rollback? '<button class="small" onclick="dsnRoll('+f.i+')">Roll back to here</button>' : (f.i===DSN.rollback&&DSN.rollback<dsnFeatCount()? '<button class="small" onclick="dsnRoll(dsnFeatCount())">Roll to end</button>':''))
      + '</div>');
    if(sel==='F1') h+=dsnSec('Extrude — Direction 1', dsnCondSel('F1')+dsnField('Depth','t',4,20)
        +dsnChk('Reverse direction','dsnOpt(\'padRev\',this.checked)',DSN.padRev)
        +dsnChk('Mid Plane','dsnOpt(\'padMid\',this.checked)',DSN.padMid)
        +((DSN.cond.F1==='Up To Next'||DSN.cond.F1==='Up To Surface'||DSN.cond.F1==='Offset From Surface')? '<p class="tiny mut">That end condition is stored on the feature; Blind, Through All and Mid Plane drive the preview geometry in this build.</p>':''))
      +dsnSec('Extrude — Profile (SK-01)', dsnField('Plate width','w',60,200)+dsnField('Plate depth','d',50,140))
      +dsnSec('Draft', dsnChk('Draft on/off','dsnOpt(\'padDraftOn\',this.checked)',DSN.padDraftOn)+dsnNField('Draft angle','padDraft',0.5,6,0.25,'°')+'<p class="tiny mut">Draft tapers the pad faces toward the top — visible in the preview and in the volume.</p>');
    else if(sel==='F2'){ var hw=DSN.hw;
      h+=dsnSec('Hole Wizard — Type & standard',
        dsnSelField('Hole type', ['Counterbore','Countersink','Hole'], hw.type, 'dsnHW(\'type\',this.value)')
        +dsnSelField('Standard', ['ISO Metric','ANSI Metric','ANSI Inch'], hw.std, 'dsnHW(\'std\',this.value)')
        +dsnSelField('Size', ['M10','M12','M16','M20','M24'], hw.size, 'dsnHWSize(this.value)')
        +dsnSelField('Fit', ['Close','Normal','Free'], hw.fit, 'dsnHW(\'fit\',this.value)')
        +'<p class="tiny mut">Picking a size sets the bore and '+(hw.type==='Countersink'?'countersink':hw.type==='Hole'?'—':'counterbore')+' dimensions from the standard table; fit adds the standard clearance to the drill size.</p>')
      +dsnSec('Hole Wizard — End condition',
        dsnSelField('End condition', ['Through All','Blind'], hw.end, 'dsnHW(\'end\',this.value)')
        +(hw.end==='Blind'? '<div class="pmfield"><label>Blind depth</label><div class="pmin"><input type="number" min="3" max="19" step="0.5" value="'+hw.blind+'" onchange="dsnHWNum(\'blind\',this.value)"><span>mm</span></div></div>':'')
        +(hw.type==='Countersink'? '<div class="pmfield"><label>Countersink angle (included)</label><div class="pmin"><input type="number" min="60" max="120" step="2" value="'+hw.angle+'" onchange="dsnHWAngle(this.value)"><span>°</span></div></div><p class="tiny mut">Depth is derived from the diameters and the angle, as the Wizard does.</p>':'')
        +dsnChk('Cosmetic thread','dsnHWChk(\'thread\',this.checked)',hw.thread)
        +(hw.thread? '<p class="tiny mut">Cosmetic thread '+hw.size+' × 1.5 — carried into the drawing, not modelled as a helix.</p>':''))
      +dsnSec('Sizes (mm) — from the Wizard', dsnField('Bore Ø','boreDia',10,34)+(hw.type!=='Hole'? dsnField(hw.type==='Countersink'?'Countersink Ø':'Counterbore Ø','cboreDia',20,48)+dsnField(hw.type==='Countersink'?'Countersink depth':'Counterbore depth','cboreDepth',1,8,0.5):'<p class="tiny mut">Straight hole — no counterbore or countersink.</p>'));
    }
    else if(sel==='F3') h+=dsnSec('Extrude — Direction 1', dsnCondSel('F3')+dsnField('Depth (boss height)','bossH',6,26)
        +dsnChk('Mid Plane','dsnOpt(\'bossMid\',this.checked)',DSN.bossMid)
        +(DSN.cond.F3==='Through All'? '<p class="tiny mut">Through All: the boss continues through the plate to the bottom face.</p>':'')
        +((DSN.cond.F3==='Up To Next'||DSN.cond.F3==='Up To Surface'||DSN.cond.F3==='Offset From Surface')? '<p class="tiny mut">That end condition is stored on the feature; Blind, Through All and Mid Plane drive the preview geometry in this build.</p>':''))
      +dsnSec('Extrude — Profile (SK-02)', dsnField('Boss Ø','bossDia',24,54))
      +dsnSec('Draft', dsnChk('Draft on/off','dsnOpt(\'bossDraftOn\',this.checked)',DSN.bossDraftOn)+dsnNField('Draft angle','bossDraft',0.5,5,0.25,'°'))
      +dsnSec('Merge result', dsnChk('Merge result','dsnOpt(\'mergeF3\',this.checked)',DSN.mergeF3)+'<p class="tiny mut">'+(DSN.mergeF3? 'Merged into the pad — one solid body.' : 'Not merged — the boss is a <b>separate solid body</b> (shown in a second body colour; the tree counts 2 solid bodies).')+'</p>');
    else if(sel==='F4') h+=dsnSec('Pattern parameters', dsnField('Hole Ø','holeDia',4,14,0.5)+dsnField('Inset from edges','holeInset',8,30,0.5)+'<p class="tiny mut">Pitch is derived from width, depth and inset: '+(p.w-2*p.holeInset)+' × '+(p.d-2*p.holeInset)+' mm between hole centres.</p>');
    else if(sel==='F5') h+=dsnSec('Revolve parameters', dsnField('Dome radius','domeR',6,20,0.5));
    else if(sel==='F6') h+=dsnSec('Chamfer parameters', dsnField('Edge break distance','edgeBreak',0.2,1.5,0.1)+'<p class="tiny mut">Equal-distance chamfer on the plate edges — applied as the pad extrusion bevel in this build.</p>');
    else if(f.kind) h+=dsnXPM(f);
  }
  else if(DSN_SK[sel]){ var sk=DSN_SK[sel];
    h+='<h3>PropertyManager — Sketch</h3>';
    h+=dsnSec(sk.name, kv([['Plane',sk.plane],['Entities',sk.ents],['Solver status',dsnDof(sel)]])
      + '<p class="small" style="color:var(--ink2);margin:8px 0 3px"><b>Constraints</b></p>'+dsnCons(sel).map(function(c){ return '<p class="small mut" style="margin:2px 0">• '+c+'</p>'; }).join('')
      + '<div class="row" style="margin-top:9px"><button class="primary small" onclick="dsnEditSketch(\''+sel+'\')">Edit sketch</button><button class="small" onclick="dsnPlaneRow(\''+sk.plane+'\')">Select its plane</button></div>');
    if(sel==='SK-01') h+=dsnSec('Driving dimensions', dsnField('Plate width','w',60,200)+dsnField('Plate depth','d',50,140)+dsnField('Corner hole Ø','holeDia',4,14,0.5)+dsnField('Bore Ø','boreDia',10,34)+dsnField('Hole inset','holeInset',8,30,0.5));
    if(sel==='SK-02') h+=dsnSec('Driving dimensions', dsnField('Boss Ø','bossDia',24,54));
    if(sel==='SK-03') h+=dsnSec('Driving dimensions', dsnField('Dome radius','domeR',6,20,0.5)+(DSN.sk03Fixed? '<p class="small ok">Fully defined — the Fix constraint you added closed the last degree of freedom.</p>' : '<p class="small warn">1 DoF remains: the arc centre is tangent-driven but not dimensioned — flagged, never silently accepted. Open the sketch and apply Fix (or Fully Define) from the Constraints group to close it.</p>'));
  }
  else if(sel.indexOf('PL:')===0){ var nm=sel.slice(3);
    var info={'Top (XY)':['0, 0, 0','+Z','Origin base datum'],'Front (XZ)':['0, 0, 0','−Y','Origin base datum'],'Right (YZ)':['0, 0, 0','+X','Origin base datum'],'Boss face':['0, 0, '+(p.t+p.bossH),'+Z','Parallel to Top, on the F3 boss top face'],'Bore axis plane':['0, 0, 0','+Y','Through the F2 bore axis'],'Dome tangent':['−34, −18, '+p.t,'+Z','Tangent to the F5 dome']}[nm]||['0, 0, 0','+Z',''];
    h+='<h3>PropertyManager — Datum Plane</h3>';
    h+=dsnSec(nm, kv([['Origin',info[0]],['Normal',info[1]],['Source',info[2]],['Active sketch plane', (S.design && S.design.plane===nm)?'<span class="ok">Yes</span>':'No']])
      + '<div class="row" style="margin-top:8px"><button class="primary small" onclick="designPlane(\''+nm+'\')">Set as active sketch plane</button></div><p class="small mut" style="margin-top:8px">The active plane is highlighted in papaya in the graphics area; sketches are created on it.</p>');
  }
  else if(sel.indexOf('SF:')===0){ var sf=null; DSN.surfs.forEach(function(s){ if('SF:'+s.id===sel) sf=s; });
    h+='<h3>PropertyManager — Surface Body</h3>';
    if(sf){ h+=dsnSec(sf.name, kv([['Type', sf.kind==='offset'?'Offset surface (from the plate top face)':'Planar surface (on '+sf.plane+')'],['State', sf.on?'Shown':'Hidden']])
      +(sf.kind==='offset'? '<div class="pmfield"><label>Offset distance</label><div class="pmin"><input type="number" min="1" max="30" step="1" value="'+sf.off+'" onchange="dsnSurfSet(\''+sf.id+'\',\'off\',this.value)"><span>mm</span></div></div>'
        : '<div class="pmfield"><label>Size</label><div class="pmin"><input type="number" min="40" max="200" step="5" value="'+sf.size+'" onchange="dsnSurfSet(\''+sf.id+'\',\'size\',this.value)"><span>mm</span></div></div>')
      +'<div class="row" style="margin-top:8px"><button class="small" onclick="dsnSurfToggle(\''+sf.id+'\')">'+(sf.on?'Hide':'Show')+' body</button><button class="small" onclick="dsnSurfDel(\''+sf.id+'\')">Delete body</button></div>'); }
  }
  else if(sel.indexOf('IB:')===0){ var bd=dsnBodyById(sel.slice(3));
    h+='<h3>PropertyManager — Imported Body</h3>';
    if(bd){ var dims=bd.nTris? (bd.mx[0]-bd.mn[0]).toFixed(1)+' × '+(bd.mx[1]-bd.mn[1]).toFixed(1)+' × '+(bd.mx[2]-bd.mn[2]).toFixed(1)+' mm' : '—';
      h+=dsnSec(bd.name, kv([['Source file',bd.file],['Parsed as',bd.kind],['Triangles',bd.nTris.toLocaleString()],['Vertices (welded at 0.001 mm)',bd.verts?bd.verts.toLocaleString():'—'],['Bounding box',dims],['Volume',bd.nTris?fmt(bd.vol/1000,2)+' cm³':'—'],['Surface area',bd.nTris?fmt(bd.area/100,2)+' cm²':'—'],['Closed solid',bd.closed===null?'Not assessed (over 300k triangles)':bd.closed?'Yes — no open boundary ('+bd.contactEdges.toLocaleString()+' inter-solid contact edges excluded'+(bd.nonManifold?', '+bd.nonManifold.toLocaleString()+' non-manifold edges where surfaces coincide':'')+')':'No — '+bd.openEdges.toLocaleString()+' open boundary edges ('+bd.contactEdges.toLocaleString()+' more lie on contact faces)']])
        +(bd.note? '<p class="small mut" style="margin-top:7px">'+esc(bd.note)+'</p>':''))
      +dsnSec('Edit body', '<div class="pmfield"><label>Uniform scale — <b class="mono" style="color:var(--ink)">'+bd.scale+'%</b></label><input type="range" min="10" max="400" step="5" value="'+bd.scale+'" oninput="dsnBodyScale(\''+bd.id+'\',this.value)" style="width:100%"></div>'
        +(bd.profiles? '<div class="pmfield"><label>Profile depth (DXF extrusion)</label><div class="pmin"><input type="number" min="1" max="100" step="1" value="'+bd.depth+'" onchange="dsnBodyDepth(\''+bd.id+'\',this.value)"><span>mm</span></div></div><p class="tiny mut">This body was built by extruding the DXF profiles — changing the depth re-extrudes the solid from the same profiles.</p>' : '')
        +'<div class="row" style="margin-top:8px"><button class="small" onclick="dsnBodyCentre(\''+bd.id+'\')">Centre on origin</button><button class="small" onclick="dsnBodyToggle(\''+bd.id+'\')">'+(bd.on?'Hide':'Show')+' body</button><button class="small" onclick="dsnBodyDel(\''+bd.id+'\')">Delete body</button></div>')
      +dsnSec('Export this body', '<div class="row">'+['STL','OBJ','PLY','STEP'].map(function(x){ return '<button class="small" onclick="dsnBodyExport(\''+x+'\',\''+bd.id+'\')">'+x+'</button>'; }).join('')+'</div><p class="tiny mut" style="margin-top:6px">Exports are written from the body\'s real triangles at its current scale — STEP is a faceted B-rep of the same tessellation.</p>')
      +'<p class="small mut">This is a real tessellated body in the model — parsed from the file on import, rendered in the graphics area, measured above and exportable. It is not a parametric feature: it has no sketch or dimensions to edit, which is exactly what a neutral-format import can carry. A PF3D document (.pf3d.json) import restores the full parametric model instead.</p>'; }
    else h+='<p class="small mut">That body is no longer in the model.</p>';
  }
  else if(sel==='measure'){ var pa=dsnPoint(DSN.meas.a), pb=dsnPoint(DSN.meas.b);
    var dd=Math.sqrt(Math.pow(pa[0]-pb[0],2)+Math.pow(pa[1]-pb[1],2)+Math.pow(pa[2]-pb[2],2));
    var names=S.design? ['NE hole centre','NW hole centre','SE hole centre','SW hole centre','Bore centre (top)','Boss top centre','Dome centre','Plate corner (NE top)','Origin'] : ['BBox corner (NE top)','BBox corner (NW top)','BBox corner (SE top)','BBox corner (SW top)','BBox centre (top)','Centroid','Origin'];
    h+='<h3>PropertyManager — Measure</h3>';
    h+=dsnSec('Distance between two points',
      dsnSelField('From', names, DSN.meas.a, 'dsnMeasSet(\'a\',this.value)')
      +dsnSelField('To', names, DSN.meas.b, 'dsnMeasSet(\'b\',this.value)')
      +kv([['ΔX',fmt(Math.abs(pa[0]-pb[0]),2)+' mm'],['ΔY',fmt(Math.abs(pa[1]-pb[1]),2)+' mm'],['ΔZ',fmt(Math.abs(pa[2]-pb[2]),2)+' mm'],['Distance','<b>'+fmt(dd,2)+' mm</b>']])
      +'<p class="tiny mut">Points are read from the live parametric model — change a dimension and the measurement follows.</p>');
    var pp=designParams();
    h+=dsnSec('Quick measures', kv([['Bounding box X',fmt(pp.w,1)+' mm'],['Bounding box Y',fmt(pp.d,1)+' mm'],['Bounding box Z',fmt(pp.t+(dsnOn(DSN_FEATS[2])?pp.bossH:0),1)+' mm'],['Measured volume',S.model? fmt(S.model.vol/1000,2)+' cm³':'—']]));
  }
  else { h+='<h3>PropertyManager — Part</h3>';
    h+=dsnSec((S.model? esc(S.model.name):'Part')+' · Part Studio', kv([['Material',matById(proj().material).name+' (from the project)'],['Units','mm'],['Frame','Z-up, right-handed'],['Active sketch plane',S.design? S.design.plane:'—'],['Kernel','Parametric extrude + primitives · imported bodies tessellated by the built-in parsers']]));
    h+=dsnSec('Configurations', '<p class="tiny mut">No fixed configurations — the built-in dimension sets were removed in v3.9 because they belonged to the old sample part. Configurations return when they can drive an uploaded model\'s dimensions; upload a PF3D document (.pf3d.json) to restore a parametric model with its own dimensions.</p>');
    if(DSN.bodies.length) h+=dsnSec('Imported bodies', DSN.bodies.map(function(b){ return '<div class="row" style="justify-content:space-between;margin:3px 0"><span class="small">'+esc(b.name)+'</span><span class="small mut">'+b.nTris.toLocaleString()+' tris · '+fmt(b.vol/1000,1)+' cm³</span><button class="small" onclick="dsnSel(\'IB:'+b.id+'\')">Select</button></div>'; }).join('')+'<p class="tiny mut" style="margin-top:6px">Imported bodies are tessellated solids parsed from their files — select one to scale, centre or export it.</p>');
    h+=dsnSec('Variables — driving dimensions', dsnField('#Width — plate width','w',60,200)+dsnField('#Depth — plate depth','d',50,140)+dsnField('#Thick — pad thickness','t',4,20)+dsnField('#HoleDia — corner hole Ø','holeDia',4,14,0.5)+dsnField('#BoreDia — bore Ø','boreDia',10,34)+dsnField('#BossDia — boss Ø','bossDia',24,54)+dsnField('#BossH — boss height','bossH',6,26)+'<p class="tiny mut">Onshape-style variables: every feature dimension in this part traces back to one of these values.</p>');
    h+='<p class="small mut">Select a feature in the tree to edit just its parameters, or a sketch to edit it on its plane. Every value regenerates the solid — the model is parametric, not a static mesh, and edits emit a <span class="mono">GeometryUpdated</span> event.</p>';
  }
  h+=dsnSec('Mass properties — current tree state', kv([['Volume',fmt(designVol()/1000,2)+' cm³'],['Mass ('+matById(proj().material).name+')',fmt(designVol()/1000*matById(proj().material).density,0)+' g'],['Bounding box',p.w+' × '+p.d+' × '+(p.t+(dsnOn(DSN_FEATS[2])?p.bossH:0))+' mm'],['Features in model',dsnActiveCount()+' of '+dsnFeatCount()]]));
  h+=dsnKernelSec();
  return h;
}
RENDER.design=function(app){
  var center='<div class="cad">'+dsnRibbon()+dsnGraphics()
    +'<div class="doctabs"><button class="'+(DSN.doc==='part'?'on':'')+'" onclick="dsnDoc(\'part\')">Part Studio — '+(S.model? esc(S.model.name.replace(/\.[^.]+$/,'')):'No model')+'</button><button class="'+(DSN.doc==='drawing'?'on':'')+'" onclick="dsnDoc(\'drawing\')">Drawing sheet</button>'
    +'<label title="Import a CAD or 3D file — PF3D document, STEP, IGES, DXF, STL, OBJ, PLY or 3MF" style="display:inline-flex;align-items:center;padding:5px 12px;font-size:12px;min-height:1.9rem;border:1px solid var(--line2);border-bottom:0;border-radius:6px 6px 0 0;color:var(--ink2);cursor:pointer;background:transparent">Import…<input type="file" accept=".json,.step,.stp,.iges,.igs,.dxf,.stl,.obj,.ply,.3mf" style="display:none" onchange="dsnImport(this)"></label>'
    +'<span style="display:inline-flex;align-items:center;gap:4px;padding-bottom:2px"><select id="dsnFmt" aria-label="Export format" style="padding:3px 6px;font-size:12px;min-height:1.9rem"><option>STEP</option><option>PF3D</option><option>IGES</option><option>DXF</option><option>STL</option><option>OBJ</option><option>PLY</option><option>3MF</option></select><button class="small" onclick="dsnExport()">Export</button></span>'
    +'<span class="dtstat">'+(DSN.imported?'Imported: '+esc(DSN.imported)+' · ':'')+(DSN.mode==='sketch' ? 'Sketch mode · '+DSN.sketch+' · '+dsnDof(DSN.sketch)+' · tool: '+DSN.skTool : 'Regenerated · '+dsnActiveCount()+'/'+dsnFeatCount()+' features · '+DSN.cfg+' configuration')+' · mm · Z-up</span></div></div>';
  return wsFrame(app, dsnTree(), center, dsnPM());
};
function designSet(k,v){ if(!S.design) return; var old=S.design[k]; S.design[k]=Number(v); if(DSN.cfg.indexOf('*')<0) DSN.cfg+=' *'; logEvent('GeometryUpdated','Design dimension '+k+' '+(old==null?'—':old)+' → '+v+' mm — solid regenerated'); render(); }
function designPlane(name){ if(!S.design){ toast('Datum planes belong to a parametric model — upload a PF3D document (.pf3d.json) to restore one.'); return; } S.design.plane=name; if(DSN.sel.indexOf('PL:')===0) DSN.sel='PL:'+name; logEvent('Sketch.PlaneChanged','Active datum plane: '+name); render(); }
function designPreset(v){ dsnView(v||'iso'); }
function dsnSel(id){ DSN.sel=id; DSN.hl=null; DSN.doc='part'; render(); }
function dsnDim(feat,key){ DSN.sel=feat; DSN.hl=key; render(); }
function dsnTab(t){ DSN.rtab=t; render(); }
function dsnView(v){ DSN.view=v; DSN.mode='model'; DSN.doc='part'; render(); }
function dsnDisplay(m){ DSN.display=m; render(); }
function dsnSection(){ DSN.section=!DSN.section; logEvent('AnalysisCompleted','Design section view '+(DSN.section?'on — real clipping plane at mid-height':'off')); render(); }
function dsnPlanesT(){ DSN.planes=!DSN.planes; render(); }
function dsnRoll(n){ DSN.rollback=Number(n); logEvent('GeometryUpdated','Design rollback bar at feature '+DSN.rollback+' of '+dsnFeatCount()+' — model rebuilt'); render(); }
function dsnSuppr(id){ DSN.suppr[id]=!DSN.suppr[id]; logEvent('GeometryUpdated','Design feature '+id+(DSN.suppr[id]?' suppressed':' unsuppressed')+' — model rebuilt'); render(); }
function dsnSupprSel(){ if(dsnFeat(DSN.sel)) dsnSuppr(DSN.sel); }
function dsnPlaneRow(nm){ DSN.sel='PL:'+nm; designPlane(nm); }
function dsnEditSketch(sk){ DSN.sketch=sk; DSN.mode='sketch'; DSN.doc='part'; DSN.rtab='sketch'; DSN.sel=sk; DSN.hl=null; logEvent('Sketch.PlaneChanged','Editing '+sk+' on '+DSN_SK[sk].plane); render(); }
function dsnExitSketch(){ DSN.mode='model'; var f=null; DSN_FEATS.forEach(function(x){ if(x.sketch===DSN.sketch && !f) f=x; }); if(f) DSN.sel=f.id; logEvent('GeometryUpdated','Sketch '+DSN.sketch+' closed — dependent features regenerated'); render(); }
function dsnDoc(doc){ DSN.doc=doc; if(doc==='drawing') DSN.mode='model'; render(); }
function dsnExport(){ if(!S.design && !modelLoaded()){ toast('No model loaded — upload a model before exporting.'); return; }
  var sel=document.getElementById('dsnFmt'); var fmt=sel?sel.value:'STEP';
  if(S.design){ cadExport(fmt, designParams(), S.model? S.model.name.replace(/\.[^.]+$/,'') : 'PF3D_Model'); toast('Exported as '+fmt+' — generated from the loaded parametric model at its current dimensions.'); return; }
  var b=null; DSN.bodies.forEach(function(x){ if(x.id==='IB-shared') b=x; }); if(!b && DSN.bodies.length) b=DSN.bodies[0];
  if(b && (fmt==='STL'||fmt==='OBJ'||fmt==='PLY'||fmt==='STEP')){ dsnBodyExport(fmt, b.id); }
  else if(b) toast(fmt+' export of an imported body is not available here — use STL, OBJ, PLY or STEP, or open PF3DConvert.');
  else toast('No model loaded — upload a model before exporting.'); }
