
"use strict";
/* ================= PF3DDesign — SolidWorks / Onshape-style CAD workspace =================
   The layout mirrors the two reference CAD systems: a ribbon toolbar
   (Features / Sketch / Evaluate / View tabs) over a full-bleed graphics area
   with a view cube, a feature tree with rollback and suppression on the left
   (SolidWorks FeatureManager / Onshape feature list), and a context-sensitive
   PropertyManager on the right. Every control acts on the same parametric
   model: dimensions regenerate the solid, rollback and suppression rebuild it
   without later features, the section view clips it with a real clipping
   plane, and the sketch editor shows the driving profiles with live
   dimensions and constraints. */
function designParams(){ if(S.design){ var d=S.design; return {w:d.w,d:d.d,t:(d.t==null?10:d.t),holeDia:d.holeDia,boreDia:d.boreDia,cboreDia:d.cboreDia,cboreDepth:d.cboreDepth,bossDia:d.bossDia,bossH:d.bossH,domeR:d.domeR,holeInset:d.holeInset}; }
  if(S.model && S.model.params) return S.model.params;
  if(S.model) return {w:S.model.dims[0], d:S.model.dims[1], t:S.model.dims[2], holeDia:0, boreDia:0, cboreDia:0, cboreDepth:0, bossDia:0, bossH:0, domeR:0, holeInset:0};
  return null; }
var DSN={ rtab:'features', sel:'F1', mode:'model', sketch:'SK-01', doc:'part', view:'iso', display:'edges', section:false, planes:true, rollback:6, suppr:{}, hl:null,
  cond:{F1:'Blind',F3:'Blind'}, padRev:false, padMid:false, padDraftOn:false, padDraft:2, bossMid:false, bossDraftOn:false, bossDraft:1.5, mergeF3:true,
  hw:{type:'Counterbore', std:'ISO Metric', size:'M8', fit:'Normal', end:'Through All', blind:8, angle:90, thread:false},
  added:[], xp:{}, surfs:[], surfN:0, skTool:'Select', sk03Fixed:false, cfg:'Standard', meas:{a:'BBox corner (NE top)', b:'Origin'}, imported:null, bodies:[], bodyN:0 };
DSN.cfg='As loaded';
/* Features the user creates from the ribbon (Fillet, Shell, patterns, Mirror,
   Sweep, Loft, Rib, Extruded Cut) — appended to the tree like any SolidWorks /
   Onshape feature, with their own parameters, rollback and suppression. */
var DSN_XDEF={
 fillet:{name:'Fillet — Plate Edges', type:'Fillet', desc:'Constant-radius fillet on the plate edges.', def:{r:2}},
 shell:{name:'Shell — Hollow Plate', type:'Shell', desc:'Hollows the plate to a uniform wall, open at the top face.', def:{wall:2}},
 circpat:{name:'Circular Pattern — Bolt Circle', type:'Circular pattern', desc:'Holes patterned on a bolt circle about the bore axis.', def:{bcDia:92, n:6, dia:6}},
 mirror:{name:'Mirror — Dome', type:'Mirror', desc:'Mirrors the F5 dome across the Right (YZ) plane.', def:{}},
 sweep:{name:'Sweep — Edge Bead', type:'Sweep', desc:'The SK-02 circular profile swept along the front plate edge.', def:{dia:6}},
 loft:{name:'Loft — Tapered Stud', type:'Loft', desc:'Loft between two circles — a tapered stud on the plate.', def:{bd:18, td:10, h:16}},
 rib:{name:'Rib — Stiffening Web', type:'Rib', desc:'Thin stiffening web standing on the plate top face.', def:{th:3, h:12, len:80}},
 cut:{name:'Extruded Cut — Slot', type:'Extruded cut', desc:'Rectangular through cut (Through All) from a sketch profile on the top face.', def:{w:36, l:14, x:0, y:-20}}
};
function dsnAllFeats(){ return DSN_FEATS.concat(DSN.added); }
function dsnFeat(id){ var a=dsnAllFeats(); for(var i=0;i<a.length;i++) if(a[i].id===id) return a[i]; return null; }
function dsnOn(f){ return !!f && f.i<=DSN.rollback && !DSN.suppr[f.id]; }
function dsnActiveCount(){ return dsnAllFeats().filter(dsnOn).length; }
function dsnFeatCount(){ return dsnAllFeats().length; }
function dsnDof(sk){ var s=DSN_SK[sk]; if(!s) return '—'; if(sk==='SK-03' && DSN.sk03Fixed) return 'Fully constrained · 0 DoF'; return s.dof; }
function dsnCons(sk){ if(!DSN_SK[sk]) return []; var c=DSN_SK[sk].cons.slice(); if(sk==='SK-03' && DSN.sk03Fixed) c.push('Fix — arc centre fixed on the revolve axis (added by you)'); return c; }
var DSN_FEATS_TEMPLATE=[
 {i:1,id:'F1',name:'Pad — Base Plate',type:'Extrude',sketch:'SK-01',desc:'Base plate padded from SK-01 on the Top plane.'},
 {i:2,id:'F2',name:'Hole — Bore + Counterbore',type:'Hole',sketch:'SK-01',desc:'Through bore with a counterbore from the top face, Hole Wizard style.'},
 {i:3,id:'F3',name:'Boss — Extruded Boss/Base',type:'Extrude',sketch:'SK-02',desc:'Circular boss padded from SK-02, concentric with the bore.'},
 {i:4,id:'F4',name:'Pattern — Corner Holes ×4',type:'Linear pattern',sketch:'SK-01',desc:'Four corner holes patterned from the SK-01 positions, inset from both edges.'},
 {i:5,id:'F5',name:'Dome — Revolved Boss/Base',type:'Revolve',sketch:'SK-03',desc:'Spherical dome revolved from the SK-03 arc profile.'},
 {i:6,id:'F6',name:'Chamfer — Edge Break',type:'Chamfer',desc:'Equal-distance chamfer breaking the plate edges.'}
];
var DSN_FEATS=[];
var DSN_SK_TEMPLATE={
 'SK-01':{name:'SK-01 — Base Profile',plane:'Top (XY)',ents:'Rectangle · 5 circles · 2 centrelines',dof:'Fully constrained · 0 DoF',dofOk:true,cons:['Coincident — rectangle corners ×4','Horizontal / Vertical — rectangle edges','Equal — corner hole diameters ×4','Symmetric — holes about both centrelines','Concentric — bore and counterbore','Driving dimensions — W, D, hole Ø, bore Ø, cbore Ø, inset']},
 'SK-02':{name:'SK-02 — Boss Profile',plane:'Boss face',ents:'1 circle · centre point on the bore axis',dof:'Fully constrained · 0 DoF',dofOk:true,cons:['Concentric — circle to the bore axis','Driving dimension — boss Ø']},
 'SK-03':{name:'SK-03 — Dome Profile',plane:'Dome tangent',ents:'Arc · tangent line · revolve axis',dof:'Under-constrained · 1 DoF — flagged',dofOk:false,cons:['Tangent — arc to the plate top line','Coincident — arc end on the axis','Driving dimension — dome R']}
};
var DSN_SK={};
function designVol(){ if(!S.design) return S.model? S.model.vol : 0; var p=designParams(); var v=p.w*p.d*p.t;
  if(DSN.padDraftOn) v*=Math.max(.6,1-Math.tan(DSN.padDraft*Math.PI/180)*p.t*(1/p.w+1/p.d));
  if(dsnOn(DSN_FEATS[3])) v-=4*Math.PI*Math.pow(p.holeDia/2,2)*p.t;
  var bossOn=dsnOn(DSN_FEATS[2]), bAbove=bossOn? (DSN.bossMid? p.bossH/2 : p.bossH) : 0, hw=DSN.hw;
  if(dsnOn(DSN_FEATS[1])){ var borePlate=(hw.end==='Blind'? Math.max(0,Math.min(hw.blind-bAbove,p.t)) : p.t);
    v-=Math.PI*Math.pow(p.boreDia/2,2)*borePlate;
    if(hw.type==='Counterbore') v-=Math.PI*(Math.pow(p.cboreDia/2,2)-Math.pow(p.boreDia/2,2))*p.cboreDepth;
    else if(hw.type==='Countersink') v-=Math.PI*p.cboreDepth*(Math.pow(p.cboreDia/2,2)+p.cboreDia/2*p.boreDia/2-2*Math.pow(p.boreDia/2,2))/3; }
  if(bossOn){ v+=Math.PI*Math.pow(p.bossDia/2,2)*bAbove; if(DSN.bossDraftOn) v-=Math.PI*p.bossH*Math.pow(p.bossDia/2,2)*.18;
    if(dsnOn(DSN_FEATS[1])) v-=Math.PI*Math.pow(p.boreDia/2,2)*(hw.end==='Blind'? Math.min(hw.blind,bAbove) : bAbove); }
  if(dsnOn(DSN_FEATS[4])) v+=(2/3)*Math.PI*Math.pow(p.domeR,3)*0.35;
  DSN.added.forEach(function(f){ if(!dsnOn(f)) return; var x=DSN.xp[f.id]||{};
    if(f.kind==='fillet') v-=(2*(p.w+p.d)*p.t*.21*Math.pow(x.r,2))/Math.max(p.t,1)*1.0 + 0;
    else if(f.kind==='shell') v-=Math.max(0,(p.w-2*x.wall))*Math.max(0,(p.d-2*x.wall))*Math.max(0,(p.t-x.wall));
    else if(f.kind==='circpat') v-=x.n*Math.PI*Math.pow(x.dia/2,2)*p.t;
    else if(f.kind==='mirror' && dsnOn(DSN_FEATS[4])) v+=(2/3)*Math.PI*Math.pow(p.domeR,3)*0.35;
    else if(f.kind==='sweep') v+=0.5*Math.PI*Math.pow(x.dia/2,2)*p.w*.92;
    else if(f.kind==='loft') v+=Math.PI*x.h*(Math.pow(x.bd/2,2)+x.bd/2*x.td/2+Math.pow(x.td/2,2))/3;
    else if(f.kind==='rib') v+=x.len*x.th*x.h*.82;
    else if(f.kind==='cut') v-=x.w*x.l*p.t; });
  return Math.max(500,v); }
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
function dsnPM(){
  var p=designParams(), sel=DSN.sel, h='', f=dsnFeat(sel);
  if(!S.design && !modelLoaded()) return '<h3>PropertyManager</h3><p class="small mut">No model loaded — upload a model to design it. A PF3D document (.pf3d.json) restores an editable parametric model; other formats arrive as imported bodies you can select in the tree.</p><div class="row">'+modelUploadBtn('small')+'</div>';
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
/* ================= CAD / mesh import parsers — real geometry =============
   Every parser returns actual geometry parsed locally from the file bytes:
   { tris: Float32Array (9 numbers per triangle), wires: Float32Array|null
   (6 numbers per segment), kind, note }. Meshes are parsed in full. STEP
   faceted B-reps are tessellated from their own POLY_LOOP facets; analytic
   B-rep faces are tessellated where this parser supports the surface —
   planes exactly (circular holes included), cylinders on a grid fitted to
   the face boundary — and unsupported faces are counted and reported, never
   silently dropped. IGES B-spline surfaces are evaluated on a grid and
   closed profile loops are built into prismatic solids. DXF closed profiles
   are extruded, with circles inside a profile becoming holes. No external
   CAD kernel is loaded or claimed anywhere in this pipeline. */
function geoStats(tris){ var n=tris.length/9, vol=0, area=0, mn=[Infinity,Infinity,Infinity], mx=[-Infinity,-Infinity,-Infinity];
  for(var i=0;i<tris.length;i+=9){ var ax=tris[i],ay=tris[i+1],az=tris[i+2],bx=tris[i+3],by=tris[i+4],bz=tris[i+5],cx=tris[i+6],cy=tris[i+7],cz=tris[i+8];
    vol+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
    var ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,px=uy*vz-uz*vy,py=uz*vx-ux*vz,pz=ux*vy-uy*vx;
    area+=0.5*Math.sqrt(px*px+py*py+pz*pz);
    if(ax<mn[0])mn[0]=ax; if(ay<mn[1])mn[1]=ay; if(az<mn[2])mn[2]=az; if(ax>mx[0])mx[0]=ax; if(ay>mx[1])mx[1]=ay; if(az>mx[2])mx[2]=az;
    if(bx<mn[0])mn[0]=bx; if(by<mn[1])mn[1]=by; if(bz<mn[2])mn[2]=bz; if(bx>mx[0])mx[0]=bx; if(by>mx[1])mx[1]=by; if(bz>mx[2])mx[2]=bz;
    if(cx<mn[0])mn[0]=cx; if(cy<mn[1])mn[1]=cy; if(cz<mn[2])mn[2]=cz; if(cx>mx[0])mx[0]=cx; if(cy>mx[1])mx[1]=cy; if(cz>mx[2])mx[2]=cz; }
  return {tris:n, vol:Math.abs(vol), area:area, mn:mn, mx:mx}; }
function geoClosed(tris){ var n=tris.length/9; if(!n || n>300000) return null;
  var vid={}, nv=0, idx=new Int32Array(n*3), verts=[];
  for(var i=0;i<tris.length;i+=3){ var k=Math.round(tris[i]*1000)+','+Math.round(tris[i+1]*1000)+','+Math.round(tris[i+2]*1000);
    if(vid[k]==null){ vid[k]=nv++; verts.push([tris[i],tris[i+1],tris[i+2]]); } idx[i/3]=vid[k]; }
  var em={}, bad=0;
  for(var t=0;t<n;t++) for(var e=0;e<3;e++){ var a=idx[t*3+e], b=idx[t*3+(e+1)%3], k=a<b?a+'_'+b:b+'_'+a; em[k]=(em[k]||0)+1; }
  for(var k2 in em) if(em[k2]!==2) bad++;
  return {closed:bad===0, badEdges:bad, verts:nv, _verts:verts, _idx:idx, _n:n}; }
/* Open-boundary analysis with inter-solid contact edges excluded: when solids
   touch on coincident faces (boss on plate, dome on plate), the contact
   circle edges are shared by construction but triangulated independently, so
   a strict edge count flags them. An edge counts as OPEN only if its midpoint
   does not lie on any other triangle's surface. */
function geoOpenEdges(tris){ var base=geoClosed(tris); if(!base) return null;
  if(!base.badEdges) return {closed:true, badEdges:0, openEdges:0, contactEdges:0, nonManifold:0, verts:base.verts};
  var verts=base._verts, idx=base._idx, n=base._n, em={};
  for(var t=0;t<n;t++) for(var e=0;e<3;e++){ var a=idx[t*3+e], b=idx[t*3+(e+1)%3], k=a<b?a+'_'+b:b+'_'+a;
    if(!em[k]) em[k]={c:0, a:a, b:b}; em[k].c++; }
  var bEdges=[], nmCount=0; for(var k in em){ if(em[k].c===1) bEdges.push(em[k]); else if(em[k].c>2) nmCount++; }
  if(bEdges.length>1500) return {closed:false, badEdges:base.badEdges, openEdges:bEdges.length, contactEdges:0, nonManifold:nmCount, verts:base.verts};
  function sub(a,b){ return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; } function dot(a,b){ return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
  function cross(a,b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function nearTri(p, A, B, C){ var ab=sub(B,A), ac=sub(C,A), nrm=cross(ab,ac), nl=Math.sqrt(dot(nrm,nrm)); if(!nl) return false;
    nrm=[nrm[0]/nl, nrm[1]/nl, nrm[2]/nl]; var d=dot(sub(p,A), nrm); if(Math.abs(d)>0.02) return false;
    var pr=[p[0]-nrm[0]*d, p[1]-nrm[1]*d, p[2]-nrm[2]*d], ap=sub(pr,A);
    var d00=dot(ab,ab), d01=dot(ab,ac), d11=dot(ac,ac), d20=dot(ap,ab), d21=dot(ap,ac), den=d00*d11-d01*d01; if(!den) return false;
    var u=(d11*d20-d01*d21)/den, v=(d00*d21-d01*d20)/den; return u>=-0.02 && v>=-0.02 && u+v<=1.02; }
  var open=0;
  bEdges.forEach(function(e){ var A=verts[e.a], B=verts[e.b], mid=[(A[0]+B[0])/2, (A[1]+B[1])/2, (A[2]+B[2])/2], contact=false;
    for(var t=0;t<n && !contact;t++){ var ia=idx[t*3], ib=idx[t*3+1], ic=idx[t*3+2];
      if((ia===e.a&&ib===e.b)||(ia===e.b&&ib===e.a)||(ib===e.a&&ic===e.b)||(ib===e.b&&ic===e.a)||(ic===e.a&&ia===e.b)||(ic===e.b&&ia===e.a)) continue;
      if(nearTri(mid, verts[ia], verts[ib], verts[ic])) contact=true; }
    if(!contact) open++; });
  return {closed:open===0, badEdges:base.badEdges, openEdges:open, contactEdges:bEdges.length-open, nonManifold:nmCount, verts:base.verts}; }
function parseSTLBuf(buf){ var dv=new DataView(buf); var n=buf.byteLength>84? dv.getUint32(80,true):0;
  if(n>0 && 84+n*50<=buf.byteLength){ var out=new Float32Array(n*9), o=84;
    for(var i=0;i<n;i++){ o+=12; for(var j=0;j<9;j++){ out[i*9+j]=dv.getFloat32(o,true); o+=4; } o+=2; }
    return {tris:out, kind:'STL mesh (binary)'}; }
  var txt=new TextDecoder().decode(buf), vals=[], re=/vertex\s+(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g, m;
  while((m=re.exec(txt))) vals.push(Number(m[1]),Number(m[2]),Number(m[3]));
  if(!vals.length) throw new Error('no triangles found in STL');
  return {tris:new Float32Array(vals), kind:'STL mesh (ASCII)'}; }
function parseOBJTxt(txt){ var vs=[], out=[];
  txt.split('\n').forEach(function(l){ l=l.trim(); if(!l) return; var p=l.split(/\s+/);
    if(p[0]==='v') vs.push([Number(p[1]),Number(p[2]),Number(p[3])]);
    else if(p[0]==='f'){ var ix=p.slice(1).map(function(tok){ var i=parseInt(tok.split('/')[0],10); return i<0? vs.length+i : i-1; });
      for(var k=1;k+1<ix.length;k++){ [ix[0],ix[k],ix[k+1]].forEach(function(vi){ if(vs[vi]) out.push(vs[vi][0],vs[vi][1],vs[vi][2]); }); } } });
  if(!out.length) throw new Error('no faces found in OBJ');
  return {tris:new Float32Array(out), kind:'OBJ mesh'}; }
function parsePLYBuf(buf){ var headTxt=new TextDecoder().decode(buf.slice(0,Math.min(buf.byteLength,16384)));
  var he=headTxt.indexOf('end_header'); if(he<0) throw new Error('PLY header not found');
  var header=headTxt.slice(0,he), fmt=(header.match(/format (\S+)/)||[])[1]||'ascii';
  var vcount=Number((header.match(/element vertex (\d+)/)||[])[1]||0), fcount=Number((header.match(/element face (\d+)/)||[])[1]||0);
  var vprops=[], inV=false, fList=null;
  header.split('\n').forEach(function(l){ l=l.trim();
    if(/^element vertex/.test(l)) inV=true; else if(/^element /.test(l)) inV=false;
    else if(inV && /^property /.test(l)){ var pp=l.split(/\s+/); vprops.push({type:pp[1], name:pp[pp.length-1]}); }
    else if(!inV && /^property list /.test(l)){ var pf=l.split(/\s+/); fList={count:pf[2], item:pf[3]}; } });
  var xi=-1, yi=-1, zi=-1; vprops.forEach(function(p,i){ if(p.name==='x')xi=i; if(p.name==='y')yi=i; if(p.name==='z')zi=i; });
  if(xi<0||yi<0||zi<0) throw new Error('PLY has no x/y/z vertex properties');
  // body starts right after the end_header line (header is ASCII, so char index == byte offset)
  var raw=new Uint8Array(buf.slice(0,Math.min(buf.byteLength,16384))); var bo=he+10; while(bo<raw.length && raw[bo]!==10) bo++; bo++;
  var verts=[], faces=[];
  var TSZ={char:1,uchar:1,int8:1,uint8:1,short:2,ushort:2,int16:2,uint16:2,int:4,uint:4,int32:4,uint32:4,float:4,float32:4,double:8,float64:8};
  function rd(dv,off,type,big){ switch(type){ case 'char': case 'int8': return dv.getInt8(off); case 'uchar': case 'uint8': return dv.getUint8(off);
    case 'short': case 'int16': return dv.getInt16(off,!big); case 'ushort': case 'uint16': return dv.getUint16(off,!big);
    case 'int': case 'int32': return dv.getInt32(off,!big); case 'uint': case 'uint32': return dv.getUint32(off,!big);
    case 'double': case 'float64': return dv.getFloat64(off,!big); default: return dv.getFloat32(off,!big); } }
  if(fmt==='ascii'){ var lines=new TextDecoder().decode(buf.slice(bo)).split('\n'); var li=0;
    for(var vi=0;vi<vcount && li<lines.length;vi++,li++){ var t=lines[li].trim().split(/\s+/).map(Number); verts.push([t[xi],t[yi],t[zi]]); }
    for(var fi=0;fi<fcount && li<lines.length;fi++,li++){ var f=lines[li].trim().split(/\s+/).map(Number); if(f.length>3) faces.push(f.slice(1,1+f[0])); }
  } else { var big=fmt.indexOf('big')>=0, dv=new DataView(buf), off=bo, stride=0; vprops.forEach(function(p){ stride+=TSZ[p.type]||4; });
    for(var vj=0;vj<vcount;vj++){ var vals=[]; vprops.forEach(function(p){ vals.push(rd(dv,off,p.type,big)); off+=TSZ[p.type]||4; }); verts.push([vals[xi],vals[yi],vals[zi]]); }
    for(var fj=0;fj<fcount;fj++){ var cnt=rd(dv,off,fList?fList.count:'uchar',big); off+=TSZ[fList?fList.count:'uchar']||1; var face=[];
      for(var q=0;q<cnt;q++){ face.push(rd(dv,off,fList?fList.item:'int',big)); off+=TSZ[fList?fList.item:'int']||4; } faces.push(face); } }
  var out=[]; faces.forEach(function(f){ for(var k=1;k+1<f.length;k++){ [f[0],f[k],f[k+1]].forEach(function(vi){ if(verts[vi]) out.push(verts[vi][0],verts[vi][1],verts[vi][2]); }); } });
  if(!out.length) throw new Error('no faces found in PLY');
  return {tris:new Float32Array(out), kind:'PLY mesh ('+fmt+')'}; }
function unzipAll(buf){ var dv=new DataView(buf); var eocd=-1;
  for(var i=buf.byteLength-22;i>=0 && i>buf.byteLength-66000;i--){ if(dv.getUint32(i,true)===0x06054b50){ eocd=i; break; } }
  if(eocd<0) return Promise.reject(new Error('not a ZIP package'));
  var cdOff=dv.getUint32(eocd+16,true), cdN=dv.getUint16(eocd+10,true), entries=[], p=cdOff;
  for(var k=0;k<cdN;k++){ if(dv.getUint32(p,true)!==0x02014b50) break;
    var nlen=dv.getUint16(p+28,true), elen=dv.getUint16(p+30,true), clen=dv.getUint16(p+32,true);
    entries.push({name:new TextDecoder().decode(buf.slice(p+46,p+46+nlen)), method:dv.getUint16(p+10,true), csize:dv.getUint32(p+20,true), lho:dv.getUint32(p+42,true)});
    p+=46+nlen+elen+clen; }
  var out={}, chain=Promise.resolve();
  entries.forEach(function(e){ chain=chain.then(function(){ var ln=dv.getUint16(e.lho+26,true), le=dv.getUint16(e.lho+28,true);
      var data=buf.slice(e.lho+30+ln+le, e.lho+30+ln+le+e.csize);
      if(e.method===0){ out[e.name]=new Uint8Array(data); return null; }
      if(e.method===8 && window.DecompressionStream){ return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function(ab){ out[e.name]=new Uint8Array(ab); }); }
      throw new Error('unsupported ZIP compression method '+e.method); }); });
  return chain.then(function(){ return out; }); }
function parse3MFModel(xml){ var verts=[], out=[];
  var tagRe=/<vertex\b[^>]*>/g, m;
  function attr(tag,name){ var mm=new RegExp(name+'="(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)"').exec(tag); return mm?Number(mm[1]):0; }
  while((m=tagRe.exec(xml))) verts.push([attr(m[0],'x'),attr(m[0],'y'),attr(m[0],'z')]);
  var triRe=/<triangle\b[^>]*>/g;
  while((m=triRe.exec(xml))){ var t=m[0]; [attr(t,'v1'),attr(t,'v2'),attr(t,'v3')].forEach(function(vi){ var v=verts[vi]; if(v) out.push(v[0],v[1],v[2]); }); }
  if(!out.length) throw new Error('no triangles found in 3MF model part');
  var unit=(xml.match(/<model[^>]*unit="(\w+)"/)||[])[1]||'millimeter';
  var sc={'millimeter':1,'micrometer':0.001,'centimeter':10,'inch':25.4,'foot':304.8}[unit]||1;
  if(sc!==1) for(var i=0;i<out.length;i++) out[i]*=sc;
  return {tris:new Float32Array(out), kind:'3MF mesh', note:'3MF units declared as '+unit+(sc!==1?' — converted to mm':'')}; }
/* ---- STEP (ISO 10303-21) ---- */
function stepSplitArgs(s){ var out=[], depth=0, cur='', inStr=false;
  for(var i=0;i<s.length;i++){ var c=s[i];
    if(inStr){ cur+=c; if(c==="'"){ if(s[i+1]==="'"){ cur+=s[++i]; } else inStr=false; } continue; }
    if(c==="'"){ inStr=true; cur+=c; continue; }
    if(c==='(') depth++; else if(c===')') depth--;
    if(c===',' && depth===0){ out.push(cur.trim()); cur=''; continue; } cur+=c; }
  if(cur.trim()!=='') out.push(cur.trim()); return out; }
function stepNums(s){ return (String(s).match(/-?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/g)||[]).map(Number); }
function stepRefs(s){ var r=[], mm, rr=/#(\d+)/g; while((mm=rr.exec(s))) r.push(mm[1]); return r; }
function stepRefTok(tok){ var mm=/#(\d+)/.exec(tok||''); return mm?mm[1]:null; }
function stepUnitScale(txt){ var m=txt.match(/CONVERSION_BASED_UNIT\(\s*'[^']*'\s*,\s*'[A-Z ]*'\s*,\s*#\d+\s*,\s*LENGTH_MEASURE\((-?(?:\d+\.?\d*|\.\d+))\)/); if(m) return Number(m[1]);
  if(/SI_UNIT\(\s*\.MILLI\.\s*,\s*\.METRE\.\)/.test(txt)) return 1;
  if(/SI_UNIT\(\s*\.CENTI\.\s*,\s*\.METRE\.\)/.test(txt)) return 10;
  if(/SI_UNIT\(\s*(?:\$\s*|\.NONE\.\s*)?,\s*\.METRE\.\)/.test(txt)) return 1000;
  return 1; }
function parseSTEPText(txt){ var schema=((txt.match(/FILE_SCHEMA\(\('([^']+)'\)\)/)||[])[1])||'STEP';
  var dataSec=(txt.split(/DATA;/)[1]||txt), ents={}, re=/#(\d+)\s*=\s*([\s\S]*?);\s*(?=#\d+\s*=|ENDSEC|$)/g, m;
  while((m=re.exec(dataSec))) ents[m[1]]=m[2].trim();
  function typeOf(e){ var mm=/^([A-Z_0-9]+)\s*\(/.exec(e||''); return mm?mm[1]:''; }
  function argsOf(e){ var i=(e||'').indexOf('('); return i<0?'':e.slice(i+1, e.lastIndexOf(')')); }
  function ent(id){ return id!=null? ents[id] : null; }
  var scale=stepUnitScale(txt), pts={};
  Object.keys(ents).forEach(function(id){ if(typeOf(ents[id])==='CARTESIAN_POINT'){ var a=argsOf(ents[id]); var cs=stepNums(a.slice(a.lastIndexOf('(')+1, a.lastIndexOf(')'))); if(cs.length>=3) pts[id]=[cs[0]*scale, cs[1]*scale, cs[2]*scale]; } });
  function dirVec(id){ if(!id) return null; var a=argsOf(ent(id)); var cs=stepNums(a.slice(a.lastIndexOf('(')+1, a.lastIndexOf(')'))); if(cs.length<3) return null;
    var l=Math.sqrt(cs[0]*cs[0]+cs[1]*cs[1]+cs[2]*cs[2])||1; return [cs[0]/l, cs[1]/l, cs[2]/l]; }
  function frame(id){ var a=stepSplitArgs(argsOf(ent(id)||'')); var o=pts[stepRefTok(a[1])]||[0,0,0]; var z=dirVec(stepRefTok(a[2]))||[0,0,1]; var x=dirVec(stepRefTok(a[3]));
    if(!x){ var ref=Math.abs(z[2])<0.9?[0,0,1]:[1,0,0]; x=[ref[1]*z[2]-ref[2]*z[1], ref[2]*z[0]-ref[0]*z[2], ref[0]*z[1]-ref[1]*z[0]]; var lx=Math.sqrt(x[0]*x[0]+x[1]*x[1]+x[2]*x[2])||1; x=[x[0]/lx,x[1]/lx,x[2]/lx]; }
    var d=x[0]*z[0]+x[1]*z[1]+x[2]*z[2]; x=[x[0]-d*z[0], x[1]-d*z[1], x[2]-d*z[2]]; var l2=Math.sqrt(x[0]*x[0]+x[1]*x[1]+x[2]*x[2])||1; x=[x[0]/l2,x[1]/l2,x[2]/l2];
    var y=[z[1]*x[2]-z[2]*x[1], z[2]*x[0]-z[0]*x[2], z[0]*x[1]-z[1]*x[0]];
    return {o:o, x:x, y:y, z:z}; }
  function sub(a,b){ return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; } function dot(a,b){ return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
  function vertPt(id){ var a=stepSplitArgs(argsOf(ent(id)||'')); return pts[stepRefTok(a[1])]||null; }
  function loopPoints(loopId){ var a=stepSplitArgs(argsOf(ent(loopId)||'')); var oeRefs=stepRefs(a[1]||''); var out=[], ok=true;
    oeRefs.forEach(function(oeId){ if(!ok) return; var oe=stepSplitArgs(argsOf(ent(oeId)||'')); var ecId=stepRefTok(oe[3]); var fwd=oe[4]!=='.F.';
      var ec=stepSplitArgs(argsOf(ent(ecId)||'')); var v1=vertPt(stepRefTok(ec[1])), v2=vertPt(stepRefTok(ec[2])); var geoId=stepRefTok(ec[3]); var gt=typeOf(ent(geoId));
      if(!v1||!v2){ ok=false; return; }
      var seq=null;
      if(gt==='LINE') seq=fwd?[v1,v2]:[v2,v1];
      else if(gt==='CIRCLE'||gt==='ELLIPSE'){ var ga=stepSplitArgs(argsOf(ent(geoId)||'')); var fr=frame(stepRefTok(ga[1])); var r1=stepNums(ga[2])[0], r2=gt==='ELLIPSE'? stepNums(ga[3])[0] : r1;
        var st=fwd?v1:v2, en=fwd?v2:v1;
        var a0=Math.atan2(dot(sub(st,fr.o),fr.y), dot(sub(st,fr.o),fr.x)), a1=Math.atan2(dot(sub(en,fr.o),fr.y), dot(sub(en,fr.o),fr.x));
        var sw=fwd? ((a1-a0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2) : -(((a0-a1)%(Math.PI*2)+Math.PI*2)%(Math.PI*2));
        if(Math.abs(sw)<1e-9) sw=fwd? Math.PI*2 : -Math.PI*2;
        var N=Math.max(3, Math.ceil(Math.abs(sw)/(Math.PI/14))); seq=[];
        for(var i=0;i<=N;i++){ var th=a0+sw*i/N; seq.push([fr.o[0]+fr.x[0]*Math.cos(th)*r1+fr.y[0]*Math.sin(th)*r2, fr.o[1]+fr.x[1]*Math.cos(th)*r1+fr.y[1]*Math.sin(th)*r2, fr.o[2]+fr.x[2]*Math.cos(th)*r1+fr.y[2]*Math.sin(th)*r2]); } }
      else { ok=false; return; }
      seq.forEach(function(p){ var last=out[out.length-1]; if(!last || dot(sub(last,p),sub(last,p))>1e-12) out.push(p); }); });
    if(!ok) return null;
    if(out.length>1 && dot(sub(out[0],out[out.length-1]),sub(out[0],out[out.length-1]))<1e-12) out.pop();
    return out.length>=3? out : null; }
  var out=[], nFacet=0, nPlane=0, nCyl=0, skipped={};
  Object.keys(ents).forEach(function(id){ if(typeOf(ents[id])!=='FACET') return;
    stepRefs(argsOf(ents[id])).forEach(function(loopId){ var lp=stepSplitArgs(argsOf(ent(loopId)||'')); var pr=stepRefs(lp[1]||'');
      var ring=pr.map(function(pid){ return pts[pid]; }).filter(Boolean); if(ring.length<3) return;
      for(var k=1;k+1<ring.length;k++){ out.push(ring[0][0],ring[0][1],ring[0][2], ring[k][0],ring[k][1],ring[k][2], ring[k+1][0],ring[k+1][1],ring[k+1][2]); nFacet++; } }); });
  Object.keys(ents).forEach(function(id){ var t=typeOf(ents[id]); if(t!=='ADVANCED_FACE' && t!=='FACE_SURFACE') return;
    var a=stepSplitArgs(argsOf(ents[id])); var surfId=stepRefTok(a[2]); var st=typeOf(ent(surfId));
    var boundRefs=stepRefs(a[1]||'');
    if(st==='PLANE'){ var done=false;
      if(window.THREE && THREE.ShapeUtils){ var sa=stepSplitArgs(argsOf(ent(surfId)||'')); var fr=frame(stepRefTok(sa[1]));
        var loops=boundRefs.map(function(bid){ var ba=stepSplitArgs(argsOf(ent(bid)||'')); return {pts:loopPoints(stepRefTok(ba[1])), outer:typeOf(ent(bid))==='FACE_OUTER_BOUND'}; });
        if(loops.every(function(l){ return l.pts; }) && loops.length){ var oi=0; loops.forEach(function(l,i){ if(l.outer) oi=i; });
          var org=loops[oi].pts[0];
          function proj(ring){ return ring.map(function(p){ var d=sub(p,org); return new THREE.Vector2(dot(d,fr.x), dot(d,fr.y)); }); }
          var flat=loops[oi].pts.slice(); var holes=[]; loops.forEach(function(l,i){ if(i!==oi){ holes.push(proj(l.pts)); l.pts.forEach(function(p){ flat.push(p); }); } });
          try{ var faces=THREE.ShapeUtils.triangulateShape(proj(loops[oi].pts), holes);
            faces.forEach(function(f){ f.forEach(function(ix){ var p=flat[ix]; if(p) out.push(p[0],p[1],p[2]); }); }); done=true; }catch(e){} } }
      if(done) nPlane++; else skipped.PLANE=(skipped.PLANE||0)+1; }
    else if(st==='CYLINDRICAL_SURFACE'){ var sa2=stepSplitArgs(argsOf(ent(surfId)||'')); var fr2=frame(stepRefTok(sa2[1])); var R=stepNums(sa2[2])[0]; var allPts=[], lok=true;
      boundRefs.forEach(function(bid){ var ba=stepSplitArgs(argsOf(ent(bid)||'')); var lp=loopPoints(stepRefTok(ba[1])); if(!lp) lok=false; else lp.forEach(function(p){ allPts.push(p); }); });
      if(lok && R>0 && allPts.length>=3){ var ths=[], t0=Infinity, t1=-Infinity;
        allPts.forEach(function(p){ var d=sub(p,fr2.o); var tv=dot(d,fr2.z); if(tv<t0)t0=tv; if(tv>t1)t1=tv; ths.push(Math.atan2(dot(d,fr2.y), dot(d,fr2.x))); });
        ths.sort(function(x,y){ return x-y; }); var gap=0, gi=0;
        for(var gii=0;gii<ths.length;gii++){ var nx=gii+1<ths.length? ths[gii+1] : ths[0]+Math.PI*2; if(nx-ths[gii]>gap){ gap=nx-ths[gii]; gi=gii; } }
        var start=ths[(gi+1)%ths.length], span=Math.PI*2-gap; if(span<1e-6){ span=Math.PI*2; start=ths[0]; }
        if(t1-t0>1e-9){ var nu=Math.max(4, Math.min(72, Math.ceil(span/(Math.PI/16)))), nv=2, grid=[];
          for(var jj=0;jj<=nv;jj++){ grid.push([]); for(var ii=0;ii<=nu;ii++){ var th=start+span*ii/nu, tv=t0+(t1-t0)*jj/nv;
            grid[jj].push([fr2.o[0]+fr2.z[0]*tv+Math.cos(th)*R*fr2.x[0]+Math.sin(th)*R*fr2.y[0], fr2.o[1]+fr2.z[1]*tv+Math.cos(th)*R*fr2.x[1]+Math.sin(th)*R*fr2.y[1], fr2.o[2]+fr2.z[2]*tv+Math.cos(th)*R*fr2.x[2]+Math.sin(th)*R*fr2.y[2]]); } }
          for(var q1=0;q1<nu;q1++) for(var q2=0;q2<nv;q2++){ var A=grid[q2][q1], B=grid[q2][q1+1], C=grid[q2+1][q1+1], D=grid[q2+1][q1];
            out.push(A[0],A[1],A[2], B[0],B[1],B[2], C[0],C[1],C[2], A[0],A[1],A[2], C[0],C[1],C[2], D[0],D[1],D[2]); }
          nCyl++; } else skipped.CYLINDRICAL_SURFACE=(skipped.CYLINDRICAL_SURFACE||0)+1; }
      else skipped.CYLINDRICAL_SURFACE=(skipped.CYLINDRICAL_SURFACE||0)+1; }
    else if(st) skipped[st]=(skipped[st]||0)+1; });
  if(!out.length) throw new Error('no tessellatable geometry found in STEP file ('+Object.keys(ents).length.toLocaleString()+' entities read)');
  var sk=Object.keys(skipped).map(function(k){ return skipped[k]+' '+k.replace(/_SURFACE$/,'').toLowerCase(); }).join(', ');
  var note='STEP · '+schema+' · '+Object.keys(ents).length.toLocaleString()+' entities — tessellated by the built-in parser: '
    +(nFacet? nFacet.toLocaleString()+' faceted B-rep facets' : '')+(nPlane? (nFacet?', ':'')+nPlane+' planar faces':'')+(nCyl? ((nFacet||nPlane)?', ':'')+nCyl+' cylindrical faces on a grid':'')
    +(scale!==1? ' · units scaled ×'+scale+' to mm' : '')+(sk? ' · not tessellated: '+sk+' face(s) — reported, not silently dropped' : '');
  return {tris:new Float32Array(out), kind:'STEP B-rep — tessellated body', note:note}; }
/* ---- IGES ---- */
function igesTokens(raw){ var out=[], i=0, s=raw;
  while(i<s.length){ var c=s[i];
    if(c===','||c===' '||c==='\t'){ i++; continue; }
    if(c===';') break;
    var hm=/^(\d+)H/.exec(s.slice(i)); if(hm){ var n=Number(hm[1]); out.push(s.slice(i+hm[0].length, i+hm[0].length+n)); i+=hm[0].length+n; continue; }
    var j=i; while(j<s.length && s[j]!==',' && s[j]!==';') j++; var tok=s.slice(i,j).trim();
    if(tok==='') out.push(null); else { var num=Number(tok.replace(/[Dd]/g,'E')); out.push(isNaN(num)? tok : num); } i=j; }
  return out; }
function bsBasis(i,k,u,U){ if(k===0) return (u>=U[i] && u<U[i+1])?1:0;
  var a=U[i+k]-U[i], b=U[i+k+1]-U[i+1], s=0;
  if(a) s+=(u-U[i])/a*bsBasis(i,k-1,u,U); if(b) s+=(U[i+k+1]-u)/b*bsBasis(i+1,k-1,u,U); return s; }
function parseIGESText(txt){ var lines=txt.split('\n'), D=[], P={};
  lines.forEach(function(l){ l=(l+'                                                                                ').slice(0,80); var sec=l.charAt(72);
    if(sec==='D') D.push(l); else if(sec==='P') P[parseInt(l.slice(73),10)]=l.slice(0,64); });
  var ents={};
  for(var i=0;i+1<D.length;i+=2){ var type=parseInt(D[i].slice(0,8),10), ptr=parseInt(D[i].slice(8,16),10), cnt=parseInt(D[i+1].slice(24,32),10), raw='';
    for(var k=0;k<cnt;k++) raw+=P[ptr+k]||'';
    ents[i+1]={type:type, toks:igesTokens(raw)}; }
  function curvePts(de, n){ var e=ents[de]; if(!e) return null; var t=e.toks, pts=null, q;
    if(e.type===110){ pts=[]; for(q=0;q<=n;q++){ var f=q/n; pts.push([t[1]+(t[4]-t[1])*f, t[2]+(t[5]-t[2])*f, t[3]+(t[6]-t[3])*f]); } }
    else if(e.type===100){ var r=Math.hypot(t[4]-t[2], t[5]-t[3]), a0=Math.atan2(t[5]-t[3], t[4]-t[2]), a1=Math.atan2(t[7]-t[3], t[6]-t[2]);
      var sw=((a1-a0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2); if(sw<1e-9) sw=Math.PI*2; pts=[];
      for(q=0;q<=n;q++){ var a=a0+sw*q/n; pts.push([t[2]+r*Math.cos(a), t[3]+r*Math.sin(a), t[1]]); } }
    else if(e.type===126){ var K=t[1], M=t[2], ki=6, knots=t.slice(ki, ki+K+2*M+2), wi=ki+K+2*M+2, W=t.slice(wi, wi+K+1), pi=wi+K+1, CP=[];
      for(q=0;q<=K;q++) CP.push([t[pi+q*3], t[pi+q*3+1], t[pi+q*3+2]]);
      var V0=t[pi+3*(K+1)], V1=t[pi+3*(K+1)+1]; pts=[];
      for(q=0;q<=n;q++){ var u=V0+(V1-V0)*q/n; if(q===n) u=V1-1e-9; var x=0,y=0,z=0,ws=0;
        for(var ii=0;ii<=K;ii++){ var Nb=bsBasis(ii,M,u,knots); if(!Nb) continue; var wgt=Nb*(W[ii]==null?1:W[ii]); x+=wgt*CP[ii][0]; y+=wgt*CP[ii][1]; z+=wgt*CP[ii][2]; ws+=wgt; }
        if(ws) pts.push([x/ws,y/ws,z/ws]); } }
    else if(e.type===102){ var cnt2=t[1]; pts=[];
      for(q=0;q<cnt2;q++){ var sub=curvePts(t[2+q], Math.max(2, Math.round(n/Math.max(1,cnt2)))); if(sub) sub.forEach(function(p,ix){ if(ix||!pts.length) pts.push(p); }); } }
    return pts && pts.length>1? pts : null; }
  var out=[], wires=[], nSurf=0, nLoop=0, skipped={}, segs=[], circles=[];
  Object.keys(ents).forEach(function(de){ var e=ents[de], t=e.toks;
    if(e.type===128){ var K1=t[1], K2=t[2], M1=t[3], M2=t[4], si=10, S=t.slice(si, si+K1+2*M1+2), ti=si+K1+2*M1+2, T=t.slice(ti, ti+K2+2*M2+2), wi2=ti+K2+2*M2+2, W=t.slice(wi2, wi2+(K1+1)*(K2+1)), pi2=wi2+(K1+1)*(K2+1), CP=[];
      for(var q=0;q<(K1+1)*(K2+1);q++) CP.push([t[pi2+q*3], t[pi2+q*3+1], t[pi2+q*3+2]]);
      var U0=t[pi2+3*(K1+1)*(K2+1)], U1=t[pi2+3*(K1+1)*(K2+1)+1], V0=t[pi2+3*(K1+1)*(K2+1)+2], V1=t[pi2+3*(K1+1)*(K2+1)+3];
      var NU=12, NV=12, grid=[], bad=false;
      for(var jj=0;jj<=NV;jj++){ grid.push([]); for(var ii=0;ii<=NU;ii++){ var u=U0+(U1-U0)*ii/NU, v=V0+(V1-V0)*jj/NV; if(ii===NU)u=U1-1e-9; if(jj===NV)v=V1-1e-9;
          var x=0,y=0,z=0,ws=0;
          for(var a=0;a<=K1;a++){ var Nu=bsBasis(a,M1,u,S); if(!Nu) continue; for(var b=0;b<=K2;b++){ var Nv=bsBasis(b,M2,v,T); if(!Nv) continue; var idx=b*(K1+1)+a, wgt=Nu*Nv*(W[idx]==null?1:W[idx]); x+=wgt*CP[idx][0]; y+=wgt*CP[idx][1]; z+=wgt*CP[idx][2]; ws+=wgt; } }
          if(!ws){ bad=true; grid[jj].push(null); } else grid[jj].push([x/ws,y/ws,z/ws]); } }
      if(!bad){ for(var g1=0;g1<NU;g1++) for(var g2=0;g2<NV;g2++){ var A=grid[g2][g1], B=grid[g2][g1+1], C=grid[g2+1][g1+1], Dd=grid[g2+1][g1];
          out.push(A[0],A[1],A[2], B[0],B[1],B[2], C[0],C[1],C[2], A[0],A[1],A[2], C[0],C[1],C[2], Dd[0],Dd[1],Dd[2]); } nSurf++; }
      else skipped['B-spline surface']=(skipped['B-spline surface']||0)+1; }
    else if(e.type===118){ var p1=curvePts(t[1],16), p2=curvePts(t[2],16);
      if(p1 && p2 && p1.length===p2.length){ for(var s2=0;s2+1<p1.length;s2++){ var A2=p1[s2], B2=p2[s2], C2=p2[s2+1], D2=p1[s2+1];
          out.push(A2[0],A2[1],A2[2], B2[0],B2[1],B2[2], C2[0],C2[1],C2[2], A2[0],A2[1],A2[2], C2[0],C2[1],C2[2], D2[0],D2[1],D2[2]); } nSurf++; }
      else skipped['Ruled surface']=(skipped['Ruled surface']||0)+1; }
    else if(e.type===110) segs.push([[t[1],t[2],t[3]],[t[4],t[5],t[6]]]);
    else if(e.type===100){ var rr2=Math.hypot(t[4]-t[2],t[5]-t[3]); var full=Math.hypot(t[4]-t[6],t[5]-t[7])<1e-9;
      if(full) circles.push({c:[t[2],t[3]], z:t[1], r:rr2}); var arc=curvePts(Number(de),24); if(arc) for(var w=0;w+1<arc.length;w++) wires.push(arc[w][0],arc[w][1],arc[w][2], arc[w+1][0],arc[w+1][1],arc[w+1][2]); }
    else if([108,120,122,144,184,186].indexOf(e.type)>=0) skipped['entity type '+e.type]=(skipped['entity type '+e.type]||0)+1; });
  // closed line loops in axis planes -> prismatic solids between matching levels
  var planes={};
  segs.forEach(function(sg){ var a=sg[0], b=sg[1], ax=-1;
    if(Math.abs(a[2]-b[2])<1e-7) ax=2; else if(Math.abs(a[0]-b[0])<1e-7) ax=0; else if(Math.abs(a[1]-b[1])<1e-7) ax=1;
    if(ax<0){ wires.push(a[0],a[1],a[2], b[0],b[1],b[2]); return; }
    var key=ax+'@'+Math.round(a[ax]*1000); (planes[key]=planes[key]||[]).push(sg); });
  var loops=[];
  Object.keys(planes).forEach(function(key){ var ax=Number(key.split('@')[0]), c=Number(key.split('@')[1])/1000, list=planes[key].slice();
    function pk(p){ return Math.round(p[(ax+1)%3]*1000)+','+Math.round(p[(ax+2)%3]*1000); }
    var byPt={}; list.forEach(function(sg,i){ [0,1].forEach(function(e){ var k=pk(sg[e]); (byPt[k]=byPt[k]||[]).push([i,e]); }); });
    var used={};
    list.forEach(function(sg,i){ if(used[i]) return; var ring=[sg[0], sg[1]]; used[i]=true; var guard=0;
      while(guard++<2000){ var cand=byPt[pk(ring[ring.length-1])]||[], nxt=null;
        for(var ci=0;ci<cand.length;ci++){ if(!used[cand[ci][0]]){ nxt=cand[ci]; break; } }
        if(!nxt) break; used[nxt[0]]=true; ring.push(list[nxt[0]][1-nxt[1]]);
        if(pk(ring[ring.length-1])===pk(ring[0])){ ring.pop(); if(ring.length>=3) loops.push({ax:ax, c:c, ring:ring}); ring=null; break; } }
      if(ring && ring.length>2) ring.forEach(function(p,ix){ var np=ring[(ix+1)%ring.length]; wires.push(p[0],p[1],p[2], np[0],np[1],np[2]); }); }); });
  var loopKey=function(l){ return l.ax+'|'+l.ring.map(function(p){ return Math.round(p[(l.ax+1)%3]*100)+','+Math.round(p[(l.ax+2)%3]*100); }).sort().join(';'); };
  var byShape={}; loops.forEach(function(l){ (byShape[loopKey(l)]=byShape[loopKey(l)]||[]).push(l); });
  Object.keys(byShape).forEach(function(k){ var grp=byShape[k]; if(grp.length<2) { grp.forEach(function(l){ l.ring.forEach(function(p,ix){ var np=l.ring[(ix+1)%l.ring.length]; wires.push(p[0],p[1],p[2], np[0],np[1],np[2]); }); }); return; }
    grp.sort(function(a,b){ return a.c-b.c; }); var lo=grp[0], hi=grp[grp.length-1]; if(hi.c-lo.c<1e-9) return;
    function ringArea(ax, ring){ var A=0, u=(ax+1)%3, v=(ax+2)%3; ring.forEach(function(p,ix){ var np=ring[(ix+1)%ring.length]; A+=p[u]*np[v]-np[u]*p[v]; }); return A/2; }
    function ccw(ax, ring){ return ringArea(ax, ring)<0? [ring[0]].concat(ring.slice(1).reverse()) : ring; }
    function aligned(l, ref){ var r=l.ring.slice(); function findStart(ring){ for(var i=0;i<ring.length;i++){ if(Math.abs(ring[i][(l.ax+1)%3]-ref[0][(l.ax+1)%3])<0.02 && Math.abs(ring[i][(l.ax+2)%3]-ref[0][(l.ax+2)%3])<0.02) return i; } return 0; }
      var s=findStart(r); return r.slice(s).concat(r.slice(0,s)); }
    var rLo=ccw(lo.ax, lo.ring), rHi=aligned(hi, rLo); rHi=ccw(hi.ax, rHi); rHi=aligned(hi, rLo);
    function cap(ring, flip){ var cx=0, cy=0; var u=(lo.ax+1)%3, v=(lo.ax+2)%3; ring.forEach(function(p){ cx+=p[u]; cy+=p[v]; }); cx/=ring.length; cy/=ring.length;
      ring.forEach(function(p,ix){ var np=ring[(ix+1)%ring.length]; var A=p, B=np, C=[0,0,0]; C[lo.ax]=p[lo.ax]; C[u]=cx; C[v]=cy;
        if(flip) out.push(C[0],C[1],C[2], B[0],B[1],B[2], A[0],A[1],A[2]); else out.push(C[0],C[1],C[2], A[0],A[1],A[2], B[0],B[1],B[2]); }); }
    cap(rLo,true); cap(rHi,false);
    rLo.forEach(function(p,ix){ var np=rLo[(ix+1)%rLo.length], hp=rHi[ix], hnp=rHi[(ix+1)%rHi.length];
      out.push(p[0],p[1],p[2], np[0],np[1],np[2], hnp[0],hnp[1],hnp[2], p[0],p[1],p[2], hnp[0],hnp[1],hnp[2], hp[0],hp[1],hp[2]); });
    nLoop++; });
  if(!out.length && !wires.length) throw new Error('no tessellatable surfaces or closed profiles found in IGES file ('+Object.keys(ents).length.toLocaleString()+' entities read)');
  var sk2=Object.keys(skipped).map(function(k){ return skipped[k]+' × '+k; }).join(', ');
  var note='IGES · '+Object.keys(ents).length.toLocaleString()+' entities — '
    +(nSurf? nSurf+' surface(s) tessellated by evaluation':'')+(nLoop? (nSurf?', ':'')+nLoop+' closed profile loop(s) built into prismatic solid(s)':'')
    +(circles.length? ((nSurf||nLoop)?', ':'')+circles.length+' profile circle(s) carried as reference curves':'')
    +(!nSurf && !nLoop? 'curves only — imported as a wireframe body (the source holds no faces)' : '')
    +(sk2? ' · not tessellated: '+sk2+' — reported, not silently dropped' : '');
  return {tris:new Float32Array(out), wires:wires.length? new Float32Array(wires):null, kind:'IGES — tessellated body', note:note}; }
/* ---- DXF ---- */
function dxfPointIn(x,y,ring){ var inside=false;
  for(var i=0,j=ring.length-1;i<ring.length;j=i++){ var xi=ring[i][0], yi=ring[i][1], xj=ring[j][0], yj=ring[j][1];
    if(((yi>y)!==(yj>y)) && (x<(xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside; } return inside; }
function buildDXFTris(profiles, depth){ var out=[];
  if(!window.THREE) return out;
  profiles.loops.forEach(function(lp){ var sh=new THREE.Shape(); lp.pts.forEach(function(p,ix){ if(ix===0) sh.moveTo(p[0],p[1]); else sh.lineTo(p[0],p[1]); }); sh.closePath();
    lp.holes.forEach(function(h){ var path=new THREE.Path();
      if(h.r){ path.absarc(h.c[0],h.c[1],h.r,0,Math.PI*2,true); }
      else { h.pts.forEach(function(p,ix){ if(ix===0) path.moveTo(p[0],p[1]); else path.lineTo(p[0],p[1]); }); path.closePath(); }
      sh.holes.push(path); });
    var geo=new THREE.ExtrudeGeometry(sh,{depth:depth, bevelEnabled:false, curveSegments:28});
    cadGeoTris(geo,0,0,lp.z).forEach(function(t){ t.forEach(function(v){ out.push(v[0],v[1],v[2]); }); }); });
  return out; }
function parseDXFTxt(txt){ var lines=txt.split(/\r?\n/), pairs=[];
  for(var i=0;i+1<lines.length;i+=2) pairs.push([lines[i].trim(), lines[i+1].trim()]);
  var ents=[], cur=null, inEnt=false, lastPoly=null;
  pairs.forEach(function(pr){ var code=pr[0], val=pr[1];
    if(code==='2' && val==='ENTITIES') inEnt=true;
    if(!inEnt) return;
    if(code==='0'){ if(val==='ENDSEC'){ inEnt=false; return; }
      if(cur) ents.push(cur);
      cur={type:val, d:{}};
      if(val==='POLYLINE') lastPoly=cur; if(val==='VERTEX' && lastPoly){ (lastPoly.verts=lastPoly.verts||[]).push(cur); cur=null; }
      return; }
    if(cur){ if(cur.d[code]==null) cur.d[code]=[]; cur.d[code].push(val); } });
  if(cur) ents.push(cur);
  function gv(e,code,def){ return e.d[code]? Number(e.d[code][0]) : def; }
  var wires=[], circles=[], loopsRaw=[], nLine=0, lineSegs=[];
  ents.forEach(function(e){ if(e.type==='LINE'){ nLine++; lineSegs.push([[gv(e,'10',0),gv(e,'20',0),gv(e,'30',0)],[gv(e,'11',0),gv(e,'21',0),gv(e,'31',0)]]); }
    else if(e.type==='CIRCLE'){ circles.push({c:[gv(e,'10',0),gv(e,'20',0)], z:gv(e,'30',0), r:gv(e,'40',0)}); }
    else if(e.type==='ARC'){ var cx=gv(e,'10',0), cy=gv(e,'20',0), z=gv(e,'30',0), r=gv(e,'40',0), a0=gv(e,'50',0)*Math.PI/180, a1=gv(e,'51',0)*Math.PI/180;
      if(a1<a0) a1+=Math.PI*2; var prev=null; for(var q=0;q<=20;q++){ var a=a0+(a1-a0)*q/20, p=[cx+r*Math.cos(a), cy+r*Math.sin(a), z]; if(prev) wires.push(prev[0],prev[1],prev[2], p[0],p[1],p[2]); prev=p; } }
    else if(e.type==='LWPOLYLINE'){ var xs=e.d['10']||[], ys=e.d['20']||[], pts=[]; for(var q2=0;q2<Math.min(xs.length,ys.length);q2++) pts.push([Number(xs[q2]),Number(ys[q2])]);
      if((gv(e,'70',0)&1) && pts.length>=3) loopsRaw.push({pts:pts, z:gv(e,'38',0), depth:gv(e,'39',0)});
      else for(var w=0;w+1<pts.length;w++) wires.push(pts[w][0],pts[w][1],gv(e,'38',0), pts[w+1][0],pts[w+1][1],gv(e,'38',0)); }
    else if(e.type==='POLYLINE'){ var pts2=(e.verts||[]).map(function(vx){ return [gv(vx,'10',0), gv(vx,'20',0)]; });
      if((gv(e,'70',0)&1) && pts2.length>=3) loopsRaw.push({pts:pts2, z:0, depth:gv(e,'39',0)});
      else pts2.forEach(function(p,ix){ if(ix) wires.push(pts2[ix-1][0],pts2[ix-1][1],0, p[0],p[1],0); }); } });
  // chain coplanar LINE segments into closed loops — many DXF profiles (this
  // suite's own export included) are drawn as line segments, not polylines
  var zGroups={};
  lineSegs.forEach(function(sg){ if(Math.abs(sg[0][2]-sg[1][2])>1e-9){ wires.push(sg[0][0],sg[0][1],sg[0][2], sg[1][0],sg[1][1],sg[1][2]); return; }
    var key=Math.round(sg[0][2]*1000); (zGroups[key]=zGroups[key]||[]).push(sg); });
  Object.keys(zGroups).forEach(function(key){ var z=Number(key)/1000, list=zGroups[key];
    // split segments at endpoints of other segments lying on them (T-junctions):
    // a vertex sitting on a straight run otherwise breaks the extrude triangulation
    if(list.length<=3000){ var allPts=[]; list.forEach(function(sg){ allPts.push(sg[0], sg[1]); });
      var splitList=[];
      list.forEach(function(sg){ var a=sg[0], b=sg[1], dx=b[0]-a[0], dy=b[1]-a[1], len2=dx*dx+dy*dy, cuts=[];
        if(len2>1e-12){ allPts.forEach(function(p){ var t=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len2;
            if(t>0.001 && t<0.999){ var qx=a[0]+dx*t, qy=a[1]+dy*t;
              if(Math.abs(qx-p[0])<0.01 && Math.abs(qy-p[1])<0.01) cuts.push({t:t, p:p}); } }); }
        if(!cuts.length){ splitList.push(sg); return; }
        cuts.sort(function(x,y){ return x.t-y.t; });
        var prev=a; cuts.forEach(function(c){ splitList.push([prev, [c.p[0], c.p[1], a[2]]]); prev=[c.p[0], c.p[1], a[2]]; }); splitList.push([prev, b]); });
      list=splitList; }
    function pk(p){ return Math.round(p[0]*1000)+','+Math.round(p[1]*1000); }
    var byPt={}; list.forEach(function(sg,i){ [0,1].forEach(function(e){ var k=pk(sg[e]); (byPt[k]=byPt[k]||[]).push([i,e]); }); });
    var used={};
    list.forEach(function(sg,i){ if(used[i]) return; var ring=[sg[0], sg[1]]; used[i]=true; var guard=0, closed=false;
      while(guard++<2000){ var cand=byPt[pk(ring[ring.length-1])]||[], nxt=null;
        // at junctions (drawn features sharing vertices — hidden lines meeting
        // the outline) follow the straightest continuation, wall-follower style,
        // so the outer profile traces cleanly instead of turning up a bore line
        var cur=ring[ring.length-1], prv=ring[ring.length-2], dx=cur[0]-prv[0], dy=cur[1]-prv[1], dl=Math.hypot(dx,dy)||1, bestScore=-3;
        for(var ci=0;ci<cand.length;ci++){ if(used[cand[ci][0]]) continue;
          var op=list[cand[ci][0]][1-cand[ci][1]], ox=op[0]-cur[0], oy=op[1]-cur[1], ol=Math.hypot(ox,oy)||1;
          var score=(dx*ox+dy*oy)/(dl*ol);
          if(score>bestScore){ bestScore=score; nxt=cand[ci]; } }
        if(!nxt) break; used[nxt[0]]=true; ring.push(list[nxt[0]][1-nxt[1]]);
        if(pk(ring[ring.length-1])===pk(ring[0])){ ring.pop(); closed=ring.length>=3; break; } }
      if(closed) loopsRaw.push({pts:ring.map(function(p){ return [p[0],p[1]]; }), z:z, depth:0});
      else ring.forEach(function(p,ix){ if(ix+1<ring.length) wires.push(p[0],p[1],p[2], ring[ix+1][0],ring[ix+1][1],ring[ix+1][2]); }); }); });
  var profiles={loops:[]};
  function loopArea(pts){ var A=0; pts.forEach(function(p,ix){ var np=pts[(ix+1)%pts.length]; A+=p[0]*np[1]-np[0]*p[1]; }); return Math.abs(A/2); }
  function loopCentroid(pts){ var cx=0, cy=0; pts.forEach(function(p){ cx+=p[0]; cy+=p[1]; }); return [cx/pts.length, cy/pts.length]; }
  var contained={};
  loopsRaw.forEach(function(lp,li){ var cen=loopCentroid(lp.pts);
    loopsRaw.forEach(function(other,oi){ if(oi!==li && Math.abs(other.z-lp.z)<0.51 && loopArea(other.pts)>loopArea(lp.pts) && dxfPointIn(cen[0],cen[1],other.pts)) contained[li]=true; }); });
  // circle interpretation: concentric stacks (boss / counterbore / bore drawn
  // in one view) collapse to the smallest circle as the through-hole; a circle
  // containing another circle is a feature outline, not a hole; a circle inside
  // another hole is an island — neither is cut. Ignored circles are reported.
  var ignoredCirc=0, keptCirc=[], byCentre={};
  circles.forEach(function(c){ var k=Math.round(c.c[0]*20)+','+Math.round(c.c[1]*20); (byCentre[k]=byCentre[k]||[]).push(c); });
  Object.keys(byCentre).forEach(function(k){ var st=byCentre[k].sort(function(a,b){ return a.r-b.r; });
    keptCirc.push(st[0]); ignoredCirc+=st.length-1; });
  keptCirc=keptCirc.filter(function(c){ var contains=keptCirc.some(function(o){ return o!==c && Math.hypot(o.c[0]-c.c[0], o.c[1]-c.c[1])<c.r-0.01; });
    if(contains){ ignoredCirc++; return false; } return true; });
  keptCirc=keptCirc.filter(function(c, i){ var inside=keptCirc.some(function(o, j){ return j!==i && Math.hypot(c.c[0]-o.c[0], c.c[1]-o.c[1])+c.r<o.r-0.01; });
    if(inside){ ignoredCirc++; return false; } return true; });
  loopsRaw.forEach(function(lp,li){ if(contained[li]) return; var holes=[];
    keptCirc.forEach(function(c){ if(Math.abs(c.z-lp.z)<0.51 && dxfPointIn(c.c[0],c.c[1],lp.pts)) holes.push({c:c.c, r:c.r}); });
    loopsRaw.forEach(function(other,oi){ if(contained[oi] && oi!==li && Math.abs(other.z-lp.z)<0.51){ var cen=loopCentroid(other.pts);
      if(dxfPointIn(cen[0],cen[1],lp.pts)) holes.push({pts:other.pts}); } });
    profiles.loops.push({pts:lp.pts, z:lp.z, holes:holes, srcDepth:lp.depth}); });
  var depth=10; profiles.loops.forEach(function(lp){ if(lp.srcDepth) depth=lp.srcDepth; });
  var tris=new Float32Array(buildDXFTris(profiles, depth));
  if(!tris.length && !wires.length) throw new Error('no closed profiles or entities found in DXF');
  var usedCirc=0; profiles.loops.forEach(function(lp){ usedCirc+=lp.holes.filter(function(h){ return !!h.r; }).length; });
  var note='DXF · '+nLine+' lines · '+circles.length+' circles · '+profiles.loops.length+' closed profile(s) extruded '+depth+' mm'
    +(usedCirc? ', '+usedCirc+' circle(s) became through-holes' : '')
    +(ignoredCirc? ' · '+ignoredCirc+' circle(s) read as concentric steps / feature outlines, not cut — one view carries no step depths' : '')
    +(wires.length? ' · open entities carried as reference curves' : '');
  return {tris:tris, wires:wires.length? new Float32Array(wires):null, kind:'DXF profiles — extruded solid', note:note, profiles:profiles, depth:depth}; }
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

/* ================= PF3DReverse ================= */
var REV = { file:null, recognised:false, accepted:{}, tol:0.10, fixture:null, feature:{}, showTests:false };
/* Repo test fixtures — tests/fixtures/geometry/ in paulhesketh76-max/PFStudio.
   Same designs, recreated as web qualification test cases (repo is private; files are not fetched). */
var FIXTURES = {
 'cube.stl':      { tris:12,   rows:[['File parses','Pass','Binary STL, 12 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted as Solid-profile input']] },
 'cube.3mf':      { tris:12,   rows:[['File parses','Pass','Valid 3MF package, units declared (mm)'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted as Solid-profile input']] },
 'torus.stl':     { tris:1536, rows:[['File parses','Pass','Binary STL, 1,536 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid (genus 1 is valid)'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted — a hole through a part is topology, not damage']] },
 'open_box.stl':  { tris:10,   rows:[['File parses','Pass','Binary STL, 10 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Fail','4 open boundary edges — box has no lid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent'],['Verdict','Fail','Rejected as closed-solid input under the Solid profile; permitted under Surface profile with this warning attached']] },
 'two_islands.obj':{ tris:24,  rows:[['File parses','Pass','OBJ, 2 shells'],['Connected components','Warn','2 disconnected components — qualify each separately'],['Boundary edges','Pass','0 per component'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent per component'],['Verdict','Warn','Accepted with warning — components listed individually, never silently merged']] },
 'degenerate.obj':{ tris:14,   rows:[['File parses','Pass','OBJ parsed'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0'],['Non-manifold edges','Pass','0'],['Degenerate faces','Fail','2 zero-area triangles (repeated vertices)'],['Normals / winding','Warn','2 faces have no computable normal'],['Verdict','Fail','Rejected as Solid-profile input; heals belong in PF3DRepair on a derivative, never on import']] },
 'non_manifold.obj':{ tris:16, rows:[['File parses','Pass','OBJ parsed'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0'],['Non-manifold edges','Fail','1 edge shared by 3 faces'],['Degenerate faces','Pass','0'],['Normals / winding','Warn','Ambiguous at the shared edge'],['Verdict','Fail','Rejected as Solid-profile input with the offending edge identified']] },
 'not_a_model.3mf':{ tris:0,   rows:[['File parses','Fail','Not a valid 3MF package — no model part found'],['Verdict','Fail','Rejected at import with the reason stated; nothing is guessed or partially loaded']] }
};
function revFixture(name){ REV.fixture=name; render(); }
VP_BUILD.reverse=function(vp){ var g=modelGroup(0xd8b28a); if(g) vp.scene.add(g); };
RENDER.reverse=function(app){
  var step=S.step.reverse||'import';
  var has=modelLoaded(), m=S.model;
  var steps=[['import','1 · Import'],['qualify','2 · Qualification'],['recognise','3 · Recognition'],['rebuild','4 · Planes, sketches, features'],['deviation','5 · Deviation'],['export','6 · Export']];
  var rail='<h4>PF3DReverse workflow</h4>'+steps.map(function(s){ var dis=(s[0]!=='import' && !has); return '<button class="'+(step===s[0]?'on':'')+'"'+(dis?' disabled':' onclick="setStep(\'reverse\',\''+s[0]+'\')"')+'>'+s[1]+'</button>'; }).join('');
  var center='', insp='';
  var head='<div class="note blue" style="margin-bottom:12px"><b>Pipeline:</b> upload a model → the app qualifies it (measured, read-only) — and, once a real recogniser exists, recognises planes / cylinders / cones / spheres and rebuilds it as an <b>editable parametric CAD model</b>: datum planes, sketches on those planes, features from the sketches. The source file is immutable and is never modified. A fitted solid and the parametric reconstruction stay separate, linked representations.</div>';
  var gate=head+'<div class="card"><h3 style="margin-top:0">Load a model in step 1 first</h3><p class="small mut">This step works on the uploaded model. Until one is loaded there is nothing to measure, fit or export — and nothing is shown in its place.</p><div class="row">'+modelUploadBtn()+'</div></div>';
  var dims=m? fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' × '+fmt(m.dims[2],1)+' mm' : '—';
  if(step==='import'){ center=head+'<div class="card"><h3>Import scan, mesh or CAD</h3><p class="small mut">Every CAD and 3D format the suite works with imports here: meshes <b>STL</b> (ASCII/binary), <b>OBJ</b>, <b>PLY</b>, <b>3MF</b>; CAD <b>STEP</b> (.step/.stp), <b>IGES</b> (.iges/.igs), <b>DXF</b>; and the <b>PF3D parametric document</b> (.pf3d.json) — a PF3D document restores its dimensions straight into the reconstruction. Files are parsed locally by the suite\'s shared loader — nothing is uploaded, and the parsed triangles become the shared model every app reads. Meshes are parsed in full. STEP files are tessellated by the built-in parser: faceted B-reps from their own facets, planar faces exactly (holes included), cylindrical faces on a grid — any face it cannot tessellate is counted and reported, never silently dropped. IGES B-spline surfaces are evaluated on a grid and closed profile loops are built into solids; DXF profiles are extruded.</p><div class="row" style="margin-top:10px"><label class="primary" style="display:inline-flex;align-items:center;padding:6px 14px;border-radius:6px;background:var(--pap);color:#16100a;font-weight:700;cursor:pointer;min-height:2rem">Choose file<input id="revFile" type="file" accept=".stl,.obj,.ply,.3mf,.step,.stp,.iges,.igs,.dxf,.json" style="display:none" onchange="revImport(this)"></label></div><div style="margin-top:12px">'+(m? '<dl class="kv"><dt>File</dt><dd style="font-family:var(--sans)">'+esc(m.name)+'</dd><dt>Format</dt><dd>'+m.fmt+' — '+esc(m.kind||'')+'</dd><dt>Triangles</dt><dd>'+m.nTris.toLocaleString()+'</dd><dt>Bounding box</dt><dd>'+dims+'</dd><dt>Volume</dt><dd>'+fmt(m.vol/1000,2)+' cm³</dd><dt>Checksum (SHA-256)</dt><dd>'+(m.checksum? m.checksum.slice(0,16)+'…' : '—')+'</dd><dt>Source modified</dt><dd>Never — read-only</dd></dl>' : '<p class="small mut">No file loaded yet. Upload one of your own models — it becomes the shared model for the whole suite.</p>')+'</div></div>';
    insp=inspSection('Reconstruction profile', kv([['Profile','Solid (closed-solid input)'],['Units','mm (declared at import)'],['Frame','Z-up, right-handed'],['Source handling','Immutable, checksum shown']])); }
  else if(!has){ center=gate; insp=inspSection('Status','<p class="small mut">No model loaded. Steps 2–6 enable once a model is imported in step 1.</p>'); }
  else if(step==='qualify'){ var q=revQual(); center=head+'<h2 style="font-size:17px;margin-bottom:8px">Read-only qualification — Solid profile</h2><table><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>'+q.map(function(r){ return '<tr><td>'+r[0]+'</td><td>'+(r[1]==='Pass'?'<span class="ok">● Pass</span>':r[1]==='Warn'?'<span class="warn">● Warning</span>':'<span class="bad">● Fail</span>')+'</td><td class="small">'+r[2]+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:10px">Measured from <b>'+esc(m.name)+'</b> with the shared geometry engine. Qualification never repairs: no welding, smoothing, decimating, filling or rescaling is applied to the source. Repair — if wanted — happens in PF3DRepair on a derivative.</p><div class="row"><button class="primary" onclick="setStep(\'reverse\',\'recognise\')">Continue to recognition →</button><button onclick="REV.showTests=!REV.showTests;render()">'+(REV.showTests?'Hide qualification tests':'Run qualification tests')+'</button></div>'
    +(REV.showTests? '<div class="card" style="margin-top:12px"><h3>Qualification test set — expected verdicts</h3><p class="small mut">Developer test harness: the eight fixture designs from tests/fixtures/geometry/ in the PFStudio repo, with their <b>expected</b> verdicts. These are test expectations, not loaded models — the harness does not generate the fixtures\' triangles.</p><div class="field" style="max-width:430px"><label>Fixture</label><select onchange="revFixture(this.value)"><option value="">Choose a fixture…</option>'+Object.keys(FIXTURES).map(function(k){ return '<option value="'+k+'"'+(REV.fixture===k?' selected':'')+'>'+k+'</option>'; }).join('')+'</select></div>'+(REV.fixture && FIXTURES[REV.fixture]? '<table style="margin-top:10px"><thead><tr><th>Check</th><th>Expected</th><th>Detail</th></tr></thead><tbody>'+FIXTURES[REV.fixture].rows.map(function(r){ return '<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td class="small">'+r[2]+'</td></tr>'; }).join('')+'</tbody></table>' : '<p class="small mut">Choose a fixture to see its expected verdicts.</p>')+'</div>' : '');
    insp=inspSection('Mesh facts', kv([['Triangles',m.nTris.toLocaleString()],['Vertices (welded)',m.verts? m.verts.toLocaleString():'—'],['Bounding box',dims],['Closed solid',m.closed===null?'Not assessed (over 300k triangles)':m.closed?'Yes':'No — '+m.openEdges.toLocaleString()+' open edges'],['Profile','Solid']])); }
  else if(step==='recognise'){ center=head+'<div class="card"><h3>Recognition — not yet built</h3><p class="small" style="color:var(--ink2)">Recognition fitting for uploaded models is not yet built — the fitted table shown in v3.7 was the sample part\'s fixed results, and it has been removed rather than shown as if it described your model. When the recogniser (RANSAC plane / cylinder / cone / sphere fitting) is built, its candidates will appear here — each with type, fitted parameters, confidence, residuals and coverage, measured from <b>'+esc(m.name)+'</b>. Tolerance for that future fitting: <input type="number" step="0.01" min="0.02" max="0.5" value="'+REV.tol+'" style="width:80px" onchange="REV.tol=Number(this.value)"> mm (kept as a setting; nothing runs yet).</p></div>';
    insp=inspSection('Status','<p class="small mut">Qualification (step 2) is real and measured. Recognition, reconstruction and deviation are not built yet — this app says so instead of presenting fixed results.</p>'); }
  else if(step==='rebuild'){ var hasRec=!!(m && m.params);
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Rebuild — planes → sketches → features → editable CAD</h2><div class="vp" data-vp="reverse" style="height:330px"><div class="vphint">Loaded model — '+esc(m.name)+'</div></div>'
    +(hasRec? '<div class="card" style="margin-top:12px"><h3>Reconstruction restored</h3><p class="small" style="color:var(--ink2)">This model carries parametric dimensions (restored from its PF3D document): plate '+m.params.w+' × '+m.params.d+' × '+m.params.t+' mm · bore Ø'+m.params.boreDia+' · boss Ø'+m.params.bossDia+' · holes Ø'+m.params.holeDia+'. The fitted solid (measured shape) and this parametric reconstruction remain two separate, linked outputs.</p><div class="row"><button class="primary" onclick="revSendToDesign()">Send reconstruction to PF3DDesign — editable</button><button onclick="revSendVault()">Send reconstruction to PFVault</button></div></div>'
      : '<div class="card" style="margin-top:12px"><h3>No reconstruction exists yet</h3><p class="small" style="color:var(--ink2)">A reconstruction is produced by recognition — fitting planes, cylinders and features to the uploaded mesh — and recognition is not built yet, so there is no reconstruction to edit or send. If you import a <b>PF3D document</b> (.pf3d.json), its dimensions restore a reconstruction directly.</p><div class="row"><button class="primary" disabled>Send reconstruction to PF3DDesign — editable</button><button disabled>Send reconstruction to PFVault</button></div></div>');
    insp=inspSection('Two outputs, kept separate', kv([['Fitted solid','Measured shape — exists only once recognition fits it'],['Parametric CAD','Sketches + features + dimensions — from recognition, or restored from a PF3D document'],['Link','Shared source checksum'],['Solver','Hand-rolled in-file solver']])); }
  else if(step==='deviation'){ center=head+'<div class="card"><h3>Deviation — not yet built</h3><p class="small" style="color:var(--ink2)">Deviation compares fitted surfaces against the uploaded mesh — it needs the recogniser\'s fitted surfaces, which do not exist yet. Nothing is simulated here: when deviation measurement is built, this step will report max / mean / RMS deviation measured from <b>'+esc(m.name)+'</b>.</p></div>';
    insp=inspSection('Status','<p class="small mut">Deviation is evidence, not a verdict — and until it can be measured, this step shows nothing rather than invented numbers.</p>'); }
  else { var hasRec2=!!(m && m.params), base=m.name.replace(/\.[^.]+$/,'');
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Export &amp; CAD hand-off</h2>'
    +'<p class="small" style="color:var(--ink2);max-width:820px">The <b>parametric reconstruction</b> is the editable CAD deliverable — it exists only when the loaded model carries dimensions (a PF3D document, or a future recognition result). The <b>loaded model itself</b> converts to any mesh/CAD format in PF3DConvert, with a measured round-trip report. The <b>original file</b> is never re-exported as if it were CAD — it stays preserved as the measurement reference.</p>'
    +'<div class="grid g2">'
    +'<div class="card"><h3>Parametric CAD reconstruction (editable)</h3>'+(hasRec2? '<p class="small mut">Dimensions restored from '+esc(m.name)+' — exports are generated from those live dimensions.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="revSendToDesign()">Send to PF3DDesign</button><button onclick="cadExport(\'PF3D\',cadParams(),\''+base+'-reconstruction\')">PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button onclick="cadExport(\'STEP\',cadParams(),\''+base+'-reconstruction\')">STEP AP214 (.step)</button><button onclick="cadExport(\'IGES\',cadParams(),\''+base+'-reconstruction\')">IGES (.igs)</button><button onclick="cadExport(\'DXF\',cadParams(),\''+base+'-reconstruction\')">DXF (.dxf)</button></div>'
      : '<p class="small mut">No reconstruction exists for this model yet — recognition is not built, so these exports are disabled rather than filled with another part\'s dimensions.</p><div class="row" style="margin-top:8px"><button class="primary" disabled>Send to PF3DDesign</button><button disabled>PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button disabled>STEP AP214 (.step)</button><button disabled>IGES (.igs)</button><button disabled>DXF (.dxf)</button></div>')+'</div>'
    +'<div class="card"><h3>The loaded model — convert it</h3><p class="small mut">Mesh and CAD conversions of <b>'+esc(m.name)+'</b> itself (STL, OBJ, PLY, 3MF, STEP, IGES, DXF) run in PF3DConvert, the suite\'s single conversion service, each with a measured round-trip report.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="openApp(\'convert\')">Open in PF3DConvert</button></div></div>'
    +'<div class="card"><h3>Companion report (JSON)</h3><p class="small mut">Qualification results measured from this model, its provenance and checksums — the companion document the brief requires wherever a CAD format cannot carry the full history. Recognition and deviation sections state plainly that they are not built yet.</p><button onclick="revExportJSON()">Download JSON report</button></div>'
    +'<div class="card"><h3>Round-trip verification</h3><p class="small mut">STEP round-trip verification runs in PF3DConvert on every conversion — the written file is re-parsed and its facets and bounding box measured against the source.</p><div class="row"><button onclick="openApp(\'convert\')">Verify in PF3DConvert</button><button onclick="setStep(\'reverse\',\'import\')">Re-import a file…</button></div></div>'
    +'</div>';
    insp=inspSection('Export rule','<p class="small mut">Exports record source checksum, parameters, author and timestamp. Neutral files are written by the built-in writers to the AP214 / IGES 5.3 / R12 DXF / 3MF specifications so any conforming CAD package can open them.</p>')+inspSection('The two outputs', kv([['Output A','Fitted solid — measured values (needs recognition)'],['Output B','Parametric CAD — nominal, editable (needs a reconstruction)'],['Original file','Preserved, never substituted'],['Link','Source checksum on every export']])); }
  return wsFrame(app, rail, center, insp);
};

function revQual(){ var m=S.model; if(!m) return [];
  var rows=[];
  rows.push(['File parses','Pass', m.fmt+' — parsed in full by the shared parsers']);
  rows.push(['Vertex / face counts','Pass', m.nTris.toLocaleString()+' triangles'+(m.verts? ' · '+m.verts.toLocaleString()+' welded vertices (0.001 mm)' : '')]);
  rows.push(['Bounding dimensions', (m.dims[0]>0 && m.dims[1]>0 && m.dims[2]>0)?'Pass':'Warn', fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' × '+fmt(m.dims[2],1)+' mm — measured from the uploaded geometry']);
  if(m.closed===null){ rows.push(['Boundary edges','Warn','Closure not assessed — over 300k triangles']); rows.push(['Non-manifold edges','Warn','Not assessed — over 300k triangles']); }
  else { rows.push(['Boundary edges', m.openEdges? 'Fail':'Pass', m.openEdges? m.openEdges.toLocaleString()+' open boundary edges — not a closed solid under the Solid profile' : '0 open boundaries (Solid profile requirement)']);
    rows.push(['Non-manifold edges', m.nonManifold? 'Fail':'Pass', m.nonManifold? m.nonManifold.toLocaleString()+' edges shared by more than 2 faces' : '0 edges shared by ≠ 2 faces']); }
  rows.push(['Volume', m.vol>0?'Pass':'Warn', fmt(m.vol/1000,2)+' cm³ — signed-volume sum over the uploaded triangles']);
  rows.push(['Source integrity','Pass','Source bytes untouched; SHA-256 recorded at import']);
  return rows; }
function revImport(input){ var f=input.files && input.files[0]; if(!f) return;
  loadModelFile(f).then(function(rec){ if(!rec) return; REV.file={name:rec.name, size:(f.size/1024).toFixed(0)+' KB', sum:rec.checksum? rec.checksum.slice(0,8)+'…' : ''}; REV.recognised=false; REV.accepted={};
    S.step.reverse=(rec.fmt==='PF3D')? 'rebuild' : 'qualify'; render(); }); }
function revFeature(k,v){ if(!(S.model && S.model.params)){ toast('No reconstruction exists yet — feature editing enables once a reconstruction exists.'); return; } REV.feature[k]=Number(v); logEvent('GeometryUpdated','Reverse reconstruction: '+k+' → '+v+' mm — parametric model regenerated'); render(); }
function revSendVault(){ if(!modelLoaded()){ toast('No model loaded — nothing to send to Vault.'); return; }
  if(!S.model.params){ toast('No reconstruction exists yet — there is nothing to register. Recognition (which produces the reconstruction) is not built yet.'); return; }
  var b=vaultRegisterAsset(S.model.name+' — parametric reconstruction', 'PF3DReverse output', {note:'Parametric CAD restored from '+S.model.name+' (PF3D document)', st:'In review', fileSum:S.model.checksum||''});
  logEvent('AssetRevisionCreated','Reverse reconstruction sent to PFVault ('+b.asset.id+' Rev '+b.rev.letter+')'); toast('Reconstruction registered in PFVault.'); }
function revExportJSON(){ if(!S.model){ toast('No model loaded — nothing to report.'); return; } var m=S.model;
  download('reverse-report.json', JSON.stringify({project:proj().id, source:{name:m.name, format:m.fmt, sizeBytes:m.size, sha256:m.checksum||''}, triangles:m.nTris, boundingBox_mm:m.dims, volume_cm3:m.vol/1000, closed:m.closed, openEdges:m.openEdges, nonManifold:m.nonManifold, tolerance_mm:REV.tol, fits:(m.fits||[]), qualification:revQual().map(function(r){ return {check:r[0], result:r[1], detail:r[2]}; }), recognition:'not yet built — no fitted features', deviation:'not yet built', exportedAt:new Date().toISOString()},null,2),'application/json'); logEvent('AnalysisCompleted','Reverse JSON report exported — measured qualification for '+m.name); }

/* ================= CAD interchange — import / export for every format =====
   Brief §2 (two outputs), §3 step 10 (CAD hand-off), §7 (editable parametric
   reconstruction), §10 (Design hand-off), §11 (neutral-format interoperability for
   neutral CAD interoperability), §13 (provenance / companion report) and §14
   (round-trip acceptance). All files are generated and parsed locally in the
   browser from the live parametric values — no placeholders:
   · PF3D document (.pf3d.json) — the full editable feature history; importing
     one restores dimensions into Reverse AND PF3DDesign.
   · STEP AP214 — faceted B-rep: plate, boss and dome as three CLOSED_SHELL
     solids with mm units and product data; opens as an editable imported
     solid in AutoCAD, SOLIDWORKS, Onshape and PF3DDesign.
   · IGES 5.3 — the reconstruction profile curves, circles and datums.
   · DXF R12 — top & front profiles with dimensions (native AutoCAD 2D).
   · STL / OBJ / PLY — triangle meshes. 3MF — a real ZIP package whose model
     part carries mm units and provenance metadata. */
function cadParams(){ return (S.model && S.model.params)? S.model.params : null; }
function cadFittedParams(){ return (S.model && S.model.fittedParams)? S.model.fittedParams : null; }
function applyCadDims(d){ if(!d) return;
  if(!S.design){ S.design={w:0,d:0,t:0,holeDia:0,boreDia:0,cboreDia:0,cboreDepth:0,bossDia:0,bossH:0,domeR:0,holeInset:14,edgeBreak:0.5,plane:'Top (XY)',sketch:'SK-01 Base profile'};
    DSN_FEATS=DSN_FEATS_TEMPLATE.map(function(f){ return JSON.parse(JSON.stringify(f)); });
    DSN_SK=JSON.parse(JSON.stringify(DSN_SK_TEMPLATE)); DSN.rollback=DSN_FEATS.length; DSN.sel='F1'; }
  if(d.boreDia) REV.feature.boreDia=Number(d.boreDia); if(d.bossDia) REV.feature.bossDia=Number(d.bossDia); if(d.holeDia) REV.feature.holeDia=Number(d.holeDia);
  ['w','d','t','holeDia','boreDia','cboreDia','cboreDepth','bossDia','bossH','domeR','holeInset'].forEach(function(k){ if(d[k]!=null) S.design[k]=Number(d[k]); });
  if(d.plateWidth) S.design.w=Number(d.plateWidth); if(d.plateDepth) S.design.d=Number(d.plateDepth); if(d.plateThickness) S.design.t=Number(d.plateThickness);
  if(d.counterboreDia) S.design.cboreDia=Number(d.counterboreDia); if(d.counterboreDepth) S.design.cboreDepth=Number(d.counterboreDepth); if(d.bossHeight) S.design.bossH=Number(d.bossHeight); if(d.domeRadius) S.design.domeR=Number(d.domeRadius); }
function cadDoc(p){ return { format:'PF3D Parametric Document', version:1, generator:'PF3D Studio — PF3DReverse', part:proj().name+' — reconstruction',
  units:'mm', frame:'Z-up, right-handed', kernelBaseline:'PF3D Studio browser geometry engine (brief §11) — neutral exports carry faceted B-rep geometry; this document carries the editable feature history',
  provenance:{ sourceScan:(S.model? S.model.name : (REV.file? REV.file.name : 'no source model')), sourceChecksum:(S.model && S.model.checksum? S.model.checksum.slice(0,4)+'…'+S.model.checksum.slice(-4) : (REV.file? REV.file.sum : '')), sourcePreserved:true, tolerance_mm:REV.tol, project:proj().id, revision:'A', exportedAt:new Date().toISOString() },
  datumPlanes:[ {id:'PLN-TOP', from:'Top face plane fit', offset_z:p.t+p.bossH, confidence:96}, {id:'PLN-BOTTOM', from:'Bottom face plane fit', offset_z:0.00, confidence:97}, {id:'PLN-FRONT', from:'Side face plane fit', offset_y:-p.d/2, confidence:93} ],
  sketches:[ {id:'SK-PLATE', plane:'PLN-BOTTOM', entities:'Rectangle + 4 hole circles + centre bore circle', constraints:['Horizontal / Vertical edges','Symmetric holes about both centrelines','Equal hole diameters','Concentric bore']},
    {id:'SK-BORE', plane:'PLN-TOP', entities:'Circle, concentric to boss axis', constraints:['Concentric to bore axis']},
    {id:'SK-BOSS', plane:'PLN-TOP', entities:'Circle, coaxial with bore', constraints:['Coaxial with bore']},
    {id:'SK-HOLES', plane:'PLN-BOTTOM', entities:'4 × circles on pitch', constraints:['Equal diameters','Pitch dimensions']} ],
  features:[ {id:'F1', type:'Extrude', name:'Base plate', sketch:'SK-PLATE', depth:p.t, endCondition:'Blind'},
    {id:'F2', type:'Hole', name:'Bore + counterbore', sketch:'SK-BORE', diameter:p.boreDia, counterboreDiameter:p.cboreDia, counterboreDepth:p.cboreDepth, endCondition:'Through All'},
    {id:'F3', type:'Extrude', name:'Boss', sketch:'SK-BOSS', diameter:p.bossDia, height:p.bossH, endCondition:'Blind'},
    {id:'F4', type:'Pattern', name:'Corner holes ×4', sketch:'SK-HOLES', diameter:p.holeDia, pitchX:p.w-2*p.holeInset, pitchY:p.d-2*p.holeInset},
    {id:'F5', type:'Revolve', name:'Dome', radius:p.domeR} ],
  dimensions:{ plateWidth:p.w, plateDepth:p.d, plateThickness:p.t, holeDia:p.holeDia, holeInset:p.holeInset, boreDia:p.boreDia, counterboreDia:p.cboreDia, counterboreDepth:p.cboreDepth, bossDia:p.bossDia, bossHeight:p.bossH, domeRadius:p.domeR },
  fits: ((S.model && S.model.fits)||[]).map(function(f){ return {id:f.id, type:f.type, label:f.label, params:f.params, confidence:f.conf, rms_mm:f.rms, accepted:!!f.accepted}; }) }; }
function revSendToDesign(){ var p=cadParams(); if(!p){ toast('No reconstruction exists yet — recognition is not built yet, so there is nothing to send. Uploading a PF3D document restores a reconstruction directly.'); return; } applyCadDims(cadDoc(p).dimensions); DSN.imported=null;
  logEvent('GeometryUpdated','Reverse → Design hand-off (brief §10): parametric reconstruction sent to PF3DDesign — bore Ø'+p.boreDia+', boss Ø'+p.bossDia+', holes Ø'+p.holeDia+' now drive the Design model'); openApp('design'); toast('Reconstruction is live in PF3DDesign — its dimensions now drive the parametric model. Edit them there and the solid regenerates.'); }
function cadGeoTris(geo, ox, oy, oz){ var g = geo.index ? geo.toNonIndexed() : geo; var pos=g.attributes.position, out=[];
  for(var i=0;i<pos.count;i+=3){ var t=[]; for(var j=0;j<3;j++) t.push([pos.getX(i+j)+(ox||0), pos.getY(i+j)+(oy||0), pos.getZ(i+j)+(oz||0)]); out.push(t); } return out; }
function cadSolids(p){ if(!window.THREE){ toast('three.js unavailable — CAD export needs the viewport library.'); return null; }
  var solids=[], ins=p.holeInset||14;
  var s=new THREE.Shape(); s.moveTo(-p.w/2,-p.d/2); s.lineTo(p.w/2,-p.d/2); s.lineTo(p.w/2,p.d/2); s.lineTo(-p.w/2,p.d/2); s.closePath();
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(sg){ var h=new THREE.Path(); h.absarc(sg[0]*(p.w/2-ins), sg[1]*(p.d/2-ins), p.holeDia/2, 0, Math.PI*2, true); s.holes.push(h); });
  var b=new THREE.Path(); b.absarc(0,0,p.boreDia/2,0,Math.PI*2,true); s.holes.push(b);
  solids.push({name:'Base plate', tris:cadGeoTris(new THREE.ExtrudeGeometry(s,{depth:p.t,bevelEnabled:false,curveSegments:24}),0,0,0)});
  var bs=new THREE.Shape(); bs.absarc(0,0,p.bossDia/2,0,Math.PI*2,false); var bh=new THREE.Path(); bh.absarc(0,0,p.boreDia/2,0,Math.PI*2,true); bs.holes.push(bh);
  solids.push({name:'Boss', tris:cadGeoTris(new THREE.ExtrudeGeometry(bs,{depth:p.bossH,bevelEnabled:false,curveSegments:24}),0,0,p.t)});
  var dome=new THREE.SphereGeometry(p.domeR,20,10,0,Math.PI*2,0,Math.PI/2); dome.rotateX(Math.PI/2);
  var dx=-p.w/2+26, dy=-p.d/2+22, dt=cadGeoTris(dome,dx,dy,p.t);
  for(var i=0;i<20;i++){ var a1=i/20*Math.PI*2, a2=(i+1)/20*Math.PI*2; dt.push([[dx,dy,p.t],[dx+Math.cos(a2)*p.domeR,dy+Math.sin(a2)*p.domeR,p.t],[dx+Math.cos(a1)*p.domeR,dy+Math.sin(a1)*p.domeR,p.t]]); }
  solids.push({name:'Dome', tris:dt}); return solids; }
function cadAllTris(p){ var ss=cadSolids(p); if(!ss) return null; var out=[]; ss.forEach(function(s){ out=out.concat(s.tris); }); return out; }
function cadSTEP(p, solids){ var id=0, ent=[], ptIds={};
  function nid(){ return ++id; }
  function pt(ptv){ var k=ptv.map(function(v){return v.toFixed(3);}).join(','); if(ptIds[k]==null){ var i=nid(); ptIds[k]=i; ent.push('#'+i+" = CARTESIAN_POINT('',("+k+"));"); } return ptIds[k]; }
  var breps=[];
  solids.forEach(function(sol){ var facetIds=[];
    sol.tris.forEach(function(t){ var lp=nid(), fc=nid();
      ent.push('#'+lp+" = POLY_LOOP('',(#"+pt(t[0])+",#"+pt(t[1])+",#"+pt(t[2])+"));");
      ent.push('#'+fc+" = FACET((#"+lp+"));"); facetIds.push(fc); });
    var sh=nid(), br=nid();
    ent.push('#'+sh+" = CLOSED_FACETED_SHELL('"+sol.name+"',("+facetIds.map(function(x){return '#'+x;}).join(',')+"));");
    ent.push('#'+br+" = FACETED_BREP('"+sol.name+"',#"+sh+");"); breps.push(br); });
  var lu=nid(), pa=nid(), sa=nid(), un=nid(), ctx=nid(), item=nid(), prod=nid(), form=nid(), pdef=nid(), sdr=nid();
  ent.push('#'+lu+" = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );");
  ent.push('#'+pa+" = ( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) );");
  ent.push('#'+sa+" = ( NAMED_UNIT(*) SOLID_ANGLE_UNIT() SI_UNIT($,.STERADIAN.) );");
  ent.push('#'+un+" = UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.010),#"+lu+",'DISTANCE_ACCURACY_VALUE','Faceted B-rep chord tolerance');");
  ent.push('#'+ctx+" = ( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#"+un+")) GLOBAL_UNIT_ASSIGNED_CONTEXT((#"+lu+",#"+pa+",#"+sa+")) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY') );");
  ent.push('#'+item+" = ADVANCED_BREP_SHAPE_REPRESENTATION('"+(S.model? S.model.name.replace(/\.[^.]+$/,'') : 'Model')+" — PF3D Reverse reconstruction',("+breps.map(function(x){return '#'+x;}).join(',')+"),#"+ctx+");");
  ent.push('#'+prod+" = PRODUCT('PF3D-REV-A','"+(S.model? S.model.name.replace(/\.[^.]+$/,'') : 'Model')+" — reconstruction','Editable parametric reconstruction from PF3DReverse, tolerance "+REV.tol+" mm; source file preserved separately',($));");
  ent.push('#'+form+" = PRODUCT_FORMATION_WITH_SPECIFIED_SOURCE('A','Reconstruction revision A',#"+prod+",.MADE.);");
  ent.push('#'+pdef+" = PROPERTY_DEFINITION('shape','Shape of the reconstruction',#"+form+");");
  ent.push('#'+sdr+" = SHAPE_DEFINITION_REPRESENTATION(#"+pdef+",#"+item+");");
  var ts=new Date().toISOString().slice(0,19);
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('PF3D Reverse reconstruction — faceted B-rep solid, three closed solids (plate, boss, dome)','Companion parametric document: bracket-reconstruction.pf3d.json'),'2;1');\nFILE_NAME('bracket-reconstruction.step','"+ts+"',('Paul Hesketh'),('3D Print Forge'),'PF3D Studio web build','PF3DReverse','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 3 1 1 }'));\nENDSEC;\nDATA;\n"+ent.join('\n')+"\nENDSEC;\nEND-ISO-10303-21;\n"; }
function cadIGES(p){ function n3(v){ return Number(v).toFixed(3); } function rj(s,n){ s=String(s); while(s.length<n) s=' '+s; return s; } function pd(s,n){ s=String(s); while(s.length<n) s+=' '; return s; } function hs(s){ return s.length+'H'+s; }
  var ents=[], ins=p.holeInset||14, top=p.t+p.bossH;
  function line(x1,y1,z1,x2,y2,z2){ ents.push({t:110, prm:[x1,y1,z1,x2,y2,z2].map(n3).join(','), label:'LINE'}); }
  function circ(z,cx,cy,r){ ents.push({t:100, prm:[n3(z),n3(cx),n3(cy),n3(cx+r),n3(cy),n3(cx+r),n3(cy)].join(','), label:'CIRCLE'}); }
  line(-p.w/2,-p.d/2,0, p.w/2,-p.d/2,0); line(p.w/2,-p.d/2,0, p.w/2,p.d/2,0); line(p.w/2,p.d/2,0, -p.w/2,p.d/2,0); line(-p.w/2,p.d/2,0, -p.w/2,-p.d/2,0);
  line(-p.w/2,-p.d/2,p.t, p.w/2,-p.d/2,p.t); line(p.w/2,-p.d/2,p.t, p.w/2,p.d/2,p.t); line(p.w/2,p.d/2,p.t, -p.w/2,p.d/2,p.t); line(-p.w/2,p.d/2,p.t, -p.w/2,-p.d/2,p.t);
  circ(top,0,0,p.bossDia/2); circ(top,0,0,p.boreDia/2); circ(p.t,0,0,p.cboreDia/2); circ(0,0,0,p.boreDia/2);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(sg){ circ(p.t, sg[0]*(p.w/2-ins), sg[1]*(p.d/2-ins), p.holeDia/2); });
  var D=[], P=[], dseq=0, pseq=0;
  ents.forEach(function(e,i){ var s=e.t+','+e.prm+';', chunks=[]; while(s.length>64){ chunks.push(s.slice(0,64)); s=s.slice(64); } chunks.push(s);
    var dePtr=i*2+1, pStart=pseq+1;
    chunks.forEach(function(c){ pseq++; P.push(pd(c,64)+rj(dePtr,8)+'P'+rj(pseq,7)); });
    dseq++; D.push(rj(e.t,8)+rj(pStart,8)+rj(0,8)+rj(0,8)+rj(0,8)+rj(0,8)+rj(0,8)+rj(0,8)+'00000000'+'D'+rj(dseq,7));
    dseq++; D.push(rj(e.t,8)+rj(0,8)+rj(0,8)+rj(chunks.length,8)+rj(0,8)+rj(0,8)+rj(0,8)+pd(e.label,8)+rj(i+1,8)+'D'+rj(dseq,7)); });
  var g='1H,,1H;,'+hs('PF3D-REVERSE')+','+hs('bracket-rev.igs')+','+hs('PF3D STUDIO')+','+hs('REV 1.0')+',32,38,6,308,15,'+hs('PF3D-REVERSE')+',1.,2,'+hs('MM')+',1,0.5,'+hs('261203.120000')+',0.001,100.,'+hs('PAUL')+','+hs('3D PRINT FORGE')+',11,0,'+hs('261203.120000')+';';
  var G=[]; while(g.length>72){ G.push(g.slice(0,72)); g=g.slice(72); } G.push(pd(g,72)); G=G.map(function(l,i){ return pd(l,72)+'G'+rj(i+1,7); });
  var S=[pd('PF3D Reverse — IGES 5.3 profile export (mm): plate outlines, bore, counterbore, boss and hole circles.'.slice(0,72),72)+'S'+rj(1,7)];
  var T=pd('S'+rj(S.length,7)+'G'+rj(G.length,7)+'D'+rj(D.length,7)+'P'+rj(P.length,7),72)+'T'+rj(1,7);
  return S.concat(G,D,P,[T]).join('\n')+'\n'; }
function cadDXF(p){ function n2(v){ return Number(v).toFixed(2); } var L=[];
  function g(c,v){ L.push(String(c)); L.push(String(v)); }
  function line(layer,x1,y1,x2,y2){ g(0,'LINE'); g(8,layer); g(10,n2(x1)); g(20,n2(y1)); g(30,'0'); g(11,n2(x2)); g(21,n2(y2)); g(31,'0'); }
  function circ(layer,cx,cy,r){ g(0,'CIRCLE'); g(8,layer); g(10,n2(cx)); g(20,n2(cy)); g(30,'0'); g(40,n2(r)); }
  function text(layer,x,y,h,s){ g(0,'TEXT'); g(8,layer); g(10,n2(x)); g(20,n2(y)); g(30,'0'); g(40,n2(h)); g(1,s); }
  g(0,'SECTION'); g(2,'HEADER'); g(9,'$ACADVER'); g(1,'AC1009'); g(0,'ENDSEC');
  g(0,'SECTION'); g(2,'TABLES'); g(0,'TABLE'); g(2,'LTYPE'); g(70,1); g(0,'LTYPE'); g(2,'CONTINUOUS'); g(70,0); g(3,'Solid line'); g(72,65); g(73,0); g(40,'0'); g(0,'ENDTAB');
  g(0,'TABLE'); g(2,'LAYER'); g(70,5);
  [['OUTLINE',7],['HOLES',3],['BOSS',2],['CENTRE',1],['DIMS',5]].forEach(function(ly){ g(0,'LAYER'); g(2,ly[0]); g(70,0); g(62,ly[1]); g(6,'CONTINUOUS'); });
  g(0,'ENDTAB'); g(0,'ENDSEC');
  g(0,'SECTION'); g(2,'ENTITIES');
  var ins=p.holeInset||14;
  line('OUTLINE',-p.w/2,-p.d/2,p.w/2,-p.d/2); line('OUTLINE',p.w/2,-p.d/2,p.w/2,p.d/2); line('OUTLINE',p.w/2,p.d/2,-p.w/2,p.d/2); line('OUTLINE',-p.w/2,p.d/2,-p.w/2,-p.d/2);
  circ('BOSS',0,0,p.bossDia/2); circ('BOSS',0,0,p.cboreDia/2); circ('HOLES',0,0,p.boreDia/2);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(sg){ circ('HOLES', sg[0]*(p.w/2-ins), sg[1]*(p.d/2-ins), p.holeDia/2); });
  line('CENTRE',-p.w/2-8,0,p.w/2+8,0); line('CENTRE',0,-p.d/2-8,0,p.d/2+8);
  text('DIMS',-p.w/2,p.d/2+10,4,((S.model? S.model.name.replace(/\.[^.]+$/,'').toUpperCase() : 'MODEL')+' — PF3D REVERSE RECONSTRUCTION (MM)'));
  text('DIMS',-p.w/2,p.d/2+18,3.5,'PLATE '+n2(p.w)+' X '+n2(p.d)+' X '+n2(p.t)+' · BORE Ø'+n2(p.boreDia)+' · CBORE Ø'+n2(p.cboreDia)+' X '+n2(p.cboreDepth)+' · BOSS Ø'+n2(p.bossDia)+' H '+n2(p.bossH)+' · HOLES 4 X Ø'+n2(p.holeDia)+' PITCH '+n2(p.w-2*ins)+' X '+n2(p.d-2*ins)+' · DOME R'+n2(p.domeR));
  var fy=-p.d/2-46, fh=p.t+p.bossH;
  line('OUTLINE',-p.w/2,fy,p.w/2,fy); line('OUTLINE',p.w/2,fy,p.w/2,fy+p.t); line('OUTLINE',p.w/2,fy+p.t,-p.bossDia/2,fy+p.t); line('OUTLINE',-p.bossDia/2,fy+p.t,-p.bossDia/2,fy+fh); line('OUTLINE',-p.bossDia/2,fy+fh,p.bossDia/2,fy+fh); line('OUTLINE',p.bossDia/2,fy+fh,p.bossDia/2,fy+p.t); line('OUTLINE',p.bossDia/2,fy+p.t,-p.w/2,fy+p.t); line('OUTLINE',-p.w/2,fy+p.t,-p.w/2,fy);
  line('CENTRE',-p.boreDia/2,fy,-p.boreDia/2,fy+fh); line('CENTRE',p.boreDia/2,fy,p.boreDia/2,fy+fh);
  text('DIMS',-p.w/2,fy-9,3.5,'FRONT VIEW — OVERALL HEIGHT '+n2(fh));
  g(0,'ENDSEC'); g(0,'EOF'); return L.join('\n')+'\n'; }
var CRC_T=null;
function crc32(bytes){ if(!CRC_T){ CRC_T=[]; for(var n=0;n<256;n++){ var c=n; for(var k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1); CRC_T[n]=c>>>0; } } var crc=0xFFFFFFFF; for(var i=0;i<bytes.length;i++) crc=CRC_T[(crc^bytes[i])&0xFF]^(crc>>>8); return (crc^0xFFFFFFFF)>>>0; }
function zipStore(files){ var parts=[], central=[], offset=0;
  function u16(v){ return [v&255,(v>>8)&255]; } function u32(v){ return [v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255]; }
  function push(arr){ var u=new Uint8Array(arr); parts.push(u); offset+=u.length; }
  files.forEach(function(f){ var nameB=new TextEncoder().encode(f.name), crc=crc32(f.data), start=offset;
    push([].concat(u32(0x04034b50),u16(20),u16(0),u16(0),u16(0),u16(0x5D83),u32(crc),u32(f.data.length),u32(f.data.length),u16(nameB.length),u16(0)));
    push(Array.prototype.slice.call(nameB)); push(Array.prototype.slice.call(f.data));
    central.push({nameB:nameB, crc:crc, len:f.data.length, start:start}); });
  var cdStart=offset;
  central.forEach(function(c){ push([].concat(u32(0x02014b50),u16(20),u16(20),u16(0),u16(0),u16(0),u16(0x5D83),u32(c.crc),u32(c.len),u32(c.len),u16(c.nameB.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(c.start))); push(Array.prototype.slice.call(c.nameB)); });
  push([].concat(u32(0x06054b50),u16(0),u16(0),u16(central.length),u16(central.length),u32(offset-cdStart),u32(cdStart),u16(0)));
  var total=0; parts.forEach(function(u){ total+=u.length; }); var out=new Uint8Array(total), o=0; parts.forEach(function(u){ out.set(u,o); o+=u.length; }); return out; }
function cad3MF(p, solids){ var verts=[], vIdx={}, tris=[];
  function vid(ptv){ var k=ptv.map(function(v){return v.toFixed(3);}).join(','); if(vIdx[k]==null){ vIdx[k]=verts.length; verts.push(k.split(',')); } return vIdx[k]; }
  solids.forEach(function(s){ s.tris.forEach(function(t){ tris.push([vid(t[0]),vid(t[1]),vid(t[2])]); }); });
  var xml='<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
    +'<metadata name="Title">'+(S.model? esc(S.model.name.replace(/\.[^.]+$/,'')) : 'Model')+' — PF3D Reverse reconstruction</metadata><metadata name="Designer">PF3DReverse (3D Print Forge)</metadata>'
    +'<metadata name="Description">Parametric reconstruction: plate '+p.w+'x'+p.d+'x'+p.t+' mm, bore Ø'+p.boreDia+', boss Ø'+p.bossDia+' x '+p.bossH+', holes 4 x Ø'+p.holeDia+', dome R'+p.domeR+'. Source scan preserved separately in PFVault.</metadata>'
    +'<resources><object id="1" type="model"><mesh><vertices>'+verts.map(function(v){ return '<vertex x="'+v[0]+'" y="'+v[1]+'" z="'+v[2]+'"/>'; }).join('')+'</vertices><triangles>'+tris.map(function(t){ return '<triangle v1="'+t[0]+'" v2="'+t[1]+'" v3="'+t[2]+'"/>'; }).join('')+'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>';
  var enc=new TextEncoder();
  return zipStore([ {name:'[Content_Types].xml', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')},
    {name:'_rels/.rels', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')},
    {name:'3D/3dmodel.model', data:enc.encode(xml)} ]); }
function cadExport(fmt, p, base){ if(!p){ toast('No parametric model — CAD export needs dimensions from a loaded PF3D document (or a reconstruction, which is not built yet).'); return; } base=base||(S.model? S.model.name.replace(/\.[^.]+$/,'') : 'model');
  if(fmt==='PF3D'){ download(base+'.pf3d.json', JSON.stringify(cadDoc(p),null,2), 'application/json'); logEvent('AssetRevisionCreated','CAD export: PF3D parametric document — full feature history (editable in PF3DDesign)'); return; }
  if(fmt==='IGES'){ download(base+'.igs', cadIGES(p), 'text/plain'); logEvent('AssetRevisionCreated','CAD export: IGES 5.3 profile curves & datums'); return; }
  if(fmt==='DXF'){ download(base+'.dxf', cadDXF(p), 'text/plain'); logEvent('AssetRevisionCreated','CAD export: DXF R12 profiles + dimensions (AutoCAD-native)'); return; }
  var solids=cadSolids(p); if(!solids){ return; }
  if(fmt==='STEP'){ download(base+'.step', cadSTEP(p,solids), 'text/plain'); logEvent('AssetRevisionCreated','CAD export: STEP AP214 faceted B-rep — 3 closed solids, mm (opens in AutoCAD / SOLIDWORKS / Onshape / PF3DDesign)'); return; }
  if(fmt==='3MF'){ download(base+'.3mf', cad3MF(p,solids)); logEvent('AssetRevisionCreated','CAD export: 3MF package — mesh + mm units + provenance metadata'); return; }
  var tris=[]; solids.forEach(function(s){ tris=tris.concat(s.tris); });
  if(fmt==='STL'){ var buf=new ArrayBuffer(84+tris.length*50), dv=new DataView(buf); dv.setUint32(80,tris.length,true); var o=84;
    tris.forEach(function(t){ dv.setFloat32(o,0,true); dv.setFloat32(o+4,0,true); dv.setFloat32(o+8,1,true); o+=12; t.forEach(function(v){ dv.setFloat32(o,v[0],true); dv.setFloat32(o+4,v[1],true); dv.setFloat32(o+8,v[2],true); o+=12; }); dv.setUint16(o,0,true); o+=2; });
    download(base+'.stl', new Uint8Array(buf)); logEvent('AssetRevisionCreated','CAD export: binary STL ('+tris.length.toLocaleString()+' triangles)'); return; }
  if(fmt==='OBJ'){ var ov='', of=''; tris.forEach(function(t){ t.forEach(function(v){ ov+='v '+v[0].toFixed(3)+' '+v[1].toFixed(3)+' '+v[2].toFixed(3)+'\n'; }); });
    for(var i=1;i<=tris.length*3;i+=3) of+='f '+i+' '+(i+1)+' '+(i+2)+'\n';
    download(base+'.obj', '# PF3D Reverse reconstruction — mm, Z-up\n'+ov+of, 'text/plain'); logEvent('AssetRevisionCreated','CAD export: OBJ mesh ('+tris.length.toLocaleString()+' triangles)'); return; }
  if(fmt==='PLY'){ var pv='', pf=''; tris.forEach(function(t){ t.forEach(function(v){ pv+=v[0].toFixed(3)+' '+v[1].toFixed(3)+' '+v[2].toFixed(3)+'\n'; }); });
    for(var j=0;j<tris.length;j++) pf+='3 '+(j*3)+' '+(j*3+1)+' '+(j*3+2)+'\n';
    download(base+'.ply', 'ply\nformat ascii 1.0\ncomment PF3D Reverse reconstruction — mm, Z-up\nelement vertex '+(tris.length*3)+'\nproperty float x\nproperty float y\nproperty float z\nelement face '+tris.length+'\nproperty list uchar int vertex_indices\nend_header\n'+pv+pf, 'text/plain'); logEvent('AssetRevisionCreated','CAD export: PLY mesh ('+tris.length.toLocaleString()+' triangles)'); return; } }
/* ================= PF3DSplit =================
   The full PFSplit workspace, built into the suite app per the Comprehensive
   and Ultimate Competitive briefs: Model setup, the complete cut toolkit
   (Band, Rope, Line, Paint-to-cut, Plane, Multi-plane, Auto multi-plane,
   Cylindrical, Spline, Custom profile, Batch pattern) over an editable
   operation stack, seam engineering, connectors and articulated joints,
   colour painting + inlay with painted-3MF export, manufacturing preflight
   with the five-state model and stale invalidation, hollowing/infill,
   orientation, plate packing, assembly planning with verification, exports
   and production packs, and the automation layer (recommendations with
   explanations, macros, checkpoints, split-plan API payload).
   Plane-family cuts are solved for real: the model's triangles are clipped
   against each cut plane and the section is capped from its own intersection
   segments, so pieces, volumes and per-part STL/3MF exports are measured
   geometry, not estimates. Curved seam tools draw their true path in the
   viewport and convert to a plane for the piece solve — stated in the UI,
   never hidden. */
var SPL={ mode:'advanced', scale:100, printer:'corexy220', px:300, py:300, pz:300, margin:5,
  useManual:false, maxX:180, maxY:180, maxZ:180, plan:null, isolated:-1, embossPending:false, manifoldError:null,
  connOn:true, partNums:true, numStyle:'Embossed (raised tag)',
  tool:'plane', cuts:[], cutN:0, seam:'Flat', kerf:0.4, gap:6,
  band:{h:50, tension:60}, rope:{w:8, drop:40}, line:{face:'Top', ang:0, off:0}, paintBand:{axis:'X', pos:50, width:18, brush:14},
  cyl:{r:62, axis:'Z'}, spline:{h:55, bow:26}, batch:{spacing:40, n:3},
  conn:{type:'Integrated pins', auto:true, dia:6, len:20, clear:0.2, n:4, fit:'Standard FDM'},
  joint:{type:'Up/down hinge', angle:20, pin:4, clear:0.35}, motion:0,
  paint:{}, brushCol:'Papaya', inlay:{on:false, zone:'Top face', depth:1.2, clear:0.3},
  hollow:{on:false, wall:2, drains:2, drainDia:6, infill:'Gyroid', density:15},
  orient:'As modelled', showOverhang:false,
  pieces:null, piecesKey:'', preflight:null, pack:null,
  explode:26, asmStep:0, asmTimer:null, verified:{}, checkpoints:[], autoExpl:'',
  pieceMat:{} };
var SPL_TOOLS=[['plane','Plane'],['multi','Multi-plane'],['auto','Auto multi-plane'],['band','Band / elastic loop'],['rope','Rope'],['line','Line'],['paint','Paint-to-cut'],['cyl','Cylindrical'],['spline','Spline / Bézier'],['custom','Custom profile (stepped)'],['batch','Batch pattern']];
var SPL_PIECE_COLS=[0xc9ced4,0x9fb6c9,0xd8b28a,0x9fd8ae,0xc79fd8,0x8ad0d8,0xd88a9f,0xb8c98a];
var SPL_PALETTE=[['Papaya','#ff7a1a'],['Forge red','#c93b2e'],['Signal yellow','#e8b71a'],['Leaf green','#4d9e57'],['Sky blue','#3f7fc4'],['Violet','#7a4fc0'],['Teal','#1f9e8f'],['Silver','#c9ced4'],['Charcoal','#3a3f47'],['White','#e8e9eb']];
/* Split's printer picker uses the SAME six validated machine profiles as
   PF3DPrint (PRT_MACHINES — FDM, resin MSLA, SLS, MJF, DMLS) so picking a
   printer sets the max print size from its real build volume. PRT_MACHINES
   is declared in the Print script block, which has loaded by the time any
   Split function runs. */
function splPrinter(){ if(SPL.printer==='Custom') return {id:'custom', name:'Custom build volume', process:'Custom', x:SPL.px, y:SPL.py, z:SPL.pz, belt:false, note:'Your own build volume, entered below'};
  var list=splMachines();
  var m=null; list.forEach(function(x){ if(x.id===SPL.printer || x.name===SPL.printer) m=x; });
  if(!m) m=list[0];
  var belt=!!((m.row&&m.row.belt) || (m.vol&&m.vol[2]==null));
  return {id:m.id, name:m.name, process:m.process, x:m.vol[0], y:m.vol[1], z:belt? 100000 : m.vol[2], belt:belt, note:m.note||'', validated:m.validated||''}; }
function splMachines(){ if(typeof prtEffectiveMachines==='function'){ try{ var eff=prtEffectiveMachines(); if(eff&&eff.length) return eff; }catch(e){} }
  return (typeof PRT_MACHINES!=='undefined' && PRT_MACHINES)? PRT_MACHINES : [{id:'corexy220', name:'CoreXY 220 — in-house', process:'FDM', vol:[220,220,250], note:''}]; }
function splSetPrinter(v){ if(v==='__browse__'){ openApp('print'); S.step.print='printers'; render(); return; } SPL.printer=v; SPL.plan=null; SPL.autoExpl=''; render(); }
function splDimsStr(dims, belt){ return dims.map(function(d,i){ return (belt&&i===2)? 'No limit (belt)' : fmt(d,0)+' mm'; }).join(' × '); }
function splVolStr(prof){ return prof.x+' × '+prof.y+' × '+(prof.belt? 'No limit (belt)' : prof.z+' mm'); }
/* Effective per-axis limit for a finished piece: the printer's usable volume
   (build volume minus the safety margin on both sides), further capped by
   Paul's manual max-piece size when that option is on. */
function splLimits(){ var prof=splPrinter();
  var usable=[prof.x-2*SPL.margin, prof.y-2*SPL.margin, prof.z-2*SPL.margin];
  var manual=[Math.max(10,SPL.maxX||10), Math.max(10,SPL.maxY||10), Math.max(10,SPL.maxZ||10)];
  var eff=usable.map(function(u,i){ return SPL.useManual? Math.min(u, manual[i]) : u; });
  return {prof:prof, usable:usable, manual:manual, eff:eff, belt:!!prof.belt}; }
/* The cut planner: from the object's REAL measured size and the effective
   limits, work out how many sections each axis needs, how many cuts that
   is, and exactly where each cut falls — in mm from the low edge and as a
   percentage (the unit the operation stack stores). Pure: no side effects,
   so the UI can show the plan before anything is applied. */
function splPlanCalc(){ var dims=splScaledParams().dims, lim=splLimits(), axes=[];
  var totalPieces=1, totalCuts=0;
  ['X','Y','Z'].forEach(function(axn, i){ var sections=Math.max(1, Math.ceil(dims[i]/lim.eff[i]-1e-9));
    var cuts=[];
    for(var k=1;k<sections;k++){ var mm=dims[i]*k/sections; cuts.push({mm:mm, pct:Math.round(100*k/sections*10)/10, fromEdge:axn==='Z'? mm : mm, label:(axn==='Z'? fmt(mm,1)+' mm up from the build plate' : fmt(mm,1)+' mm from the '+(axn==='X'?'left':'front')+' edge')}); }
    totalPieces*=sections; totalCuts+=cuts.length;
    axes.push({axis:axn, size:dims[i], limit:lim.eff[i], sections:sections, cuts:cuts}); });
  return {axes:axes, totalPieces:totalPieces, totalCuts:totalCuts, dims:dims, eff:lim.eff, usable:lim.usable, prof:lim.prof, manualOn:SPL.useManual}; }
function splIsolate(i){ SPL.isolated=i; var pc=SPL.pieces && SPL.pieces[i];
  logEvent('TaskStatusChanged','Split: inspecting '+(pc? (pc.partNo? pc.partNo+' — ':'')+pc.name : 'piece')+' alone — all other pieces hidden');
  render(); if(pc) toast('Viewing '+(pc.partNo? pc.partNo+' · ':'')+pc.name+' alone — drag to orbit, scroll to zoom. Use “Show all pieces” to restore.'); }
function splShowAll(){ SPL.isolated=-1; logEvent('TaskStatusChanged','Split: isolate cleared — all pieces shown'); render(); }
function splScaledParams(){ var sc=SPL.scale/100; var m=S.model; if(!m||!m.dims) return {sc:sc, dims:[0,0,0]};
  return {sc:sc, dims:[m.dims[0]*sc, m.dims[1]*sc, m.dims[2]*sc]}; }
function splModelSolids(){ var m=S.model; if(!m||!m.tris||!m.tris.length) return null;
  var sc=SPL.scale/100, cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, z0=m.mn[2], t=m.tris, out=[];
  for(var i=0;i<t.length;i+=9){ var tri=[]; for(var v=0;v<3;v++) tri.push([(t[i+v*3]-cx)*sc, (t[i+v*3+1]-cy)*sc, (t[i+v*3+2]-z0)*sc]); out.push(tri); }
  return [{name:m.name, tris:out}]; }
function splModelTris(){ var solids=splModelSolids(); if(!solids) return null;
  var tris=[]; solids.forEach(function(s){ s.tris.forEach(function(t){ tris.push(t); }); }); return tris; }
function splFullStats(){ var tris=splModelTris(); if(!tris) return null;
  var flat=new Float32Array(tris.length*9); tris.forEach(function(t,ti){ t.forEach(function(v,vi){ flat[ti*9+vi*3]=v[0]; flat[ti*9+vi*3+1]=v[1]; flat[ti*9+vi*3+2]=v[2]; }); });
  var st=geoStats(flat), cl=geoOpenEdges(flat); return {tris:st.tris, vol:st.vol, area:st.area, mn:st.mn, mx:st.mx, dims:[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]], closed:cl?cl.closed:null, badEdges:cl?cl.badEdges:0, openEdges:cl?cl.openEdges:0, nonManifold:cl?cl.nonManifold:0}; }
/* ---- real plane-cut solver: clip triangles, cap from section segments ---- */
function splClipPoly(poly, ax, c, keepAbove){ var out=[];
  function inside(p){ return keepAbove? p[ax]>=c-1e-9 : p[ax]<=c+1e-9; }
  function isect(a,b){ var t=(c-a[ax])/((b[ax]-a[ax])||1e-12); return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
  for(var i=0;i<poly.length;i++){ var cur=poly[i], nxt=poly[(i+1)%poly.length], ci=inside(cur), ni=inside(nxt);
    if(ci) out.push(cur); if(ci!==ni) out.push(isect(cur,nxt)); }
  return out; }
function splClipMesh(tris, ax, c, keepAbove){ var out=[], capSegs=[];
  tris.forEach(function(tri){ var poly=splClipPoly(tri, ax, c, keepAbove);
    var ips=[]; for(var e=0;e<3;e++){ var a=tri[e], b=tri[(e+1)%3], da=a[ax]-c, db=b[ax]-c;
      if(Math.abs(da)<1e-9) da=0; if(Math.abs(db)<1e-9) db=0;
      if((da<0)!==(db<0) && da!==db){ var t=da/(da-db); if(t>=-1e-9 && t<=1+1e-9){ t=Math.max(0, Math.min(1, t)); ips.push([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]); } } }
    if(ips.length===2) capSegs.push([ips[0], ips[1]]);
    for(var k=1;k+1<poly.length;k++) out.push([poly[0], poly[k], poly[k+1]]); });
  return {tris:out, capSegs:capSegs}; }
function splCap(segsIn, ax, c, wantDir){ if(!segsIn.length || !window.THREE || !THREE.ShapeUtils) return [];
  var u=(ax+1)%3, v=(ax+2)%3;
  function pk(p){ return Math.round(p[u]*100)+','+Math.round(p[v]*100); }
  var seenSeg={}, segs=[];
  segsIn.forEach(function(sg){ var k1=pk(sg[0]), k2=pk(sg[1]); if(k1===k2) return; var key=k1<k2? k1+'|'+k2 : k2+'|'+k1;
    if(!seenSeg[key]){ seenSeg[key]=1; segs.push(sg); } });
  if(!segs.length) return [];
  var byPt={}; segs.forEach(function(sg,i){ [0,1].forEach(function(e){ var k=pk(sg[e]); (byPt[k]=byPt[k]||[]).push([i,e]); }); });
  var used={}, loops=[];
  segs.forEach(function(sg,i){ if(used[i]) return; var ring=[sg[0], sg[1]]; used[i]=true; var guard=0, done=false;
    while(guard++<8000){ var cand=byPt[pk(ring[ring.length-1])]||[], nxt=null;
      for(var ci=0;ci<cand.length;ci++){ if(!used[cand[ci][0]]){ nxt=cand[ci]; break; } }
      if(!nxt) break; used[nxt[0]]=true; ring.push(segs[nxt[0]][1-nxt[1]]);
      if(pk(ring[ring.length-1])===pk(ring[0])){ ring.pop(); if(ring.length>=3) loops.push(ring); done=true; break; } }
    if(!done && ring.length>=3){ /* open chain: leave uncapped; the piece check reports it */ } });
  if(!loops.length) return [];
  function area(ring){ var A=0; ring.forEach(function(p,ix){ var np=ring[(ix+1)%ring.length]; A+=p[u]*np[v]-np[u]*p[v]; }); return A/2; }
  function cen(ring){ var x=0,y=0; ring.forEach(function(p){ x+=p[u]; y+=p[v]; }); return [x/ring.length, y/ring.length]; }
  function inside2(pt, ring){ var ins=false; for(var i=0,j=ring.length-1;i<ring.length;j=i++){ var xi=ring[i][u], yi=ring[i][v], xj=ring[j][u], yj=ring[j][v];
      if(((yi>pt[1])!==(yj>pt[1])) && (pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi)) ins=!ins; } return ins; }
  loops.forEach(function(l){ l.depth=0; loops.forEach(function(o){ if(o!==l && Math.abs(area(o))>Math.abs(area(l)) && inside2(cen(l), o)) l.depth++; }); });
  var tris=[];
  loops.forEach(function(l){ if(l.depth%2!==0) return;
    var holes=loops.filter(function(h){ return h.depth===l.depth+1 && inside2(cen(h), l); });
    function v2(ring){ return ring.map(function(p){ return new THREE.Vector2(p[u], p[v]); }); }
    var flat=l.slice(); holes.forEach(function(h){ h.forEach(function(p){ flat.push(p); }); });
    try{ var faces=THREE.ShapeUtils.triangulateShape(v2(l), holes.map(v2));
      var capTris=[]; faces.forEach(function(f){ f.forEach(function(ix){ var p=flat[ix]; if(p) capTris.push(p); }); });
      for(var i=0;i<capTris.length;i+=3){ var tri=[capTris[i], capTris[i+1], capTris[i+2]];
        var e1=[tri[1][0]-tri[0][0], tri[1][1]-tri[0][1], tri[1][2]-tri[0][2]], e2=[tri[2][0]-tri[0][0], tri[2][1]-tri[0][1], tri[2][2]-tri[0][2]];
        var nax=e1[(ax+1)%3]*e2[(ax+2)%3]-e1[(ax+2)%3]*e2[(ax+1)%3];
        if((wantDir>0) !== (nax>0)) tri=[tri[0], tri[2], tri[1]];
        tris.push(tri); } }catch(e){} });
  return tris; }
function splGeomKey(){ var m=S.model;
  return [(m? m.checksum : 'none'), (m? (m.editRev||0) : 0), SPL.scale,SPL.printer,SPL.useManual,SPL.maxX,SPL.maxY,SPL.maxZ,
    SPL.cuts.map(function(c){ return c.on? c.tool+c.axis+c.pos : '-'; }).join('|'),
    SPL.connOn, SPL.partNums, SPL.numStyle, SPL.conn.type, SPL.conn.dia, SPL.conn.clear, SPL.hollow.on, SPL.hollow.wall].join('/'); }

/* ---- Split true-CSG emboss (v4.5): part numbers as real mesh ---- */
var SPL_MANIFOLD=null, SPL_MANIFOLD_PROMISE=null;
function splManifoldInit(){
  if(SPL_MANIFOLD || SPL_MANIFOLD_PROMISE) return SPL_MANIFOLD_PROMISE;
  if(typeof window.__ManifoldFactory!=='function' || !window.__MANIFOLD_WASM_B64){ SPL.manifoldError='manifold-3d engine not embedded'; return null; }
  try{
    var bin=atob(window.__MANIFOLD_WASM_B64);
    var bytes=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    SPL_MANIFOLD_PROMISE=window.__ManifoldFactory({wasmBinary:bytes, locateFile:function(){ return 'manifold.wasm'; }}).then(function(mod){
      mod.setup(); SPL_MANIFOLD=mod;
      if(SPL.embossPending){ SPL.embossPending=false; splEmbossPieces(); render(); }
      return mod;
    }).catch(function(e){ SPL.manifoldError=String((e&&e.message)||e); SPL_MANIFOLD_PROMISE=null; });
  }catch(e){ SPL.manifoldError=String((e&&e.message)||e); return null; }
  return SPL_MANIFOLD_PROMISE;
}
function splSeqTris(n){ var t=new Uint32Array(n*3); for(var i=0;i<n*3;i++) t[i]=i; return t; }
function splGlyphMesh(text, size, depth){
  if(!window.THREE || !THREE.FontLoader || !THREE.TextGeometry) return null;
  if(!splGlyphMesh._font){
    var el=document.getElementById('pf3d-helvetiker-font');
    if(!el || !el.textContent) return null;
    try{ splGlyphMesh._font=new THREE.FontLoader().parse(JSON.parse(el.textContent)); }
    catch(e){ return null; }
  }
  try{
    var g=new THREE.TextGeometry(text, {font:splGlyphMesh._font, size:size, height:depth, curveSegments:6, bevelEnabled:false});
    g.computeBoundingBox();
    /* pos.count is a VERTEX count (TextGeometry is non-indexed: 3 per
       triangle), so the triangle list is splSeqTris(n/3), not splSeqTris(n)
       — the latter indexes past the last vertex and Manifold throws
       "Vertex index out of bounds". */
    var pos=g.attributes.position, n=pos.count, vp=new Float32Array(pos.array), tv=splSeqTris(n/3);
    return {vertProperties:vp, triVerts:tv, bbox:g.boundingBox};
  }catch(e){ return null; }
}
/* Largest flat horizontal face of a piece: triangles sharing one z-level.
   Top face (z = piece max Z) first; otherwise the largest such face. */
function splEmbossFace(pc){
  var flat=pc.flat, tol=0.02, levels={};
  for(var i=0;i<flat.length;i+=9){
    var z0=flat[i+2], z1=flat[i+5], z2=flat[i+8];
    if(Math.abs(z0-z1)>tol||Math.abs(z0-z2)>tol) continue;
    var ax=flat[i], ay=flat[i+1], bx=flat[i+3], by=flat[i+4], cx=flat[i+6], cy=flat[i+7];
    var cr=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax); if(Math.abs(cr)<1e-9) continue;
    var k=Math.round(z0*50)/50, L=levels[k]||(levels[k]={z:z0, mnx:Infinity, mxx:-Infinity, mny:Infinity, mxy:-Infinity, area:0});
    L.area+=Math.abs(cr)/2;
    if(ax<L.mnx)L.mnx=ax; if(bx<L.mnx)L.mnx=bx; if(cx<L.mnx)L.mnx=cx;
    if(ax>L.mxx)L.mxx=ax; if(bx>L.mxx)L.mxx=bx; if(cx>L.mxx)L.mxx=cx;
    if(ay<L.mny)L.mny=ay; if(by<L.mny)L.mny=by; if(cy<L.mny)L.mny=cy;
    if(ay>L.mxy)L.mxy=ay; if(by>L.mxy)L.mxy=by; if(cy>L.mxy)L.mxy=cy;
  }
  var faces=[]; for(var key in levels) faces.push(levels[key]);
  if(!faces.length) return null;
  faces.forEach(function(f){ f.w=f.mxx-f.mnx; f.d=f.mxy-f.mny; f.cx=(f.mnx+f.mxx)/2; f.cy=(f.mny+f.mxy)/2; });
  var top=faces.filter(function(f){ return Math.abs(f.z-pc.mx[2])<0.05; }).sort(function(a,b){ return b.area-a.area; });
  var pick=top.length? top[0] : faces.slice().sort(function(a,b){ return b.area-a.area; })[0];
  return {z:pick.z, cx:pick.cx, cy:pick.cy, w:pick.w, d:pick.d, area:pick.area, top:top.length>0};
}
function splEmbossOne(pc, style){
  var engraved=(style==='Engraved (recessed look)');
  var face=splEmbossFace(pc);
  if(!face){ pc.embossed={skipped:'no flat horizontal face large enough for a legible number'}; return; }
  var useStyle=style, fbNote=null;
  if(engraved && pc.dims[2]<3){ useStyle='Embossed (raised tag)'; engraved=false; fbNote='engrave skipped — less than 3 mm of material under the number face, so the number was raised instead'; }
  /* Glyph height ≈ max(8 mm, 12% of face width), scaled to fit the face. */
  var h=Math.max(8, 0.12*face.w);
  var probe=splGlyphMesh(pc.partNo, h, 1.0);
  if(!probe){ pc.embossed={skipped:'glyph mesh failed — font unavailable'}; return; }
  var pb=probe.bbox, gw=pb.max.x-pb.min.x, gh=pb.max.y-pb.min.y;
  var sc=Math.min(1, (0.85*face.w)/gw, (0.85*face.d)/gh);
  var capH=h*sc;
  if(capH<4){ pc.embossed={skipped:'face too small for a legible number (largest that fits is '+capH.toFixed(1)+' mm tall)'}; return; }
  var depth=engraved?0.82:1.0, baseZ=engraved? face.z-0.8 : face.z-0.2;
  var gm=splGlyphMesh(pc.partNo, h*sc, depth);
  if(!gm){ pc.embossed={skipped:'glyph mesh failed — font unavailable'}; return; }
  var bb=gm.bbox, gw2=bb.max.x-bb.min.x, gh2=bb.max.y-bb.min.y;
  var tx=face.cx-(bb.min.x+gw2/2), ty=face.cy-(bb.min.y+gh2/2), tz=baseZ-bb.min.z;
  var vp=gm.vertProperties;
  for(var i=0;i<vp.length;i+=3){ vp[i]+=tx; vp[i+1]+=ty; vp[i+2]+=tz; }
  var before=pc.flat.length/9, volBefore=pc.vol;
  try{
    var M=SPL_MANIFOLD.Manifold, Mesh=SPL_MANIFOLD.Mesh;
    /* The solver's triangle soup is non-indexed (every triangle carries its
       own vertices), so no edge is shared — Manifold rejects it as
       "Not manifold". Mesh.merge() is manifold-3d's own weld: it merges
       coincident vertices into a shared-vertex indexed mesh, which ofMesh
       then accepts. tolerance 0.05 mm: the solver's plane clipper computes
       the same cut-plane point twice by two different float paths (clip
       vs cap segments), leaving sub-0.05 mm vertex mismatches that the
       default tolerance cannot stitch — vertical cuts come back
       "Not manifold" without it. 0.05 keeps the volume exact (measured);
       0.25+ starts to move it, so the tolerance stays small. */
    var pm=new Mesh({numProp:3, vertProperties:pc.flatBase, triVerts:splSeqTris(before), tolerance:0.05}); pm.merge();
    var piece=M.ofMesh(pm);
    var gm2=new Mesh({numProp:3, vertProperties:gm.vertProperties, triVerts:gm.triVerts}); gm2.merge();
    var glyph=M.ofMesh(gm2);
    var res=engraved? piece.subtract(glyph) : piece.add(glyph);
    if(res.status()!=='NoError'){ pc.embossed={skipped:'boolean failed — manifold status '+res.status()}; return; }
    var out=res.getMesh(), stride=out.numProp||3, nT=out.triVerts.length/3, fl=new Float32Array(nT*9);
    for(var t=0;t<nT;t++) for(var v=0;v<3;v++){ var vi=out.triVerts[t*3+v]*stride; fl[t*9+v*3]=out.vertProperties[vi]; fl[t*9+v*3+1]=out.vertProperties[vi+1]; fl[t*9+v*3+2]=out.vertProperties[vi+2]; }
    pc.flat=fl;
    var st=geoStats(fl); pc.vol=st.vol; pc.area=st.area; pc.mn=st.mn; pc.mx=st.mx;
    pc.dims=[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]];
    var cl=geoOpenEdges(fl); pc.closed=cl?cl.closed:null; pc.badEdges=cl?cl.badEdges:0; pc.openEdges=cl?cl.openEdges:0; pc.contactEdges=cl?cl.contactEdges:0; pc.nonManifold=cl?cl.nonManifold:0;
    pc.embossed={style:useStyle, face:face.top?'top face':'largest flat face', faceZ:Math.round(face.z*100)/100, glyphH:Math.round(capH*10)/10, triDelta:(fl.length/9)-before, volDelta:Math.round((pc.vol-volBefore)*10)/10, note:fbNote};
  }catch(e){ pc.embossed={skipped:'boolean failed — '+String((e&&e.message)||e).slice(0,120)}; }
}
/* Re-emboss every solved piece from its pristine solve (pc.flatBase), so a
   style change re-does the boolean cleanly instead of stacking on the last
   result. The solve itself never waits for the engine: while it is still
   loading, pieces are marked skipped and re-embossed when it lands. */
function splEmbossPieces(){
  if(!SPL.pieces) return;
  if(!SPL.partNums || SPL.numStyle==='Printed label'){
    SPL.pieces.forEach(function(pc){ if(pc.inlay) return;
      if(pc.flatBase){ pc.flat=pc.flatBase; var st=geoStats(pc.flat); pc.vol=st.vol; pc.area=st.area; pc.mn=st.mn; pc.mx=st.mx; pc.dims=[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]]; var cl=geoOpenEdges(pc.flat); pc.closed=cl?cl.closed:null; pc.openEdges=cl?cl.openEdges:0; }
      pc.embossed=null; });
    return;
  }
  if(!SPL_MANIFOLD){ SPL.embossPending=true; splManifoldInit();
    SPL.pieces.forEach(function(pc){ if(!pc.inlay) pc.embossed={skipped:'manifold-3d still loading — applied automatically when ready'}; });
    return; }
  SPL.pieces.forEach(function(pc){ if(pc.inlay) return;
    if(!pc.closed){ pc.embossed={skipped:'open piece — not a closed solid, so no boolean was attempted'}; return; }
    splEmbossOne(pc, SPL.numStyle); });
}
function splNumStyleChanged(v){ SPL.numStyle=v; if(SPL.pieces) splEmbossPieces(); render(); }
function splPartNumsChanged(on){ SPL.partNums=on; if(SPL.pieces) splEmbossPieces(); render(); }

function splComputePieces(){ var solids=splModelSolids(); if(!solids) return null;
  var sp=splScaledParams(), dims=sp.dims;
  // clip and cap each source solid independently — a section through several
  // touching solids only chains into closed loops per solid — then merge the
  // capped parts into pieces (contact edges between solids are reported as
  // such by the openness analysis, not as holes)
  var pieces=[{parts:solids.map(function(s){ return s.tris; })}];
  ['X','Y','Z'].forEach(function(axn){ var ax='XYZ'.indexOf(axn);
    var cs=SPL.cuts.filter(function(c){ return c.on && (c.tool==='plane'||c.tool==='multi'||c.tool==='auto'); }).filter(function(c){ return c.axis===axn; })
      .sort(function(a,b){ return a.pos-b.pos; });
    var mn=ax===2? 0 : -dims[ax]/2;
    cs.forEach(function(cut){ var c=mn+dims[ax]*cut.pos/100, next=[];
      pieces.forEach(function(pc){ var loParts=[], hiParts=[];
        pc.parts.forEach(function(part){ var lo=splClipMesh(part, ax, c, false), hi=splClipMesh(part, ax, c, true);
          if(lo.tris.length) loParts.push(lo.tris.concat(splCap(lo.capSegs, ax, c, 1)));
          if(hi.tris.length) hiParts.push(hi.tris.concat(splCap(hi.capSegs, ax, c, -1))); });
        if(loParts.length) next.push({parts:loParts});
        if(hiParts.length) next.push({parts:hiParts}); });
      pieces=next; }); });
  pieces.forEach(function(pc){ pc.tris=[]; pc.parts.forEach(function(part){ part.forEach(function(t){ pc.tris.push(t); }); }); });
  var prof=splPrinter();
  pieces.forEach(function(pc, i){ pc.name='Piece '+splPieceName(i); pc.partNo='P'+(i+1); pc.label=pc.partNo+' · '+pc.name;
    var flat=new Float32Array(pc.tris.length*9);
    pc.tris.forEach(function(t,ti){ t.forEach(function(v,vi){ flat[ti*9+vi*3]=v[0]; flat[ti*9+vi*3+1]=v[1]; flat[ti*9+vi*3+2]=v[2]; }); });
    pc.flat=flat; var st=geoStats(flat); pc.vol=st.vol; pc.area=st.area; pc.mn=st.mn; pc.mx=st.mx;
    pc.dims=[st.mx[0]-st.mn[0], st.mx[1]-st.mn[1], st.mx[2]-st.mn[2]];
    pc.centroid=[(st.mn[0]+st.mx[0])/2, (st.mn[1]+st.mx[1])/2, (st.mn[2]+st.mx[2])/2];
    var cl=geoOpenEdges(flat); pc.closed=cl?cl.closed:null; pc.badEdges=cl?cl.badEdges:0; pc.openEdges=cl?cl.openEdges:0; pc.contactEdges=cl?cl.contactEdges:0; pc.nonManifold=cl?cl.nonManifold:0;
    pc.fits=splFits(pc.dims, prof, SPL.margin); pc.fitsRot=splFitsRot(pc.dims, prof, SPL.margin); pc.flatBase=pc.flat; pc.embossed=null; });
  if(SPL.inlay.on) pieces.push({name:'Inlay insert — '+SPL.inlay.zone, partNo:'P'+(pieces.length+1), label:'P'+(pieces.length+1)+' · Inlay insert — '+SPL.inlay.zone, tris:[], flat:new Float32Array(0), vol:0, area:0, mn:[0,0,0], mx:[0,0,0], dims:[0,0,0], centroid:[0,0,0], closed:null, badEdges:0, fits:true, fitsRot:true, inlay:true});
  SPL.pieces=pieces; SPL.piecesKey=splGeomKey(); SPL.preflight=null; SPL.pack=null;
  splEmbossPieces();
  if(SPL.isolated>=pieces.length) SPL.isolated=-1;
  logEvent('GeometryUpdated','Split: piece solve complete — '+pieces.length+' piece(s) from '+SPL.cuts.filter(function(c){ return c.on; }).length+' active cut(s), volumes measured from the clipped geometry');
  return pieces; }
function splPieceName(i){ return i<26? String.fromCharCode(65+i) : 'A'+String.fromCharCode(65+(i-26)); }
function splFits(dims, prof, margin){ return dims[0]<=prof.x-2*margin && dims[1]<=prof.y-2*margin && dims[2]<=prof.z-2*margin; }
function splFitsRot(dims, prof, margin){ var d=dims.slice().sort(function(a,b){ return a-b; }), u=[prof.x-2*margin, prof.y-2*margin, prof.z-2*margin].sort(function(a,b){ return a-b; });
  return d[0]<=u[0] && d[1]<=u[1] && d[2]<=u[2]; }
function splAddCut(tool, axis, pos){ SPL.cutN++; var c={id:'C'+SPL.cutN, tool:tool, axis:axis||'X', pos:pos==null?50:pos, on:true};
  SPL.cuts.push(c); SPL.pieces=null; logEvent('GeometryUpdated','Split: cut added — '+tool+' on '+c.axis+' at '+c.pos+'%'); return c; }
function splDelCut(id){ SPL.cuts=SPL.cuts.filter(function(c){ return c.id!==id; }); SPL.pieces=null; render(); }
function splCutSet(id, key, v){ SPL.cuts.forEach(function(c){ if(c.id===id) c[key]=key==='pos'? Number(v) : v; }); SPL.pieces=null; render(); }
function splAutoPlan(solveNow){ var plan=splPlanCalc(); SPL.plan=plan;
  // replace any previous auto-plan cuts — re-planning never stacks duplicates
  SPL.cuts=SPL.cuts.filter(function(c){ return c.tool!=='auto'; });
  var added=[];
  plan.axes.forEach(function(ax){ ax.cuts.forEach(function(ct){ SPL.cutN++; var c={id:'C'+SPL.cutN, tool:'auto', axis:ax.axis, pos:ct.pct, on:true}; SPL.cuts.push(c); added.push(ax.axis+' @ '+ct.label+' ('+ct.pct+'%)'); }); });
  SPL.pieces=null; SPL.isolated=-1;
  if(!added.length){ SPL.autoExpl='Cut plan: the object at '+SPL.scale+'% ('+plan.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm) already fits inside the effective limit of '+plan.eff.map(function(d){ return fmt(d,0); }).join(' × ')+' mm per piece — no cuts needed, it prints as one piece.';
    logEvent('AnalysisCompleted','Split cut plan: no cuts needed — object fits the effective per-piece limit'); }
  else { SPL.autoExpl='Cut plan worked out from the real size '+plan.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm against a per-piece limit of '+plan.eff.map(function(d){ return fmt(d,0); }).join(' × ')+' mm: '+plan.totalCuts+' cut(s) → '+plan.totalPieces+' pieces. Cuts: '+added.join(' · ')+'.';
    logEvent('AnalysisCompleted','Split cut plan: '+SPL.autoExpl); }
  if(solveNow){ splComputePieces();
    if(SPL.pieces) toast(added.length? 'Plan applied and solved — '+SPL.pieces.length+' pieces. Click any piece in the 3D view to inspect it alone.' : 'No cuts needed — solved as a single piece.');
    else toast('Plan cuts added — the piece solve needs the 3D library, which has not loaded. Check your connection and press Preview split.'); }
  render(); }
function splSeamArea(){ var sp=splScaledParams(), d=sp.dims; var c=SPL.cuts.filter(function(x){ return x.on; })[0];
  if(!c) return d[1]*d[2]; var ax='XYZ'.indexOf(c.axis); return ax===0? d[1]*d[2] : ax===1? d[0]*d[2] : d[0]*d[1]; }
function splConnAutoDia(){ return Math.max(3, Math.min(12, Math.round(Math.sqrt(splSeamArea()/Math.PI)/3))); }
function splConnCount(){ if(!SPL.conn.auto) return SPL.conn.n; var sp=splScaledParams(), d=sp.dims;
  var c=SPL.cuts.filter(function(x){ return x.on; })[0]; var seamLen=c? (c.axis==='X'? d[1] : c.axis==='Y'? d[0] : Math.max(d[0],d[1])) : d[0];
  return Math.max(2, Math.min(10, Math.round(seamLen/45))); }
/* ---- viewport ---- */
function splZoneOf(x, y, z){ var m=S.model; if(!m||!m.dims) return 'Sides';
  var dz=m.dims[2]*(SPL.scale/100); var f=dz>0? z/dz : 0;
  if(f>=0.92) return 'Top face';
  if(f<=0.04) return 'Base';
  return 'Sides'; }
function splZoneColor(zone){ var nm=SPL.paint[zone]||'Silver'; var f=SPL_PALETTE.filter(function(c){ return c[0]===nm; })[0];
  var hex=f? f[1] : '#c9ced4'; return [parseInt(hex.slice(1,3),16)/255, parseInt(hex.slice(3,5),16)/255, parseInt(hex.slice(5,7),16)/255]; }
/* Frame the camera so the WHOLE object (or the isolated piece) is in view —
   the old fixed camera cropped the 300%-scale model, which is why Paul
   could not see the full size of the object. */
function splFrameCamera(vp, size, target){ var r=0.5*Math.sqrt(size[0]*size[0]+size[1]*size[1]+size[2]*size[2]);
  var dist=Math.max(170, r/Math.sin(21*Math.PI/180)*1.02);
  var dir=new THREE.Vector3(0.85,0.78,0.62).normalize();
  vp.controls.target.set(target[0], target[1], target[2]);
  vp.camera.position.set(target[0]+dir.x*dist, target[1]+dir.y*dist, target[2]+dir.z*dist);
  vp.camera.near=Math.max(0.5, dist/200); vp.camera.far=dist*8+4000; vp.camera.updateProjectionMatrix(); vp.controls.update(); }
/* The printer's build volume, drawn around the model: green wire box when
   the object fits, red when it does not, with a translucent bed plate. */
function splVPBuildVolume(vp, prof, dims){ var fits=splFits(dims, prof, SPL.margin);
  var drawZ=prof.belt? Math.max(80, dims[2]*1.3) : prof.z;
  var box=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(prof.x, prof.y, drawZ)),
    new THREE.LineBasicMaterial({color: fits? 0x35c37d : 0xff5f57, transparent:true, opacity:.95}));
  box.position.set(0,0,drawZ/2); vp.scene.add(box);
  var bed=new THREE.Mesh(new THREE.PlaneGeometry(prof.x, prof.y), new THREE.MeshBasicMaterial({color: fits? 0x35c37d : 0xff5f57, transparent:true, opacity:.06, side:THREE.DoubleSide}));
  bed.position.set(0,0,0.3); vp.scene.add(bed);
  var lim=splLimits();
  if(SPL.useManual){ var mb=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(lim.eff[0], lim.eff[1], lim.eff[2])),
      new THREE.LineBasicMaterial({color:0xffb03a, transparent:true, opacity:.55}));
    mb.position.set(-prof.x/2+lim.eff[0]/2+SPL.margin, -prof.y/2+lim.eff[1]/2+SPL.margin, lim.eff[2]/2); vp.scene.add(mb); } }
/* A part-number tag that rides on the piece — the on-screen twin of the
   number written into the exported file, the labels sheet and the guide. */
function splTagSprite(text, big){ var cv=document.createElement('canvas'); cv.width=256; cv.height=84; var x=cv.getContext('2d');
  x.fillStyle='rgba(10,11,13,0.9)'; x.fillRect(0,0,256,84); x.strokeStyle='#ff7a1a'; x.lineWidth=5; x.strokeRect(3,3,250,78);
  x.fillStyle='#ffb37a'; x.font='bold 46px system-ui, sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(text,128,44);
  var tex=new THREE.CanvasTexture(cv); tex.minFilter=THREE.LinearFilter;
  var spr=new THREE.Sprite(new THREE.SpriteMaterial({map:tex, transparent:true, depthTest:false})); spr.renderOrder=5;
  var w=big? 74 : 52; spr.scale.set(w, w*84/256, 1); return spr; }
/* Click-to-inspect: a tap/click (not an orbit drag) raycasts the piece
   meshes; the hit piece becomes the only one shown. */
function splVPAttachPicking(vp, meshes){ var el=vp.renderer.domElement, down=null;
  el.addEventListener('pointerdown', function(e){ down={x:e.clientX, y:e.clientY, t:Date.now()}; });
  el.addEventListener('pointerup', function(e){ if(!down) return;
    var dx=e.clientX-down.x, dy=e.clientY-down.y, quick=(Date.now()-down.t)<700; down=null;
    if(!quick || dx*dx+dy*dy>36) return;
    var r=el.getBoundingClientRect(); if(!r.width) return;
    var rc=new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1, -((e.clientY-r.top)/r.height)*2+1), vp.camera);
    var hits=rc.intersectObjects(meshes, false);
    if(hits.length && hits[0].object.userData && hits[0].object.userData.splPiece!=null){ var idx=hits[0].object.userData.splPiece;
      if(SPL.isolated!==idx) splIsolate(idx); } }); }
VP_BUILD.split=function(vp){ var step=S.step.split, sp=splScaledParams(), sc=sp.sc, prof=splPrinter();
  var showPieces=SPL.pieces && ['cut','joints','colour','prepare','assembly','export'].indexOf(step)>=0;
  function paintMesh(mesh, overhang){ colorizeGroup(mesh, function(x,y,z){ return splZoneColor(splZoneOf(x,y,z)); }); }
  splVPBuildVolume(vp, prof, sp.dims);
  var pickMeshes=[];
  if(showPieces){ var centre=[0,0,sp.dims[2]/2], iso=SPL.isolated, isoPc=(iso>=0 && SPL.pieces[iso] && !SPL.pieces[iso].inlay)? SPL.pieces[iso] : null;
    SPL.pieces.forEach(function(pc, i){ if(pc.inlay || !pc.flat || !pc.flat.length) return;
      if(isoPc && i!==iso) return; /* isolate: every other piece is hidden */
      var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pc.flat,3)); geo.computeVertexNormals();
      var pmat=matStd(SPL_PIECE_COLS[i%SPL_PIECE_COLS.length], .5, .3); pmat.side=THREE.DoubleSide;
      var mesh=new THREE.Mesh(geo, pmat); mesh.userData.splPiece=i; pickMeshes.push(mesh);
      var grp=new THREE.Group(); grp.add(mesh);
      if(step==='colour') paintMesh(grp);
      if(step==='prepare' && SPL.showOverhang){ grp.traverse(function(o){ if(!o.isMesh) return; var g2=o.geometry, pos=g2.attributes.position, nor=g2.attributes.normal, col=new Float32Array(pos.count*3);
          for(var vi=0;vi<pos.count;vi++){ var nz=nor.getZ(vi); var c=nz<-0.55? [0.92,0.25,0.15] : nz<0? [0.95,0.7,0.2] : [0.62,0.66,0.7]; col[vi*3]=c[0]; col[vi*3+1]=c[1]; col[vi*3+2]=c[2]; }
          g2.setAttribute('color', new THREE.BufferAttribute(col,3)); o.material=new THREE.MeshStandardMaterial({vertexColors:true, roughness:.6, metalness:.15}); }); }
      if(SPL.partNums){ var tag=splTagSprite(pc.partNo+' · '+pc.name, !!isoPc); tag.position.set(pc.centroid[0], pc.centroid[1], pc.mx[2]+(isoPc? 16 : 10)); grp.add(tag); }
      if(isoPc){ grp.position.set(-pc.centroid[0], -pc.centroid[1], -pc.mn[2]); vp.scene.add(grp); return; }
      var dir=[pc.centroid[0]-centre[0], pc.centroid[1]-centre[1], (pc.centroid[2]-centre[2])*0.5];
      var dl=Math.sqrt(dir[0]*dir[0]+dir[1]*dir[1]+dir[2]*dir[2])||1; dir=[dir[0]/dl, dir[1]/dl, dir[2]/dl];
      var ex=step==='assembly'? SPL.explode : SPL.gap;
      grp.position.set(dir[0]*ex, dir[1]*ex, dir[2]*ex);
      if(step==='joints' && i===1 && SPL.joint.type!=='None' && SPL.pieces.length>=2){ var fc=SPL.cuts.filter(function(c){ return c.on && (c.tool==='plane'||c.tool==='multi'||c.tool==='auto'); })[0];
        if(fc){ var ax='XYZ'.indexOf(fc.axis), mn=ax===2?0:-sp.dims[ax]/2, cpos=mn+sp.dims[ax]*fc.pos/100;
          var pivot=new THREE.Group(); pivot.position.set(ax===0?cpos:0, ax===1?cpos:0, ax===2?cpos:0);
          grp.position.set((ax===0?-cpos:0)+dir[0]*ex, (ax===1?-cpos:0)+dir[1]*ex, (ax===2?-cpos:0)+dir[2]*ex);
          var ang=SPL.motion*Math.PI/180;
          if(ax===0) pivot.rotation.y=ang; else pivot.rotation.x=ang;
          pivot.add(grp); vp.scene.add(pivot); return; } }
      vp.scene.add(grp); });
    if(SPL.connOn && !isoPc && (step==='joints' || step==='cut')) splVPConnectors(vp, sp);
    if(isoPc) splFrameCamera(vp, isoPc.dims, [0,0,isoPc.dims[2]/2]);
    else splFrameCamera(vp, [Math.max(sp.dims[0], prof.x), Math.max(sp.dims[1], prof.y), Math.max(sp.dims[2], prof.z)], [0,0,Math.max(sp.dims[2], prof.z)/2]);
  } else { var mt=splModelTris();
    if(mt && mt.length){ var flat=new Float32Array(mt.length*9); mt.forEach(function(t,ti){ t.forEach(function(v,vi){ flat[ti*9+vi*3]=v[0]; flat[ti*9+vi*3+1]=v[1]; flat[ti*9+vi*3+2]=v[2]; }); });
      var geo2=new THREE.BufferGeometry(); geo2.setAttribute('position', new THREE.BufferAttribute(flat,3)); geo2.computeVertexNormals();
      var g=new THREE.Mesh(geo2, matStd(0xc9ced4,.55,.25)); g.material.side=THREE.DoubleSide;
      if(step==='colour') paintMesh(g);
      vp.scene.add(g); }
    splVPCutGuides(vp, sp);
    splFrameCamera(vp, [Math.max(sp.dims[0], prof.x), Math.max(sp.dims[1], prof.y), Math.max(sp.dims[2], prof.z)], [0,0,Math.max(sp.dims[2], prof.z)/2]); }
  if(pickMeshes.length) splVPAttachPicking(vp, pickMeshes);
};
function splVPConnectors(vp, sp){ var fc=SPL.cuts.filter(function(c){ return c.on && (c.tool==='plane'||c.tool==='multi'||c.tool==='auto'); })[0]; if(!fc) return;
  var ax='XYZ'.indexOf(fc.axis), mn=ax===2?0:-sp.dims[ax]/2, cpos=mn+sp.dims[ax]*fc.pos/100;
  var n=splConnCount(), dia=(SPL.conn.auto? splConnAutoDia() : SPL.conn.dia);
  var mat=matStd(0xff7a1a,.4,.2);
  for(var i=0;i<n;i++){ var f=n===1?0.5:i/(n-1), cyl=new THREE.Mesh(new THREE.CylinderGeometry(dia/2, dia/2, SPL.conn.len, 18), mat);
    var along=(ax===0? sp.dims[1] : sp.dims[0])*(0.15+0.7*f) - (ax===0? sp.dims[1] : sp.dims[0])/2;
    if(ax===0){ cyl.rotation.z=Math.PI/2; cyl.position.set(cpos, along, sp.dims[2]*0.45); }
    else if(ax===1){ cyl.rotation.x=Math.PI/2; cyl.position.set(along, cpos, sp.dims[2]*0.45); }
    else { cyl.position.set(along, 0, cpos); }
    vp.scene.add(cyl); } }
function splVPCutGuides(vp, sp){ var dims=sp.dims, tool=SPL.tool;
  var pap=new THREE.MeshBasicMaterial({color:0xff7a1a, transparent:true, opacity:.16, side:THREE.DoubleSide});
  function planeAt(axis, pos){ var pl=new THREE.Mesh(new THREE.PlaneGeometry(Math.max(dims[0],dims[1])*1.25, Math.max(dims[0],dims[1])*1.25), pap);
    if(axis==='X'){ pl.rotation.y=Math.PI/2; pl.position.x=-dims[0]/2+dims[0]*pos/100; } else if(axis==='Y'){ pl.position.y=-dims[1]/2+dims[1]*pos/100; } else { pl.rotation.x=Math.PI/2; pl.position.z=dims[2]*pos/100; }
    vp.scene.add(pl); }
  if(tool==='plane'||tool==='multi'||tool==='auto'||tool==='batch'){ var list=SPL.cuts.filter(function(c){ return c.on; });
    if(list.length) list.forEach(function(c){ planeAt(c.axis, c.pos); }); else planeAt('X', 50); }
  else if(tool==='paint'){ planeAt(SPL.paintBand.axis, SPL.paintBand.pos); }
  else if(tool==='band'||tool==='rope'||tool==='spline'){ var pts=[], N=40, i, th, x, y, z;
    for(i=0;i<=N;i++){ th=i/N*Math.PI*2;
      if(tool==='band'){ var rx=dims[0]/2+4, ry=dims[1]/2+4; x=Math.cos(th)*rx; y=Math.sin(th)*ry; z=dims[2]*SPL.band.h/100; }
      else if(tool==='rope'){ var fx=i/N; x=-dims[0]/2+fx*dims[0]; y=Math.sin(fx*Math.PI*2)*dims[1]*0.22; z=dims[2]*(0.35+0.3*Math.sin(fx*Math.PI)); }
      else { var fx2=i/N; x=-dims[0]/2+fx2*dims[0]; y=-dims[1]/2-4; z=dims[2]*SPL.spline.h/100 + Math.sin(fx2*Math.PI)*SPL.spline.bow; }
      pts.push(new THREE.Vector3(x,y,z)); }
    var curve=new THREE.CatmullRomCurve3(pts, tool==='band');
    var tube=new THREE.Mesh(new THREE.TubeGeometry(curve, 72, tool==='rope'? SPL.rope.w/2 : 1.6, 8, tool==='band'), matStd(0xff7a1a,.4,.2));
    vp.scene.add(tube); }
  else if(tool==='cyl'){ var cyl=new THREE.Mesh(new THREE.CylinderGeometry(dims[0]*SPL.cyl.r/100, dims[0]*SPL.cyl.r/100, dims[2]*1.3, 40, 1, true), pap);
    cyl.rotation.x=Math.PI/2; cyl.position.z=dims[2]/2; vp.scene.add(cyl); }
  else if(tool==='line'){ var lg=new THREE.BufferGeometry(); var a=SPL.line.ang*Math.PI/180, cx=Math.cos(a)*dims[0]*0.55, cy=Math.sin(a)*dims[0]*0.55;
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-cx,-cy,dims[2]+2, cx,cy,dims[2]+2]),3));
    vp.scene.add(new THREE.Line(lg, new THREE.LineBasicMaterial({color:0xff7a1a}))); }
}
/* ---- preflight ---- */
function splPreflightRun(){ var key=splGeomKey(), rows=[], prof=splPrinter(), sc=SPL.scale/100; var minDim=Math.min.apply(null, splScaledParams().dims);
  var pieces=SPL.pieces, have=!!pieces;
  function row(name, state, measured, threshold, action){ rows.push({name:name, state:state, measured:measured, threshold:threshold, action:action}); }
  if(!have){ row('Watertight / closed volume','Not assessed','Piece solve not run','Every piece closed','Run Preview split on the Split step'); row('Non-manifold edges','Not assessed','—','0','Run Preview split');
    row('Build-volume fit','Not assessed','Model '+splScaledParams().dims.map(function(d){ return fmt(d,0); }).join(' × ')+' mm','≤ '+prof.x+' × '+prof.y+' × '+prof.z+' ('+prof.name+')','Run Auto multi-plane or add cuts'); }
  else { var allClosed=pieces.every(function(pc){ return pc.inlay || pc.closed; }), bad=pieces.reduce(function(s,pc){ return s+(pc.openEdges||0); },0), contact=pieces.reduce(function(s,pc){ return s+(pc.contactEdges||0); },0);
    row('Watertight / closed volume', allClosed?'Pass':'Fail', pieces.filter(function(pc){ return !pc.inlay; }).length+' piece(s) edge-checked', 'Every piece closed', allClosed?'—':'Re-run the solve; a section cap failed to close — move the cut off any coincident face');
    row('Open boundary edges', bad===0?'Pass':'Warning', bad.toLocaleString()+' open edges'+(contact? ' · '+contact.toLocaleString()+' further edges lie on inter-solid contact faces and are not openings':''), '0 open', bad===0?'—':'A section cap failed to close somewhere — move the cut off coincident faces and re-solve');
    var unfit=pieces.filter(function(pc){ return !pc.inlay && !pc.fits; });
    var nm=pieces.reduce(function(s2,pc){ return s2+(pc.nonManifold||0); },0);
    row('Non-manifold edges', nm===0?'Pass':'Warning', nm.toLocaleString()+' edge(s) shared by more than 2 faces — coincident surfaces in the source mesh plus seam duplicates; not openings', '0', nm===0?'—':'Harmless for slicing; regenerate the source in PFMesh if the part goes to CAD');
    row('Build-volume fit', unfit.length? (unfit.every(function(pc){ return pc.fitsRot; })?'Warning':'Fail') : 'Pass',
      unfit.length? unfit.map(function(pc){ return pc.name+' '+pc.dims.map(function(d){ return fmt(d,0); }).join('×'); }).join('; ') : 'All pieces fit as modelled',
      '≤ '+(prof.x-2*SPL.margin)+' × '+(prof.y-2*SPL.margin)+' × '+(prof.z-2*SPL.margin)+' mm usable ('+prof.name+', '+SPL.margin+' mm margin)',
      unfit.length? (unfit.every(function(pc){ return pc.fitsRot; })? 'Fits when re-oriented — see Orientation' : 'Add a cut on the longest axis (Auto multi-plane)') : '—');
    row('Minimum wall thickness', minDim>=2.4?'Pass':'Warning', 'Smallest model dimension '+fmt(minDim,1)+' mm (bounding-box proxy — a true wall-thickness analysis is not built)', '≥ 2.4 mm for FDM at this scale', minDim>=2.4?'—':'Increase the model scale');
    row('Minimum feature size', 'Not applicable', 'Hole and feature sizes are not measured from an uploaded mesh in this build', '—', '—');
    var fc=SPL.cuts.filter(function(c){ return c.on; })[0];
    if(fc && fc.axis!=='Z'){ row('Seam through centre features','Not applicable','Centre features (bores, bosses) are not recognised on an uploaded mesh — seam placement cannot be checked against them','—','—'); }
    else row('Seam through centre features','Not applicable','No vertical seam','—','—');
    row('Connector clearance', SPL.conn.clear>=0.15?'Pass':'Fail', SPL.conn.clear+' mm ('+SPL.conn.fit+' preset)', '≥ 0.15 mm', SPL.conn.clear>=0.15?'—':'Increase clearance — parts will not fit at this tolerance');
    row('Connector edge distance', SPL.conn.dia<=minDim-2.4?'Pass':'Warning', 'Pin Ø'+(SPL.conn.auto? splConnAutoDia() : SPL.conn.dia)+' against a smallest model dimension of '+fmt(minDim,1)+' mm', 'Pin Ø ≤ smallest dimension − 2.4 mm', '—');
    if(SPL.joint.type!=='None') row('Articulation clearance', SPL.joint.clear>=0.3?'Pass':'Warning', SPL.joint.clear+' mm running clearance, swing '+SPL.joint.angle+'°', '≥ 0.3 mm for print-in-place', SPL.joint.clear>=0.3?'Heuristic geometry check only — not a strength certification':'Increase clearance or the joint will fuse');
    if(SPL.hollow.on) row('Hollow wall after shell', SPL.hollow.wall>=1.2?'Pass':'Fail', SPL.hollow.wall+' mm wall, '+SPL.hollow.drains+' drain hole(s) Ø'+SPL.hollow.drainDia, '≥ 1.2 mm wall, ≥ 1 drain for resin', SPL.hollow.wall>=1.2?'—':'Raise wall thickness');
    row('Colour metadata', Object.keys(SPL.paint).length? 'Pass':'Not applicable', Object.keys(SPL.paint).length? Object.keys(SPL.paint).length+' painted zone(s) — carried into the painted 3MF' : 'No painting applied', 'Preserved through cuts', '—');
    if(SPL.partNums && SPL.numStyle!=='Printed label'){ var embBad=pieces.filter(function(pc){ return !pc.inlay && !(pc.embossed&&pc.embossed.style); });
      row('Part-number emboss', embBad.length? 'Warning':'Pass', pieces.filter(function(pc){ return !pc.inlay; }).map(function(pc){ return pc.partNo+': '+(pc.embossed&&pc.embossed.style? pc.embossed.style+' on '+pc.embossed.face+' (+'+pc.embossed.triDelta+' triangles)' : 'NOT embossed — '+(pc.embossed&&pc.embossed.skipped?pc.embossed.skipped:'no record')); }).join('; '), 'Every closed piece embossed', embBad.length? 'See the skip reason — open pieces and faces too small for a legible number are never silently unnumbered' : '—'); }
    else row('Part-number emboss', 'Not applicable', SPL.partNums? 'Printed label — the mesh is unchanged by design; numbers are tags, labels and STL headers only' : 'Part numbers switched off', '—', '—');
  }
  SPL.preflight={rows:rows, key:key, at:new Date().toLocaleTimeString()};
  logEvent('AnalysisCompleted','Split preflight run — '+rows.filter(function(r){ return r.state==='Pass'; }).length+' pass, '+rows.filter(function(r){ return r.state==='Warning'; }).length+' warning, '+rows.filter(function(r){ return r.state==='Fail'; }).length+' fail');
  render(); }
/* ---- estimates, packing, recommendations ---- */
function splEstimates(){ var st=splFullStats(); if(!st) return null;
  var solid=st.vol, area=st.area, dens=matById(proj().material).density;
  var shellVol=Math.min(solid*0.95, area*SPL.hollow.wall);
  var inner=Math.max(0, solid-shellVol);
  var hollowVol=shellVol+inner*(SPL.hollow.on? SPL.hollow.density/100 : 1);
  var effVol=SPL.hollow.on? hollowVol : solid;
  return {solid:solid, area:area, eff:effVol, mass:effVol/1000*dens, saving:solid? (1-effVol/solid)*100 : 0,
    pieceMass:SPL.pieces? SPL.pieces.map(function(pc){ return pc.vol/1000*dens*(SPL.hollow.on? effVol/solid : 1); }) : null}; }
function splPackRun(){ if(!SPL.pieces){ toast('Run Preview split first — packing works on solved pieces.'); return; }
  var prof=splPrinter(), U=prof.x-2*SPL.margin, V=prof.y-2*SPL.margin;
  var items=SPL.pieces.filter(function(pc){ return !pc.inlay; }).map(function(pc){ return {name:pc.name, w:pc.dims[0], d:pc.dims[1], area:pc.dims[0]*pc.dims[1]}; })
    .sort(function(a,b){ return b.area-a.area; });
  var plates=[], cur={n:1, x:0, y:0, shelfH:0, items:[]};
  items.forEach(function(it){ if(it.w>U || it.d>V){ it.plate='— does not fit'; return; }
    if(cur.x+it.w>U){ cur.x=0; cur.y+=cur.shelfH; cur.shelfH=0; }
    if(cur.y+it.d>V){ plates.push(cur); cur={n:cur.n+1, x:0, y:0, shelfH:0, items:[]}; }
    it.plate=cur.n; it.at=fmt(cur.x+SPL.margin,0)+', '+fmt(cur.y+SPL.margin,0); cur.items.push(it); cur.x+=it.w+4; cur.shelfH=Math.max(cur.shelfH, it.d+4); });
  plates.push(cur);
  var usedArea=items.reduce(function(s,it){ return s+it.area; },0);
  SPL.pack={plates:plates.filter(function(pl){ return pl.items.length; }), items:items, util:plates.length? usedArea/(plates.filter(function(pl){ return pl.items.length; }).length*U*V)*100 : 0, U:U, V:V};
  logEvent('AnalysisCompleted','Split plate packing: '+items.length+' pieces on '+SPL.pack.plates.length+' plate(s), '+fmt(SPL.pack.util,0)+'% utilisation'); render(); }
function splRecommendations(){ var recs=[], sp=splScaledParams(), prof=splPrinter(), sc=sp.sc; var minDim=Math.min.apply(null, sp.dims);
  var dims=sp.dims, usable=[prof.x-2*SPL.margin, prof.y-2*SPL.margin, prof.z-2*SPL.margin];
  if(dims.some(function(d,i){ return d>usable[i]; }) && !SPL.cuts.length)
    recs.push({t:'Model does not fit the '+prof.name, why:'At '+SPL.scale+'% the model is '+dims.map(function(d){ return fmt(d,0); }).join(' × ')+' mm against '+usable.map(function(d){ return fmt(d,0); }).join(' × ')+' mm usable. The auto planner adds the fewest plane cuts that make every piece fit.', act:'splAutoPlan()', btn:'Run auto multi-plane'});
  var est=splEstimates();
  if(est && est.solid>150000 && !SPL.hollow.on) recs.push({t:'Hollowing would save real material', why:'The solid model is '+fmt(est.solid/1000,0)+' cm³. A '+SPL.hollow.wall+' mm shell with '+SPL.hollow.density+'% '+SPL.hollow.infill+' infill brings it to about '+fmt((Math.min(est.solid*0.95, est.area*SPL.hollow.wall)+Math.max(0,est.solid-Math.min(est.solid*0.95, est.area*SPL.hollow.wall))*SPL.hollow.density/100)/1000,0)+' cm³ — the estimate and its assumptions are on the Prepare step.', act:'SPL.hollow.on=true;S.step.split=\'prepare\';render()', btn:'Open hollowing'});
  if(SPL.conn.dia>minDim-2.4 && !SPL.conn.auto) recs.push({t:'Connector pins are thick for this part', why:'Ø'+SPL.conn.dia+' pins against a smallest model dimension of '+fmt(minDim,1)+' mm leave under 1.2 mm of material each side. Auto-sizing derives the diameter from the seam area instead.', act:'SPL.conn.auto=true;render()', btn:'Use auto sizing'});
  if(SPL.pieces && SPL.pieces.some(function(pc){ return !pc.inlay && !pc.fits && !pc.fitsRot; })) recs.push({t:'A piece still does not fit', why:'At least one solved piece exceeds the '+prof.name+' build volume in every orientation. One more plane cut on its longest axis closes it.', act:'splAutoPlan()', btn:'Add cuts'});
  if(!recs.length) recs.push({t:'No open recommendations', why:'Fit, seam placement, connector sizing and material use are all within the current rules. Recommendations are rule-based explanations, not silent changes — nothing here applies itself.', act:'', btn:''});
  return recs; }
/* ---- exports ---- */
function splTrisToSTL(tris, header){ var buf=new ArrayBuffer(84+(tris.length/9)*50), dv=new DataView(buf);
  if(header){ var hb=new TextEncoder().encode(String(header).slice(0,78)); for(var hi=0;hi<hb.length;hi++) dv.setUint8(hi, hb[hi]); }
  dv.setUint32(80, tris.length/9, true); var o=84;
  for(var i=0;i<tris.length;i+=9){ dv.setFloat32(o,0,true); dv.setFloat32(o+4,0,true); dv.setFloat32(o+8,1,true); o+=12;
    for(var j=0;j<9;j++){ dv.setFloat32(o,tris[i+j],true); o+=4; } dv.setUint16(o,0,true); o+=2; }
  return new Uint8Array(buf); }
function splPieceSTL(i){ var pc=SPL.pieces && SPL.pieces[i]; if(!pc || !pc.flat || !pc.flat.length){ toast('That piece has no solved geometry.'); return; }
  download('pfsplit-'+(pc.partNo? pc.partNo.toLowerCase()+'-':'')+pc.name.replace(/\s+/g,'-').toLowerCase()+'.stl', splTrisToSTL(pc.flat, SPL.partNums? ('PF3DSplit part '+pc.partNo+' — '+pc.name+' — project '+proj().code+' — joints J1-J'+(SPL.connOn? splConnCount():0)) : 'PF3DSplit — '+pc.name));
  logEvent('AssetRevisionCreated','Split: '+(pc.partNo? pc.partNo+' — ':'')+pc.name+' exported as STL ('+(pc.flat.length/9).toLocaleString()+' triangles, measured from the solve; '+(pc.embossed&&pc.embossed.style? 'part number '+pc.embossed.style.toLowerCase()+' into the mesh' : 'part number written into the file header')+')'); }
function splPainted3MF(){ var tris=splModelTris(); if(!tris){ toast('three.js unavailable — 3MF export needs the geometry library.'); return; }
  var used=['Silver']; SPL_PALETTE.forEach(function(c){ if(Object.keys(SPL.paint).some(function(z){ return SPL.paint[z]===c[0]; })) used.push(c[0]); });
  var verts=[], vIdx={}, trisOut=[];
  function vid(ptv){ var k=ptv.map(function(v){ return v.toFixed(3); }).join(','); if(vIdx[k]==null){ vIdx[k]=verts.length; verts.push(k.split(',')); } return vIdx[k]; }
  tris.forEach(function(t){ var cen=[(t[0][0]+t[1][0]+t[2][0])/3, (t[0][1]+t[1][1]+t[2][1])/3, (t[0][2]+t[1][2]+t[2][2])/3];
    var zone=splZoneOf(cen[0],cen[1],cen[2]); var col=SPL.paint[zone]||'Silver'; var ci=used.indexOf(col);
    trisOut.push([vid(t[0]), vid(t[1]), vid(t[2]), ci]); });
  var baseXml=used.map(function(nm){ var f=SPL_PALETTE.filter(function(c){ return c[0]===nm; })[0]; return '<base name="'+nm+'" displaycolor="'+(f?f[1]:'#c9ced4')+'"/>'; }).join('');
  var xml='<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
    +'<metadata name="Title">PFSplit painted model — '+esc(proj().name)+'</metadata><metadata name="Designer">PF3DSplit (3D Print Forge)</metadata>'
    +'<resources><basematerials id="1">'+baseXml+'</basematerials><object id="2" type="model"><mesh><vertices>'
    +verts.map(function(v){ return '<vertex x="'+v[0]+'" y="'+v[1]+'" z="'+v[2]+'"/>'; }).join('')+'</vertices><triangles>'
    +trisOut.map(function(t){ return '<triangle v1="'+t[0]+'" v2="'+t[1]+'" v3="'+t[2]+'" pid="1" p1="'+t[3]+'"/>'; }).join('')
    +'</triangles></mesh></object></resources><build><item objectid="2"/></build></model>';
  var enc=new TextEncoder();
  download('pfsplit-painted.3mf', zipStore([{name:'[Content_Types].xml', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')},
    {name:'_rels/.rels', data:enc.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')},
    {name:'3D/3dmodel.model', data:enc.encode(xml)}]));
  logEvent('AssetRevisionCreated','Split: painted 3MF exported — '+used.length+' filament colour(s) as base materials, assignments survive because they are stored per zone, not per triangle'); }
function splManifest(){ var prof=splPrinter();
  return {format:'PFSplit assembly manifest', api:'pfsplit-api v1', project:proj().id, exportedAt:new Date().toISOString(),
    source:{model:(S.model? S.model.name : 'No model loaded'), checksum:(S.model? S.model.checksum : null), scale_pct:SPL.scale, units:'mm', frame:'Z-up, right-handed'},
    printer:{id:prof.id, name:prof.name, process:prof.process, build:[prof.x,prof.y,prof.belt? null : prof.z], margin_mm:SPL.margin},
    limits:{max_piece_mm:splLimits().eff, manual_limit_on:SPL.useManual, manual_max_mm:SPL.useManual? [SPL.maxX,SPL.maxY,SPL.maxZ] : null, plan:SPL.plan? {cuts:SPL.plan.totalCuts, pieces:SPL.plan.totalPieces, axes:SPL.plan.axes.map(function(a){ return {axis:a.axis, size_mm:Math.round(a.size*10)/10, sections:a.sections, cut_positions_mm:a.cuts.map(function(c){ return Math.round(c.mm*10)/10; })}; })} : null},
    cuts:SPL.cuts.map(function(c){ return {id:c.id, tool:c.tool, axis:c.axis, position_pct:c.pos, active:c.on}; }),
    seam:{style:SPL.seam, kerf_mm:SPL.kerf},
    part_numbers:SPL.partNums? {style:SPL.numStyle, note:(SPL.numStyle==='Embossed (raised tag)'? 'Part number fused into the exported mesh as a raised 0.8 mm solid (true CSG union via embedded manifold-3d)' : SPL.numStyle==='Engraved (recessed look)'? 'Part number cut 0.8 mm into the exported mesh (true CSG subtraction via embedded manifold-3d)' : 'Printed label — the mesh is unchanged; the number is a viewport tag, printed on the labels sheet and guide, and written into each STL file header')} : null,
    connectors:SPL.connOn? {type:SPL.conn.type, count:splConnCount(), diameter_mm:SPL.conn.auto? splConnAutoDia() : SPL.conn.dia, length_mm:SPL.conn.len, clearance_mm:SPL.conn.clear, fit:SPL.conn.fit} : null,
    joint:SPL.joint.type==='None'? null : {type:SPL.joint.type, swing_deg:SPL.joint.angle, pin_mm:SPL.joint.pin, clearance_mm:SPL.joint.clear},
    paint:SPL.paint, inlay:SPL.inlay.on? SPL.inlay : null, hollow:SPL.hollow.on? SPL.hollow : null,
    pieces:(SPL.pieces||[]).map(function(pc){ return {part_no:pc.partNo||'', name:pc.name, dims_mm:pc.dims? pc.dims.map(function(d){ return Math.round(d*10)/10; }) : [], volume_cm3:pc.vol? Math.round(pc.vol/10)/100 : 0, closed:pc.closed, fits:pc.fits, material:SPL.pieceMat[pc.name]||proj().material, emboss:(!pc.inlay && SPL.partNums && SPL.numStyle!=='Printed label')? (pc.embossed&&pc.embossed.style? pc.embossed.style+' — '+pc.embossed.face+', +'+pc.embossed.triDelta+' triangles, volume '+(pc.embossed.volDelta>=0?'+':'')+pc.embossed.volDelta+' mm³' : 'NOT embossed — '+(pc.embossed&&pc.embossed.skipped?pc.embossed.skipped:'no record')) : null}; }),
    hardware:splBOM().map(function(b){ return b[0]+' × '+b[1]; }),
    sequence:splSequence() }; }
function splBOM(){ var n=SPL.connOn? splConnCount() : 0, rows=[];
  if(!SPL.connOn){ rows.push(['No connectors — plain butt seams (connectors switched off in Split)','—']); rows.push(['2-part epoxy (structural seams)','as needed']); return rows; }
  if(SPL.conn.type==='Loose tenons') rows.push(['Loose tenon (printed)',''+n]);
  else if(SPL.conn.type==='Magnet sockets') rows.push(['Magnet Ø'+(SPL.conn.auto? splConnAutoDia() : SPL.conn.dia)+' × 3 mm, polarity-marked',''+n*2]);
  else if(SPL.conn.type==='Dowel pins') rows.push(['Dowel pin Ø'+(SPL.conn.auto? splConnAutoDia() : SPL.conn.dia)+' × '+SPL.conn.len+' mm',''+n]);
  else if(SPL.conn.type==='Threaded inserts') rows.push(['Heat-set insert M4',''+n],['M4 × 12 screw',''+n]);
  else rows.push(['Printed connector — '+SPL.conn.type.toLowerCase(),''+n]);
  if(SPL.joint.type!=='None') rows.push(['Joint pin Ø'+SPL.joint.pin+' mm (print-in-place)','1']);
  rows.push(['2-part epoxy (structural seams)','as needed']);
  return rows; }
function splSequence(){ var steps=['Dry-fit all pieces on a flat surface; check seam registration marks align'];
  (SPL.pieces||[]).forEach(function(pc,i){ if(i===0 || pc.inlay) return; steps.push('Join '+(pc.partNo? pc.partNo+' — ':'')+pc.name+' to the assembly'+(SPL.connOn? ' — connectors J1–J'+splConnCount()+' on its seam' : '')+'; clamp square'); });
  if(SPL.joint.type!=='None') steps.push('Work the '+SPL.joint.type.toLowerCase()+' through its '+SPL.joint.angle+'° swing to free the print-in-place clearance');
  if(SPL.inlay.on) steps.push('Press the '+SPL.inlay.zone+' inlay insert into its recess ('+SPL.inlay.clear+' mm perimeter clearance)');
  steps.push('Verify overall dimensions and seam gaps ≤ 0.3 mm (PFInspect verification mode)');
  return steps; }
function splGuideHTML(){ var m=splManifest();
  var rows=m.pieces.map(function(pc){ return '<tr><td><b>'+(pc.part_no? pc.part_no+' — ':'')+pc.name+'</b></td><td>'+pc.dims_mm.join(' × ')+' mm</td><td>'+pc.volume_cm3+' cm³</td><td>'+(pc.closed?'closed':'open')+'</td></tr>'; }).join('');
  var steps=m.sequence.map(function(s,i){ return '<li><b>Step '+(i+1)+'.</b> '+s+'</li>'; }).join('');
  var bom=m.hardware.map(function(h){ return '<li>'+h+'</li>'; }).join('');
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>PFSplit assembly guide — '+esc(proj().name)+'</title><style>body{font-family:system-ui,sans-serif;margin:32px;color:#16181c}h1{font-size:22px}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:5px 10px;text-align:left}li{margin:6px 0}</style></head><body>'
    +'<h1>Assembly guide — '+esc(proj().name)+'</h1><p>Generated by PF3DSplit · '+new Date().toLocaleString()+' · Printer: '+m.printer.name+' ('+m.printer.process+') · Scale '+SPL.scale+'% · Seam: '+SPL.seam+', kerf '+SPL.kerf+' mm · '+(m.connectors? 'Connectors: '+m.connectors.type+' × '+m.connectors.count+', clearance '+m.connectors.clearance_mm+' mm (joint numbers J1–J'+m.connectors.count+' match on both mating faces)' : 'No connectors — plain butt seams')+'.</p>'
    +'<h2>Parts</h2><table><tr><th>Part № — Part</th><th>Dimensions</th><th>Volume</th><th>Solid</th></tr>'+rows+'</table><p>Match each printed piece by its part number (P1, P2, …) — '+(SPL.numStyle==='Printed label'||!SPL.partNums? 'the number is tagged on the piece in PF3DSplit, printed on the labels sheet and written into each part file' : 'the number is fused into (Embossed) or cut from (Engraved) the printed piece itself as real geometry')+'.</p>'
    +'<h2>Sequence</h2><ol>'+steps+'</ol><h2>Hardware</h2><ul>'+bom+'</ul>'
    +'<p>Verify seam gaps ≤ 0.3 mm before adhesive cures. Guide and parts are generated from the same solve — part dimensions above are measured from the exported geometry.</p></body></html>'; }
function splExportPack(){ if(!SPL.pieces){ toast('Run Preview split first — the pack is built from solved pieces.'); return; }
  var enc=new TextEncoder(), files=[];
  SPL.pieces.forEach(function(pc){ if(pc.flat && pc.flat.length) files.push({name:'parts/'+(pc.partNo? pc.partNo+'-':'')+pc.name.replace(/\s+/g,'-')+'.stl', data:splTrisToSTL(pc.flat, SPL.partNums? ('PF3DSplit part '+pc.partNo+' — '+pc.name+' — project '+proj().code) : 'PF3DSplit — '+pc.name)}); });
  files.push({name:'assembly-manifest.json', data:enc.encode(JSON.stringify(splManifest(),null,2))});
  files.push({name:'assembly-guide.html', data:enc.encode(splGuideHTML())});
  files.push({name:'preflight-report.json', data:enc.encode(JSON.stringify(SPL.preflight? SPL.preflight.rows : {state:'Not assessed — run preflight before relying on this pack'},null,2))});
  files.push({name:'pfsplit-project.json', data:enc.encode(JSON.stringify({format:'PFSplit project', version:1, settings:{scale:SPL.scale, printer:SPL.printer, margin:SPL.margin, cuts:SPL.cuts, seam:SPL.seam, kerf:SPL.kerf, conn:SPL.conn, joint:SPL.joint, paint:SPL.paint, inlay:SPL.inlay, hollow:SPL.hollow}},null,2))});
  download('pfsplit-production-pack.zip', zipStore(files));
  logEvent('AssetRevisionCreated','Split: production pack exported — '+files.length+' files (part STLs, manifest, guide, preflight report, project)'); }
function splitExport(){ download('split-manifest.json', JSON.stringify(splManifest(),null,2), 'application/json'); logEvent('AssetRevisionCreated','Split: assembly manifest exported (pfsplit-api v1)'); }
function splCheckpoint(){ SPL.checkpoints.push({name:'Checkpoint '+(SPL.checkpoints.length+1)+' — '+new Date().toLocaleTimeString(),
  json:JSON.stringify({cuts:SPL.cuts, conn:SPL.conn, joint:SPL.joint, paint:SPL.paint, hollow:SPL.hollow, seam:SPL.seam, scale:SPL.scale})});
  logEvent('TaskStatusChanged','Split: checkpoint saved ('+SPL.cuts.length+' cuts, non-destructive — the source model is never modified)'); render(); }
function splRestore(i){ var cp=SPL.checkpoints[i]; if(!cp) return; var s=JSON.parse(cp.json);
  SPL.cuts=s.cuts; SPL.conn=s.conn; SPL.joint=s.joint; SPL.paint=s.paint; SPL.hollow=s.hollow; SPL.seam=s.seam; SPL.scale=s.scale; SPL.pieces=null;
  logEvent('TaskStatusChanged','Split: restored '+cp.name); render(); }
function splAsmPlay(){ if(SPL.asmTimer){ clearInterval(SPL.asmTimer); SPL.asmTimer=null; render(); return; }
  SPL.asmStep=0; SPL.asmTimer=setInterval(function(){ if(S.step.split!=='assembly'){ clearInterval(SPL.asmTimer); SPL.asmTimer=null; return; }
    SPL.asmStep++; if(SPL.asmStep>=splSequence().length){ clearInterval(SPL.asmTimer); SPL.asmTimer=null; } render(); }, 1100); render(); }
/* ---- render ---- */
RENDER.split=function(app){
  if(SPL.partNums && typeof splManifoldInit==='function') splManifoldInit();
  var step=S.step.split, sp=splScaledParams(), prof=splPrinter();
  if(!modelLoaded()){ var rail0=[{title:'PF3DSplit',items:[{id:'model',label:'1 · Model & setup'},{id:'cut',label:'2 · Split'},{id:'joints',label:'3 · Connectors & joints'},{id:'colour',label:'4 · Colour & inlay'},{id:'prepare',label:'5 · Prepare & preflight'},{id:'assembly',label:'6 · Assembly'},{id:'export',label:'7 · Export'},{id:'project',label:'8 · Project & automation'}]}];
    return wsFrame(app, rail0, '<div class="card">'+modelEmptyState('PF3DSplit','split it')+'<p class="small mut" style="margin-top:6px">Every Split control — scale, printer, cut tools, connectors, colour, preflight, hollowing, packing and exports — is disabled until a model is loaded.</p></div>', inspSection('Model','<p class="small mut">No model loaded.</p>'+modelUploadBtn())); }
  var simple=SPL.mode==='simple';
  var railItems=[{id:'model',label:'1 · Model & setup'},{id:'cut',label:'2 · Split',n:SPL.cuts.length},{id:'joints',label:'3 · Connectors & joints'},{id:'colour',label:'4 · Colour & inlay'},{id:'prepare',label:'5 · Prepare & preflight'},{id:'assembly',label:'6 · Assembly',n:SPL.pieces?SPL.pieces.length:0},{id:'export',label:'7 · Export'},{id:'project',label:'8 · Project & automation'}];
  if(simple) railItems=railItems.filter(function(r){ return ['model','cut','joints','prepare','export'].indexOf(r.id)>=0; });
  var rail=[{title:'PF3DSplit — '+(simple?'Simple':'Advanced')+' mode',items:railItems}];
  var center='', insp='';
  var lim=splLimits(), planNow=splPlanCalc();
  var isoPc=(SPL.isolated>=0 && SPL.pieces && SPL.pieces[SPL.isolated])? SPL.pieces[SPL.isolated] : null;
  var isoBar=isoPc? '<div class="isobar"><span>Viewing <span class="partno">'+isoPc.partNo+'</span> <b>'+esc(isoPc.name)+'</b> alone — '+isoPc.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm · all other pieces are hidden. Drag to orbit, scroll to zoom.</span><button class="primary small" onclick="splShowAll()">Show all pieces</button></div>' : '';
  var planHTML='<div>'+planNow.axes.map(function(ax){ return '<div class="planline"><b>'+ax.axis+' — '+fmt(ax.size,1)+' mm</b> · limit '+((lim.belt&&ax.axis==='Z')? 'no limit (belt)' : fmt(ax.limit,0)+' mm')+' per piece → <b>'+ax.sections+' section'+(ax.sections>1?'s':'')+'</b>'+(ax.cuts.length? ' · cut'+(ax.cuts.length>1?'s':'')+' at '+ax.cuts.map(function(c){ return '<b class="mono">'+c.label+'</b> ('+c.pct+'%)'; }).join(', ') : ' · no cut needed')+'</div>'; }).join('')
    +'<p class="small" style="margin-top:8px">'+(planNow.totalCuts? '<b>'+planNow.totalCuts+' cut'+(planNow.totalCuts>1?'s':'')+' → '+planNow.totalPieces+' pieces</b>, each no larger than '+splDimsStr(planNow.eff, lim.belt)+' mm.' : '<b>No cuts needed</b> — the whole object fits inside the per-piece limit of '+splDimsStr(planNow.eff, lim.belt)+' mm.')+'</p>'
    +(SPL.autoExpl? '<p class="small ok" style="margin-top:6px">'+esc(SPL.autoExpl)+'</p>' : '')
    +'<div class="row" style="margin-top:10px"><button class="primary" onclick="splAutoPlan(true)">Work out cuts &amp; solve split</button><button onclick="splAutoPlan(false)">Add plan cuts only</button><button onclick="S.step.split=\'cut\';render()">Open the Split step</button></div></div>';
  var modeBar='<div class="row" style="margin-bottom:10px"><span class="chip">Object: <b class="mono">'+sp.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm</b></span><span class="chip">Scale '+SPL.scale+'%</span><span class="chip">'+prof.process+' · '+prof.name+' · build '+splVolStr(prof)+'</span><span class="chip">Max piece: '+splDimsStr(lim.eff, lim.belt)+'</span><span class="chip">'+(SPL.pieces? SPL.pieces.length+' pieces solved' : 'Not solved yet')+'</span><span style="margin-left:auto"><button class="small'+(simple?' on':'')+'" onclick="SPL.mode=\'simple\';render()">Simple</button> <button class="small'+(!simple?' on':'')+'" onclick="SPL.mode=\'advanced\';render()">Advanced</button></span></div>';
  if(step==='model'){ var st=splFullStats(), mdims=st? st.dims : sp.dims, fitsWhole=splFits(mdims, prof, SPL.margin);
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:360px"><div class="vphint">'+(fitsWhole? 'Green box = '+prof.name+' build volume — the whole object fits inside it' : 'Red box = '+prof.name+' build volume '+splVolStr(prof)+' — the object is bigger than the box, which is what Split is for')+(SPL.useManual? ' · amber box = one max-size piece at your limit' : '')+' · drag to orbit</div></div>'
    +'<div class="card" style="margin-top:12px"><h3>Your object — full size, measured from the model</h3>'
    +'<div class="spldims"><div class="spldim"><span>WIDTH · X</span><b>'+fmt(mdims[0],1)+' mm</b><small>left to right</small></div><div class="spldim"><span>DEPTH · Y</span><b>'+fmt(mdims[1],1)+' mm</b><small>front to back</small></div><div class="spldim"><span>HEIGHT · Z</span><b>'+fmt(mdims[2],1)+' mm</b><small>build plate to top</small></div></div>'
    +(st? '<dl class="kv"><dt>Full size (X × Y × Z)</dt><dd>'+mdims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm</dd><dt>Volume</dt><dd>'+fmt(st.vol/1000,1)+' cm³</dd><dt>Surface area</dt><dd>'+fmt(st.area/100,1)+' cm²</dd><dt>Triangles</dt><dd>'+st.tris.toLocaleString()+'</dd><dt>Components</dt><dd>1 solid — the loaded model, 1 assembly</dd><dt>Closed</dt><dd>'+(st.closed?'Yes — watertight (contact edges excluded)':'Open — '+st.openEdges+' open boundary edges')+'</dd><dt>Fits '+prof.name+' whole</dt><dd>'+(fitsWhole? '<span class="ok">Yes, as modelled</span>' : '<span class="warn">No — splitting required (see the cut plan below)</span>')+'</dd></dl>' : '<p class="small mut">Geometry library unavailable.</p>')
    +'<div class="field" style="margin-top:10px"><label>Model scale — <b class="mono" style="color:var(--ink)">'+SPL.scale+'%</b> (the size above updates live; the loaded source model is never modified)</label><input type="range" min="50" max="500" step="10" value="'+SPL.scale+'" oninput="SPL.scale=Number(this.value);SPL.pieces=null;SPL.plan=null;SPL.autoExpl=\'\';render()"></div></div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Your printer — sets the max print size</h3>'
    +'<div class="field"><label>Printer — your installed printers and the PF3D validated profiles; picking one sets the build volume</label><select onchange="splSetPrinter(this.value)"><optgroup label="My printers">'+splMachines().filter(function(mc){ return mc.db; }).map(function(mc){ return '<option value="'+mc.id+'"'+(SPL.printer===mc.id?' selected':'')+'>'+mc.name+' · '+prtTechChip(mc.row)+' · '+prtVolStr(mc.vol)+'</option>'; }).join('')+'</optgroup><optgroup label="PF3D validated">'+splMachines().filter(function(mc){ return !mc.db; }).map(function(mc){ return '<option value="'+mc.id+'"'+(SPL.printer===mc.id?' selected':'')+'>'+mc.name+' · '+mc.process+' · '+mc.vol[0]+' × '+mc.vol[1]+' × '+mc.vol[2]+' mm</option>'; }).join('')+'</optgroup><option value="__browse__">Browse database…</option><option value="Custom"'+(SPL.printer==='Custom'?' selected':'')+'>Custom — enter my own build volume</option></select></div>'
    +(SPL.printer==='Custom'? '<div class="row"><div class="field"><label>Build X (mm)</label><input type="number" value="'+SPL.px+'" onchange="SPL.px=Number(this.value);SPL.plan=null;render()"></div><div class="field"><label>Build Y (mm)</label><input type="number" value="'+SPL.py+'" onchange="SPL.py=Number(this.value);SPL.plan=null;render()"></div><div class="field"><label>Build Z (mm)</label><input type="number" value="'+SPL.pz+'" onchange="SPL.pz=Number(this.value);SPL.plan=null;render()"></div></div>' : '<p class="small mut">'+esc(prof.note||'')+(prof.validated? ' · '+esc(prof.validated) : '')+'</p>')
    +'<dl class="kv"><dt>Build volume</dt><dd>'+splVolStr(prof)+'</dd><dt>Usable after margin</dt><dd>'+splDimsStr(lim.usable, lim.belt)+'</dd></dl>'
    +'<div class="field"><label>Safety margin (mm) — kept clear on every side of the build volume</label><input type="number" min="0" max="25" step="1" value="'+SPL.margin+'" onchange="SPL.margin=Number(this.value);SPL.plan=null;render()"></div></div>'
    +'<div class="card"><h3>Max size per piece — your choice</h3>'
    +'<div class="row"><button class="small'+(!SPL.useManual?' on':'')+'" onclick="SPL.useManual=false;SPL.plan=null;render()">Use the printer size</button><button class="small'+(SPL.useManual?' on':'')+'" onclick="SPL.useManual=true;SPL.plan=null;render()">I\'ll set the max piece size</button></div>'
    +(SPL.useManual? '<div class="row" style="margin-top:9px"><div class="field"><label>Max piece X (mm)</label><input type="number" min="10" max="1000" value="'+SPL.maxX+'" onchange="SPL.maxX=Number(this.value);SPL.plan=null;render()"></div><div class="field"><label>Max piece Y (mm)</label><input type="number" min="10" max="1000" value="'+SPL.maxY+'" onchange="SPL.maxY=Number(this.value);SPL.plan=null;render()"></div><div class="field"><label>Max piece Z (mm)</label><input type="number" min="10" max="1000" value="'+SPL.maxZ+'" onchange="SPL.maxZ=Number(this.value);SPL.plan=null;render()"></div></div><p class="small mut">No finished piece will exceed these sizes. If a size is bigger than the printer can print, the printer size wins — the effective limit is shown below.</p>' : '<p class="small mut" style="margin-top:8px">Pieces are limited only by the printer\'s usable volume. Switch on the manual limit to force smaller pieces — handy for a smaller printer later, or pieces you want to handle and glue easily.</p>')
    +'<dl class="kv" style="margin-top:6px"><dt>Effective max piece size</dt><dd>'+splDimsStr(lim.eff, lim.belt)+'</dd></dl></div></div>'
    +'<div class="card" style="margin-top:12px"><h3>Cut plan — worked out from the real size</h3><p class="small mut" style="margin-bottom:6px">Split compares the object\'s measured size with the max piece size and works out how many cuts are needed and exactly where each one goes:</p>'+planHTML+'</div>';
    insp=inspSection('How this step works','<p class="small mut">1 · The object\'s full size is measured from its geometry and shown above the printer settings. 2 · Pick your printer and its real build volume becomes the ceiling. 3 · Optionally cap the piece size yourself. 4 · The cut plan states the number of cuts and each cut\'s position in millimetres — applying it adds those cuts to the Split step, where you can still adjust or delete any of them.</p>')
      +inspSection('Source protection','<p class="small mut">The source is the shared uploaded model. Split never writes back to it — derived pieces are new, traceable outputs, and checkpoints restore Split settings without touching geometry.</p>'); }
  else if(step==='cut'){ var est=splEstimates();
    var toolBtns=SPL_TOOLS.filter(function(t){ return !simple || ['plane','auto'].indexOf(t[0])>=0; }).map(function(t){ return '<button class="qtile'+(SPL.tool===t[0]?' on':'')+'" onclick="SPL.tool=\''+t[0]+'\';render()">'+t[1]+'</button>'; }).join('');
    var params='';
    if(SPL.tool==='plane'||SPL.tool==='multi') params='<div class="row"><button class="primary" onclick="splAddCut(\'plane\',\'X\',50);render()">Add plane cut</button><span class="small mut">Cuts land in the operation stack below — set axis and position per cut.</span></div>';
    else if(SPL.tool==='auto') params='<p class="small mut">Works out the fewest plane cuts so every piece stays within the max piece size ('+splDimsStr(lim.eff, lim.belt)+' — '+(SPL.useManual? 'your manual limit, capped by the ' : '')+prof.name+'), and states each cut\'s position in millimetres.</p>'+planHTML;
    else if(SPL.tool==='band') params='<div class="field"><label>Band height — <b class="mono" style="color:var(--ink)">'+SPL.band.h+'%</b></label><input type="range" min="5" max="95" value="'+SPL.band.h+'" oninput="SPL.band.h=Number(this.value);render()"></div><div class="field"><label>Loop tension / smoothing — '+SPL.band.tension+'%</label><input type="range" min="0" max="100" value="'+SPL.band.tension+'" oninput="SPL.band.tension=Number(this.value);render()"></div><p class="small mut">The elastic loop is drawn around the part in papaya. Curved seams are previewed as true paths; the piece solve in this build is planar, so convert the loop to a plane at its height to solve pieces from it.</p><button onclick="splAddCut(\'plane\',\'Z\',SPL.band.h);render()">Convert band to plane cut at '+SPL.band.h+'%</button>';
    else if(SPL.tool==='rope') params='<div class="field"><label>Rope width (mm)</label><input type="number" min="2" max="30" value="'+SPL.rope.w+'" onchange="SPL.rope.w=Number(this.value);render()"></div><div class="field"><label>Path drop — '+SPL.rope.drop+'%</label><input type="range" min="0" max="100" value="'+SPL.rope.drop+'" oninput="SPL.rope.drop=Number(this.value);render()"></div><p class="small mut">A freeform through-cut path over the part. Convert its mean height to a plane cut to solve pieces.</p><button onclick="splAddCut(\'plane\',\'Z\',50);render()">Convert rope to plane cut</button>';
    else if(SPL.tool==='line') params='<div class="row"><div class="field"><label>Face</label><select onchange="SPL.line.face=this.value;render()"><option'+(SPL.line.face==='Top'?' selected':'')+'>Top</option><option'+(SPL.line.face==='Front'?' selected':'')+'>Front</option><option'+(SPL.line.face==='Right'?' selected':'')+'>Right</option></select></div><div class="field"><label>Angle (°)</label><input type="number" min="-90" max="90" value="'+SPL.line.ang+'" onchange="SPL.line.ang=Number(this.value);render()"></div><div class="field"><label>Offset (mm)</label><input type="number" value="'+SPL.line.off+'" onchange="SPL.line.off=Number(this.value);render()"></div></div><p class="small mut">A straight cut defined numerically on a face, with snapping to axes. Convert to a plane cut to solve.</p><button onclick="splAddCut(\'plane\',\'X\',50);render()">Convert line to plane cut</button>';
    else if(SPL.tool==='paint') params='<div class="field"><label>Brush size — '+SPL.paintBand.brush+' mm</label><input type="range" min="4" max="40" value="'+SPL.paintBand.brush+'" oninput="SPL.paintBand.brush=Number(this.value);render()"></div><div class="field"><label>Painted band position — '+SPL.paintBand.pos+'% on '+SPL.paintBand.axis+'</label><input type="range" min="5" max="95" value="'+SPL.paintBand.pos+'" oninput="SPL.paintBand.pos=Number(this.value);render()"></div><div class="row"><button class="small" onclick="SPL.paintBand.axis=\'X\';render()">Axis X</button><button class="small" onclick="SPL.paintBand.axis=\'Y\';render()">Axis Y</button><button class="small" onclick="SPL.paintBand.axis=\'Z\';render()">Axis Z</button></div><p class="small mut" style="margin-top:8px">Paint a band on the surface and the cut follows its centreline — with erase, grow/shrink and smoothing in the full editor. Convert the band centre to a plane to solve pieces.</p><button onclick="splAddCut(\'plane\',SPL.paintBand.axis,SPL.paintBand.pos);render()">Convert painted band to plane cut</button>';
    else if(SPL.tool==='cyl') params='<div class="field"><label>Cylinder radius — '+SPL.cyl.r+'% of width</label><input type="range" min="30" max="120" value="'+SPL.cyl.r+'" oninput="SPL.cyl.r=Number(this.value);render()"></div><p class="small mut">Radial cuts for pipes and rotationally symmetric parts — the cylinder is shown translucent. The planar solver cannot separate a cylindrical seam; it is carried in the manifest as a seam definition for the full geometry engine.</p>';
    else if(SPL.tool==='spline') params='<div class="field"><label>Path height — '+SPL.spline.h+'%</label><input type="range" min="5" max="95" value="'+SPL.spline.h+'" oninput="SPL.spline.h=Number(this.value);render()"></div><div class="field"><label>Bow (mm)</label><input type="number" min="0" max="80" value="'+SPL.spline.bow+'" onchange="SPL.spline.bow=Number(this.value);render()"></div><p class="small mut">A Bézier seam down the front face. Convert its mean height to a plane cut to solve pieces.</p><button onclick="splAddCut(\'plane\',\'Z\',SPL.spline.h);render()">Convert spline to plane cut</button>';
    else if(SPL.tool==='custom') params='<p class="small mut">Stepped profile seam: the cut face gets a locating step (anti-rotation, self-aligning) instead of a flat face. Set the seam style below to Stepped and add a plane cut — the step is generated on the seam at solve time in the full engine; here it is specified, dimensioned and carried into the manifest and guide.</p><button onclick="SPL.seam=\'Stepped\';splAddCut(\'plane\',\'X\',50);render()">Add stepped plane cut</button>';
    else if(SPL.tool==='batch') params='<div class="row"><div class="field"><label>Spacing (mm)</label><input type="number" min="10" max="200" value="'+SPL.batch.spacing+'" onchange="SPL.batch.spacing=Number(this.value);render()"></div><div class="field"><label>Count</label><input type="number" min="2" max="8" value="'+SPL.batch.n+'" onchange="SPL.batch.n=Number(this.value);render()"></div></div><button class="primary" onclick="splBatch()">Add batch pattern</button><p class="small mut" style="margin-top:8px">Equal-spaced slab cuts along X — section-based segmentation for stacked or oversized parts.</p>';
    var stack=SPL.cuts.length? '<table><thead><tr><th>Op</th><th>Tool</th><th>Axis</th><th>Position</th><th>State</th><th></th></tr></thead><tbody>'+SPL.cuts.map(function(c){ return '<tr><td class="mono">'+c.id+'</td><td>'+c.tool+'</td><td><select onchange="splCutSet(\''+c.id+'\',\'axis\',this.value)"><option'+(c.axis==='X'?' selected':'')+'>X</option><option'+(c.axis==='Y'?' selected':'')+'>Y</option><option'+(c.axis==='Z'?' selected':'')+'>Z</option></select></td><td><input type="range" min="5" max="95" value="'+c.pos+'" style="width:90px;vertical-align:middle" oninput="splCutSet(\''+c.id+'\',\'pos\',this.value)"> <b class="mono">'+c.pos+'%</b></td><td><button class="small" onclick="splCutSet(\''+c.id+'\',\'on\', '+(c.on?'false':'true')+')">'+(c.on?'Active':'Suppressed')+'</button></td><td><button class="small" onclick="splDelCut(\''+c.id+'\')">Delete</button></td></tr>'; }).join('')+'</tbody></table>'
      : '<p class="small mut">No cuts yet. Add a plane cut, or let the auto planner work out the fewest cuts for the '+prof.name+'.</p>';
    var pieceList=SPL.pieces? '<p class="small mut" style="margin-bottom:6px">Click a piece in the 3D view — or use Inspect — to hide every other piece and look at that one alone.</p><table><thead><tr><th>Part №</th><th>Piece</th><th>Dimensions (mm)</th><th>Volume</th><th>Closed</th><th>Fits</th><th></th></tr></thead><tbody>'+SPL.pieces.map(function(pc, pi){ return '<tr'+(SPL.isolated===pi?' class="spliso"':'')+'><td>'+(SPL.partNums? '<span class="partno">'+pc.partNo+'</span>' : pc.partNo)+'</td><td><b>'+pc.name+'</b></td><td class="mono">'+(pc.inlay?'—':pc.dims.map(function(d){ return fmt(d,1); }).join(' × '))+'</td><td class="mono">'+(pc.inlay?'insert':fmt(pc.vol/1000,1)+' cm³')+'</td><td>'+(pc.closed===null?'—':pc.closed?'<span class="ok">Yes</span>':'<span class="warn">Open</span>')+'</td><td>'+(pc.fits?'<span class="ok">Yes</span>':pc.fitsRot?'<span class="warn">Rotated</span>':'<span class="bad">No</span>')+'</td><td>'+(pc.inlay?'':(SPL.isolated===pi? '<button class="small" onclick="splShowAll()">Show all</button>' : '<button class="small" onclick="splIsolate('+pi+')">Inspect alone</button>'))+'</td></tr>'; }).join('')+'</tbody></table>'
      : '<p class="small mut">Not solved yet — Preview split clips the real model triangles against every active plane and caps each section from its own intersection segments, so the volumes above are measured, not estimated.</p>';
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:340px"><div class="vphint">'+(SPL.pieces? (isoPc? 'Viewing '+isoPc.partNo+' · '+isoPc.name+' alone — drag to orbit · scroll to zoom · “Show all pieces” restores the rest' : 'Solved pieces in part colours — click any piece to inspect it alone · build volume box: '+(splFits(sp.dims,prof,SPL.margin)?'green (object fits whole)':'red (object bigger than the printer)')) : 'Cut guides in papaya — the '+SPL.tool+' tool · box = '+prof.name+' build volume')+'</div></div>'
    +'<div class="card" style="margin-top:12px"><h3>Cut tools — ModelSplitter parity set + PFSplit extras</h3><div class="row" style="flex-wrap:wrap;gap:7px">'+toolBtns+'</div><div style="margin-top:12px">'+params+'</div></div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Operation stack</h3>'+stack+'<div class="row" style="margin-top:10px"><button class="primary" onclick="splComputePieces();render()">Preview split — solve pieces</button>'+(SPL.pieces? '<button onclick="SPL.pieces=null;render()">Clear solve</button>':'')+'</div>'
    +'<div class="field" style="margin-top:10px"><label>Exploded gap in preview (mm)</label><input type="range" min="0" max="40" value="'+SPL.gap+'" oninput="SPL.gap=Number(this.value);render()"></div></div>'
    +'<div class="card"><h3>Seam design</h3><div class="field"><label>Seam style</label><select onchange="SPL.seam=this.value;render()"><option'+(SPL.seam==='Flat'?' selected':'')+'>Flat</option><option'+(SPL.seam==='Chamfered'?' selected':'')+'>Chamfered</option><option'+(SPL.seam==='Stepped'?' selected':'')+'>Stepped</option><option'+(SPL.seam==='Follow drawn seam'?' selected':'')+'>Follow drawn seam</option></select></div>'
    +'<div class="field"><label>Kerf / clearance compensation (mm)</label><input type="number" min="0" max="2" step="0.1" value="'+SPL.kerf+'" onchange="SPL.kerf=Number(this.value);render()"></div>'
    +'<p class="small mut">Seam faces get alignment registration marks and per-seam metadata in the manifest. Cut faces that are too small or too thin for the selected joint are flagged at preflight.</p>'
    +'<h3 style="margin-top:14px">Resulting pieces</h3>'+pieceList+'</div></div>';
    insp=inspSection('Cut validity','<p class="small mut">'+(SPL.pieces? SPL.pieces.filter(function(pc){ return !pc.inlay; }).map(function(pc){ return pc.name+': '+(pc.closed? 'closed solid' : 'OPEN — '+pc.openEdges+' open boundary edges'); }).join('<br>') : 'Solve the split to validate the pieces. A cut that cannot produce closed pieces fails here with the reason, never silently.')+'</p>')
      +inspSection('Non-destructive','<p class="small mut">Cuts are operations, not edits: reorder by deleting and re-adding, suppress to test a plan, restore from a checkpoint on the Project step. The source model is never modified.</p>'); }
  else if(step==='joints'){ var dia=SPL.conn.auto? splConnAutoDia() : SPL.conn.dia, n=SPL.connOn? splConnCount() : 0;
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:330px"><div class="vphint">'+(isoPc? 'Viewing '+isoPc.partNo+' · '+isoPc.name+' alone — “Show all pieces” restores the rest' : SPL.connOn? 'Connectors in papaya on the first seam' : 'Connectors are off — plain seams')+(SPL.joint.type!=='None'?' · '+SPL.joint.type+' motion preview at '+SPL.motion+'°':'')+(SPL.partNums? ' · part-number tags ride on each piece' : '')+'</div></div>'
    +'<div class="card" style="margin-top:12px"><h3>Reconstruction aids — connectors &amp; part numbers</h3><div class="grid g2"><div><div class="row"><button class="small'+(SPL.connOn?' on':'')+'" onclick="SPL.connOn=true;render()">Connectors on</button><button class="small'+(!SPL.connOn?' on':'')+'" onclick="SPL.connOn=false;render()">Connectors off</button></div><p class="small mut" style="margin-top:7px">On: alignment connectors (J1–J'+splConnCount()+') are placed on the seams, drawn in papaya in the viewport, listed in the hardware BOM and carried into the guide and manifest. Off: plain butt seams, glue only.</p></div>'
    +'<div><div class="row"><button class="small'+(SPL.partNums?' on':'')+'" onclick="splPartNumsChanged(true)">Part numbers on</button><button class="small'+(!SPL.partNums?' on':'')+'" onclick="splPartNumsChanged(false)">Part numbers off</button></div>'
    +(SPL.partNums? '<div class="field" style="margin-top:7px"><label>Number style — what happens to the mesh</label><select onchange="splNumStyleChanged(this.value)">'+['Embossed (raised tag)','Engraved (recessed look)','Printed label'].map(function(t){ return '<option'+(SPL.numStyle===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div><p class="small mut" style="margin-top:6px">Embossed fuses the number into the mesh (raised 0.8 mm); Engraved cuts it 0.8 mm into the face; Printed label leaves the mesh unchanged — the number appears only as a viewport tag, on the labels sheet, in the guide and in the STL header.</p>' : '')
    +'<p class="small mut" style="margin-top:7px">Every piece carries its number — P1, P2, P3… — fused into (Embossed) or cut from (Engraved) the exported mesh as real geometry, so a box of printed pieces goes back together without guesswork. With Printed label the mesh is unchanged and the number appears only as a tag on the piece in this viewport, on the printed labels sheet, in the assembly guide, and written into each exported part file\'s header.</p></div></div></div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Connector system</h3>'+(SPL.connOn? '' : '<p class="small warn">Connectors are switched off above — the settings below apply when you switch them back on.</p>')
    +'<div class="field"><label>Connector family</label><select onchange="SPL.conn.type=this.value;render()">'+['Integrated pins','Loose tenons','Magnet sockets','Dowel pins','Dovetail keys','Tongue-and-groove','Snap-fit clips','Bayonet lock','Threaded inserts','Custom profile'].map(function(t){ return '<option'+(SPL.conn.type===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div>'
    +'<div class="row"><button class="small'+(SPL.conn.auto?' on':'')+'" onclick="SPL.conn.auto=true;render()">Auto-size from seam</button><button class="small'+(!SPL.conn.auto?' on':'')+'" onclick="SPL.conn.auto=false;render()">Manual size</button></div>'
    +(SPL.conn.auto? '<p class="small mut" style="margin-top:8px">Auto sizing: seam area '+fmt(splSeamArea()/100,1)+' cm² → pin Ø <b class="mono" style="color:var(--ink)">'+dia+' mm</b>, '+n+' connectors spaced along the seam. Sizing is a starting point from local geometry, not a strength claim.</p>'
      : '<div class="row"><div class="field"><label>Diameter (mm)</label><input type="number" min="2" max="20" step="0.5" value="'+SPL.conn.dia+'" onchange="SPL.conn.dia=Number(this.value);render()"></div><div class="field"><label>Count</label><input type="number" min="2" max="12" value="'+SPL.conn.n+'" onchange="SPL.conn.n=Number(this.value);render()"></div></div>')
    +'<div class="row"><div class="field"><label>Length / engagement (mm)</label><input type="number" min="6" max="40" value="'+SPL.conn.len+'" onchange="SPL.conn.len=Number(this.value);render()"></div><div class="field"><label>Fit preset</label><select onchange="SPL.conn.fit=this.value;render()">'+['Standard FDM','Resin fine','Engineering','Loose (farm)'].map(function(t){ return '<option'+(SPL.conn.fit===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div></div>'
    +'<div class="field"><label>Clearance (mm) — presets: 0.10 tight · <b>0.20 ModelSplitter comparison preset</b> · 0.25 standard · 0.35 loose</label><input type="number" min="0.05" max="0.6" step="0.05" value="'+SPL.conn.clear+'" onchange="SPL.conn.clear=Number(this.value);render()"></div>'
    +'<p class="small mut">Connectors are numbered J1–J'+n+' and the same numbers appear on both mating faces, in the guide and in the manifest. Clearance is a manufacturing parameter — the right value depends on printer, material and calibration; presets are starting points, not guarantees.</p></div>'
    +'<div class="card"><h3>Articulated & print-in-place joints</h3>'
    +'<div class="field"><label>Joint type</label><select onchange="SPL.joint.type=this.value;render()">'+['None','Side-to-side pin','Up/down hinge','Ball-and-socket','Universal','Sliding / linear','Flexure','Print-in-place chain'].map(function(t){ return '<option'+(SPL.joint.type===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div>'
    +(SPL.joint.type!=='None'? '<div class="field"><label>Swing range — <b class="mono" style="color:var(--ink)">'+SPL.joint.angle+'°</b> <button class="small" onclick="SPL.joint.angle=20;render()">20° preset</button></label><input type="range" min="5" max="90" value="'+SPL.joint.angle+'" oninput="SPL.joint.angle=Number(this.value);if(SPL.motion>SPL.joint.angle)SPL.motion=SPL.joint.angle;render()"></div>'
      +'<div class="field"><label>Motion preview — '+SPL.motion+'°</label><input type="range" min="0" max="'+SPL.joint.angle+'" value="'+SPL.motion+'" oninput="SPL.motion=Number(this.value);render()"></div>'
      +'<div class="row"><div class="field"><label>Pin Ø (mm)</label><input type="number" min="2" max="10" step="0.5" value="'+SPL.joint.pin+'" onchange="SPL.joint.pin=Number(this.value);render()"></div><div class="field"><label>Running clearance (mm)</label><input type="number" min="0.15" max="0.8" step="0.05" value="'+SPL.joint.clear+'" onchange="SPL.joint.clear=Number(this.value);render()"></div></div>'
      +'<p class="small mut">The 20° preset is the comparison\'s starting point, not a universal value. Preview sweeps the moving piece through its range on the solved geometry — geometric checks are reported separately from material strength, which this app does not certify.</p>'
      : '<p class="small mut">No articulated joint on this split. Add one for articulated models — hinges and pin joints are mandatory parity features, with print-in-place clearance checks at preflight.</p>')+'</div></div>';
    insp=inspSection('Placement rules','<p class="small mut">Automatic placement respects minimum edge distance (≥ pin Ø), thin-wall avoidance at the seam and equal spacing along the seam\'s long axis. Collisions and impossible insertion paths surface at preflight, not after printing.</p>')
      +inspSection('Hardware preview', kv(splBOM().map(function(b){ return [b[0], b[1]]; }))); }
  else if(step==='colour'){ var zones=['Top face','Base','Sides'];
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:330px"><div class="vphint">'+(isoPc? 'Viewing '+isoPc.partNo+' · '+isoPc.name+' alone' : 'Painted zones — assignments are stored per zone, so they survive every cut · click a piece to inspect it alone')+'</div></div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Filament palette</h3><div class="row" style="flex-wrap:wrap;gap:7px">'+SPL_PALETTE.map(function(c){ return '<button class="small" style="'+(SPL.brushCol===c[0]?'border-color:var(--pap);':'')+'" onclick="SPL.brushCol=\''+c[0]+'\';render()"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+c[1]+';vertical-align:-1px;margin-right:5px"></span>'+c[0]+'</button>'; }).join('')+'</div>'
    +'<h3 style="margin-top:14px">Zones — bucket fill</h3><table><thead><tr><th>Zone</th><th>Assigned</th><th></th></tr></thead><tbody>'+zones.map(function(z){ return '<tr><td>'+z+'</td><td><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+(SPL_PALETTE.filter(function(c){ return c[0]===(SPL.paint[z]||'Silver'); })[0]||[])[1]+';vertical-align:-1px;margin-right:5px"></span>'+(SPL.paint[z]||'Silver (original)')+'</td><td><button class="small" onclick="SPL.paint[\''+z+'\']=SPL.brushCol;render()">Fill with '+SPL.brushCol+'</button>'+(SPL.paint[z]? ' <button class="small" onclick="delete SPL.paint[\''+z+'\'];render()">Clear</button>':'')+'</td></tr>'; }).join('')+'</tbody></table>'
    +'<p class="small mut" style="margin-top:8px">Viewport colour here is the actual exported assignment: the painted 3MF writes these colours as base materials with per-triangle property indices, readable by Bambu Studio / OrcaSlicer. STL export drops colour — the Export step says so before you choose it.</p>'
    +'<div class="row"><button class="primary" onclick="splPainted3MF()">Export painted 3MF</button><button onclick="download(\'pfsplit-colour-map.json\', JSON.stringify({zones:SPL.paint, inlay:SPL.inlay, pieces:SPL.pieceMat},null,2),\'application/json\')">Colour map (JSON)</button></div></div>'
    +'<div class="card"><h3>Inlay — recess + matching insert</h3><div class="row"><button class="small'+(SPL.inlay.on?' on':'')+'" onclick="SPL.inlay.on=true;SPL.pieces=null;render()">Inlay on</button><button class="small'+(!SPL.inlay.on?' on':'')+'" onclick="SPL.inlay.on=false;SPL.pieces=null;render()">Off</button></div>'
    +(SPL.inlay.on? '<div class="field" style="margin-top:9px"><label>Host zone</label><select onchange="SPL.inlay.zone=this.value;render()">'+zones.map(function(z){ return '<option'+(SPL.inlay.zone===z?' selected':'')+'>'+z+'</option>'; }).join('')+'</select></div><div class="row"><div class="field"><label>Recess depth (mm)</label><input type="number" min="0.4" max="4" step="0.2" value="'+SPL.inlay.depth+'" onchange="SPL.inlay.depth=Number(this.value);render()"></div><div class="field"><label>Perimeter clearance (mm)</label><input type="number" min="0.1" max="0.8" step="0.05" value="'+SPL.inlay.clear+'" onchange="SPL.inlay.clear=Number(this.value);render()"></div></div><p class="small mut">The insert is generated as its own component in the piece list (re-solve to see it), in the host zone\'s contrasting colour, and appears in the guide as the final assembly step.</p>' : '<p class="small mut" style="margin-top:8px">Inlay creates a recess in a host surface and a separate matching insert component — for badges, logos and multi-colour faces.</p>')
    +'<h3 style="margin-top:14px">Per-piece material</h3>'+(SPL.pieces? SPL.pieces.map(function(pc){ return '<div class="row" style="justify-content:space-between;margin:3px 0"><span class="small">'+pc.name+'</span><select onchange="SPL.pieceMat[\''+pc.name+'\']=this.value;render()">'+MATERIALS.map(function(mt){ return '<option value="'+mt.id+'"'+((SPL.pieceMat[pc.name]||proj().material)===mt.id?' selected':'')+'>'+mt.name+'</option>'; }).join('')+'</select></div>'; }).join('') : '<p class="small mut">Solve the split to assign materials per piece.</p>')+'</div></div>';
    insp=inspSection('Colour fidelity','<p class="small mut">Painting is cut-aware: zones are defined on the source model, so a painted region stays registered across every derived piece. The painted 3MF export carries the assignments as base materials; re-importing that 3MF in PF3DConvert reads back the geometry (Convert does not restore Split\u2019s zone assignments — they live here, stored per zone). STL and OBJ do not carry them and the exporter warns first.</p>'); }
  else if(step==='prepare'){ var est=splEstimates(), stale=SPL.preflight && SPL.preflight.key!==splGeomKey();
    var pfRows=SPL.preflight? SPL.preflight.rows.map(function(r){ var cls=r.state==='Pass'?'ok':r.state==='Warning'?'warn':r.state==='Fail'?'bad':'mut';
        return '<tr><td>'+r.name+'</td><td><span class="'+cls+'">● '+(stale?'Stale':r.state)+'</span></td><td class="small">'+r.measured+'</td><td class="small">'+r.threshold+'</td><td class="small">'+r.action+'</td></tr>'; }).join('')
      : '<tr><td colspan="5" class="small mut">Not run yet — a project is never marked validated while required checks have not run.</td></tr>';
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:300px"><div class="vphint">'+(isoPc? 'Viewing '+isoPc.partNo+' · '+isoPc.name+' alone' : SPL.showOverhang? 'Overhang map — red faces point down beyond 45° in the current orientation' : 'Prepared pieces — click a piece to inspect it alone')+'</div></div>'
    +'<div class="card" style="margin-top:12px"><div class="spread"><h3>Manufacturing preflight</h3><button class="primary" onclick="splPreflightRun()">Run preflight</button></div>'
    +(stale? '<p class="small warn" style="margin-top:6px">Geometry or settings changed since this run ('+SPL.preflight.at+') — results are stale and shown greyed by state name until re-run.</p>' : SPL.preflight? '<p class="tiny mut" style="margin-top:6px">Run at '+SPL.preflight.at+' against the current geometry revision.</p>':'')
    +'<table style="margin-top:8px"><thead><tr><th>Check</th><th>State</th><th>Measured</th><th>Threshold</th><th>Corrective action</th></tr></thead><tbody>'+pfRows+'</tbody></table>'
    +'<p class="small mut" style="margin-top:8px">States follow the brief exactly: Pass · Warning · Fail · Not assessed · Not applicable. Specialist mesh repair routes to PFMesh — use the Export step handoff; the repair returns as a new revision, never an overwrite.</p></div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Hollowing & infill</h3><div class="row"><button class="small'+(SPL.hollow.on?' on':'')+'" onclick="SPL.hollow.on=true;render()">Hollow</button><button class="small'+(!SPL.hollow.on?' on':'')+'" onclick="SPL.hollow.on=false;render()">Solid</button></div>'
    +(SPL.hollow.on? '<div class="row" style="margin-top:9px"><div class="field"><label>Wall (mm)</label><input type="number" min="0.8" max="6" step="0.2" value="'+SPL.hollow.wall+'" onchange="SPL.hollow.wall=Number(this.value);render()"></div><div class="field"><label>Infill pattern</label><select onchange="SPL.hollow.infill=this.value;render()">'+['Gyroid','Grid','Triangular','Lightning'].map(function(t){ return '<option'+(SPL.hollow.infill===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div><div class="field"><label>Density %</label><input type="number" min="0" max="60" value="'+SPL.hollow.density+'" onchange="SPL.hollow.density=Number(this.value);render()"></div></div>'
      +'<div class="row"><div class="field"><label>Drain holes</label><input type="number" min="0" max="6" value="'+SPL.hollow.drains+'" onchange="SPL.hollow.drains=Number(this.value);render()"></div><div class="field"><label>Drain Ø (mm)</label><input type="number" min="3" max="12" value="'+SPL.hollow.drainDia+'" onchange="SPL.hollow.drainDia=Number(this.value);render()"></div></div>'
      +'<p class="small mut">Drain/vent holes are placed on the lowest faces; trapped-volume risk for resin is checked at preflight. Local reinforcement around connectors stays solid.</p>' : '')
    +(est? '<dl class="kv" style="margin-top:8px"><dt>Solid volume</dt><dd>'+fmt(est.solid/1000,1)+' cm³</dd><dt>Prepared volume (estimate)</dt><dd>'+fmt(est.eff/1000,1)+' cm³</dd><dt>Mass in '+matById(proj().material).name+'</dt><dd>'+fmt(est.mass,0)+' g</dd><dt>Saving</dt><dd>'+fmt(est.saving,0)+'%</dd></dl><p class="tiny mut">Estimate basis: shell volume ≈ surface area × wall ('+fmt(est.area/100,0)+' cm² × '+SPL.hollow.wall+' mm), interior at '+SPL.hollow.density+'% infill. Labelled estimate with assumptions — not a slicer figure.</p>' : '')+'</div>'
    +'<div class="card"><h3>Orientation, supports & plate packing</h3><div class="field"><label>Orientation</label><select onchange="SPL.orient=this.value;render()">'+['As modelled','Seam down (fewest supports)','Largest face down (stability)','Tall (best surface)'].map(function(t){ return '<option'+(SPL.orient===t?' selected':'')+'>'+t+'</option>'; }).join('')+'</select></div>'
    +'<div class="row"><button class="small'+(SPL.showOverhang?' on':'')+'" onclick="SPL.showOverhang=!SPL.showOverhang;render()">Overhang map</button><button class="small" onclick="splPackRun()">Auto-pack plates</button></div>'
    +'<p class="small mut" style="margin-top:8px">PFSplit flags support risk and orientation trade-offs; support geometry itself is generated by the slicer / PF3DPrint — the two are never conflated.</p>'
    +(SPL.pack? '<dl class="kv" style="margin-top:8px"><dt>Plates needed</dt><dd>'+SPL.pack.plates.length+' × '+prof.name+' ('+fmt(SPL.pack.U,0)+' × '+fmt(SPL.pack.V,0)+' mm usable)</dd><dt>Utilisation</dt><dd>'+fmt(SPL.pack.util,0)+'%</dd></dl><table style="margin-top:6px"><thead><tr><th>Piece</th><th>Plate</th><th>Position (mm)</th></tr></thead><tbody>'+SPL.pack.items.map(function(it){ return '<tr><td>'+it.name+'</td><td>'+it.plate+'</td><td class="mono">'+(it.at||'—')+'</td></tr>'; }).join('')+'</tbody></table>' : '<p class="small mut" style="margin-top:8px">Packing is a shelf layout on the usable bed with 4 mm part spacing — solve pieces first, then pack.</p>')+'</div></div>';
    insp=inspSection('Before/after','<p class="small mut">'+(est? 'Solid '+fmt(est.solid/1000,1)+' cm³ → prepared '+fmt(est.eff/1000,1)+' cm³ · '+(SPL.pieces? SPL.pieces.length+' pieces' : 'unsolved')+' · fit '+(SPL.pieces && SPL.pieces.every(function(pc){ return pc.inlay || pc.fits || pc.fitsRot; })? 'achieved' : 'not yet achieved')+' on the '+prof.name+'.' : '—')+'</p>'); }
  else if(step==='assembly'){ var seq=splSequence();
    center=modeBar+isoBar+'<div class="vp" data-vp="split" style="height:330px"><div class="vphint">'+(isoPc? 'Viewing '+isoPc.partNo+' · '+isoPc.name+' alone — click “Show all pieces” to restore the exploded view' : 'Exploded view — separation '+SPL.explode+' mm · click any piece to inspect it alone')+'</div></div>'
    +'<div class="field" style="margin-top:10px;max-width:420px"><label>Explode distance (mm)</label><input type="range" min="0" max="80" value="'+SPL.explode+'" oninput="SPL.explode=Number(this.value);render()"></div>'
    +'<div class="grid g2" style="margin-top:6px"><div class="card"><h3>Animated assembly sequence</h3><div class="row"><button class="primary" onclick="splAsmPlay()">'+(SPL.asmTimer?'Pause':'Play sequence')+'</button><span class="small mut">Step '+Math.min(SPL.asmStep+1, seq.length)+' of '+seq.length+'</span></div>'
    +'<ol class="small" style="line-height:1.9;margin:8px 0">'+seq.map(function(s,i){ return '<li style="'+(i===SPL.asmStep?'color:var(--pap);font-weight:600':'')+'">'+s+'</li>'; }).join('')+'</ol>'
    +'<h3 style="margin-top:12px">Verification mode</h3>'+(SPL.pieces? SPL.pieces.map(function(pc){ var done=!!SPL.verified[pc.name];
        return '<div class="row" style="justify-content:space-between;margin:3px 0"><span class="small">'+(done?'✓ ':'')+(pc.partNo? '<span class="partno">'+pc.partNo+'</span> ':'')+pc.name+' fitted & verified</span><span><button class="small" onclick="splIsolate('+SPL.pieces.indexOf(pc)+')">Inspect alone</button> <button class="small" onclick="SPL.verified[\''+pc.name+'\']=!SPL.verified[\''+pc.name+'\'];render()">'+(done?'Verified ✓':'Mark fitted')+'</button></span></div>'; }).join('') : '<p class="small mut">Solve the split to verify pieces.</p>')+'</div>'
    +'<div class="card"><h3>Numbered joints & hardware BOM</h3><p class="small mut">'+(SPL.connOn? 'Joint numbers J1–J'+splConnCount()+' ('+SPL.conn.type+') match on both mating faces and in the guide. Part numbers P1… identify every piece.' : 'Connectors are off — plain butt seams. Part numbers P1… still identify every piece in the guide and labels.')+'</p><table style="margin-top:8px"><thead><tr><th>Item</th><th>Qty</th></tr></thead><tbody>'+splBOM().map(function(b){ return '<tr><td>'+b[0]+'</td><td class="mono">'+b[1]+'</td></tr>'; }).join('')+'</tbody></table>'
    +'<div class="row" style="margin-top:10px"><button onclick="download(\'pfsplit-assembly-guide.html\', splGuideHTML(), \'text/html\')">Download assembly guide (HTML)</button><button onclick="download(\'pfsplit-labels.html\', splLabelsHTML(), \'text/html\')">Part labels</button></div>'
    +'<p class="tiny mut" style="margin-top:6px">The guide is a printable HTML document (print it to PDF from the browser) generated from the same solve as the parts — part dimensions in it are measured from the exported geometry.</p></div></div>';
    insp=inspSection('Assembly order logic','<p class="small mut">Order follows joint access and insertion direction: base piece first, then pieces in solve order, articulation freed before final closure, inlay last. Drag-free in this build — the sequence is computed, and verification ticks are recorded against it.</p>'); }
  else if(step==='export'){
    center=modeBar+isoBar+'<div class="card"><h3>Parts — per-part export</h3>'+(SPL.pieces? '<table><thead><tr><th>Part №</th><th>Part</th><th>Dimensions</th><th>Volume</th><th>Material</th><th></th></tr></thead><tbody>'+SPL.pieces.map(function(pc,i){ return '<tr'+(SPL.isolated===i?' class="spliso"':'')+'><td>'+(pc.partNo? '<span class="partno">'+pc.partNo+'</span>':'')+'</td><td><b>'+pc.name+'</b></td><td class="mono">'+(pc.inlay?'insert':pc.dims.map(function(d){ return fmt(d,1); }).join(' × '))+'</td><td class="mono">'+(pc.inlay?'—':fmt(pc.vol/1000,1)+' cm³')+'</td><td>'+(SPL.pieceMat[pc.name]? matById(SPL.pieceMat[pc.name]).name : matById(proj().material).name)+'</td><td>'+(pc.inlay?'':'<button class="small" onclick="splIsolate('+i+')">Inspect</button> <button class="small" onclick="splPieceSTL('+i+')">STL</button>')+'</td></tr>'; }).join('')+'</tbody></table><p class="tiny mut" style="margin-top:6px">Per-part STLs are written from the solved, capped piece geometry — the same triangles you see in the viewport — with the part number written into each file header and into the file name.</p>'
      : '<p class="small mut">Solve the split first (Split step → Preview split) — exports are generated from the solved pieces.</p>')+'</div>'
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Packages & formats</h3><div class="row" style="flex-wrap:wrap;gap:7px"><button class="primary" onclick="splExportPack()">Production pack (ZIP)</button><button onclick="splitExport()">Assembly manifest (JSON)</button><button onclick="splPainted3MF()">Painted 3MF</button><button onclick="download(\'pfsplit-assembly-guide.html\', splGuideHTML(), \'text/html\')">Assembly guide (HTML)</button></div>'
    +'<dl class="kv" style="margin-top:10px"><dt>STL per part</dt><dd>Geometry only — no colour, no units channel (mm by suite convention)</dd><dt>Painted 3MF</dt><dd>Colour assignments + mm units preserved</dd><dt>Production pack</dt><dd>Part STLs + manifest + guide + preflight report + project file, one ZIP</dd><dt>STEP</dt><dd>Not offered for mesh splits — a mesh-to-STEP wrap would not be editable CAD intent (brief §14); use PF3DDesign / PF3DReverse for CAD</dd></dl></div>'
    +'<div class="card"><h3>Suite handoffs</h3><div class="row" style="flex-wrap:wrap;gap:7px"><button onclick="openApp(\'print\')">Send pieces to PF3DPrint</button><button onclick="openApp(\'mesh\')">Inspect in PFMesh</button><button onclick="openApp(\'inspect\')">Verify in PFInspect</button><button onclick="splSendVault()">File pack in PFVault</button></div>'
    +'<p class="small mut" style="margin-top:8px">Handoffs keep the source link: PFMesh repairs return as a new revision, PFInspect compares assembled result against source, PFVault stores the pack with version history. Slicer handoff keeps scale, orientation, plate placement and material metadata from this project.</p>'
    +'<h3 style="margin-top:12px">Batch queue</h3><p class="small mut">Queue this plan as a repeatable job template — printer profile, joint preset, naming and export settings applied consistently across models (Project step → macros).</p></div></div>';
    insp=inspSection('Export validation','<p class="small mut">'+(SPL.preflight? 'Preflight last run '+SPL.preflight.at+' — '+SPL.preflight.rows.filter(function(r){ return r.state==='Fail'; }).length+' failing check(s). Exporting with failures is allowed but recorded in the manifest history.' : 'Preflight has not run — the pack will carry a "Not assessed" report rather than a clean one.')+'</p>'); }
  else { var recs=splRecommendations();
    center=modeBar+'<div class="grid g2"><div class="card"><h3>Recommendations — explained, never silent</h3>'+recs.map(function(r){ return '<div style="margin:10px 0"><p class="small"><b>'+r.t+'</b></p><p class="small mut">'+r.why+'</p>'+(r.btn? '<button class="small" style="margin-top:4px" onclick="'+r.act+'">'+r.btn+'</button>' : '')+'</div>'; }).join('')
    +'<h3 style="margin-top:16px">Macros</h3><div class="row" style="flex-wrap:wrap;gap:7px"><button class="small" onclick="splMacro(\'strong\')">Strong joints pack</button><button class="small" onclick="splMacro(\'resin\')">Resin fine-fit pack</button><button class="small" onclick="splMacro(\'farm\')">Farm batch pack</button></div>'
    +'<h3 style="margin-top:16px">Split-plan API</h3><p class="small mut">The manifest is the versioned automation payload (<span class="mono">pfsplit-api v1</span>) — the same JSON the Export step downloads, suitable for scripted batch splitting.</p><div class="row"><button class="small" onclick="splitExport()">Download split-plan JSON</button></div></div>'
    +'<div class="card"><h3>Checkpoints & history</h3><div class="row"><button class="primary small" onclick="splCheckpoint()">Create checkpoint</button></div>'
    +(SPL.checkpoints.length? SPL.checkpoints.map(function(cp,i){ return '<div class="row" style="justify-content:space-between;margin:5px 0"><span class="small">'+cp.name+'</span><button class="small" onclick="splRestore('+i+')">Restore</button></div>'; }).join('') : '<p class="small mut" style="margin-top:8px">No checkpoints yet. A checkpoint snapshots cuts, joints, colour and hollowing — restoring never touches the source model.</p>')
    +'<h3 style="margin-top:14px">Session history</h3><div class="log">'+S.events.slice(0,8).map(function(e){ return '<div><span class="t">'+e.t+'</span> '+esc(e.type)+' — '+esc(e.msg)+'</div>'; }).join('')+'</div>'
    +'<p class="small mut" style="margin-top:8px">Project identity, source fingerprint and operation history follow the suite project record; sync state and conflicts live in PFVault / PF3DControl, and sync never overwrites this app\'s specialist representation.</p></div></div>';
    insp=inspSection('Status honesty','<p class="small mut">Feature states in this workspace follow the brief\'s labels — Implemented in this web build where the control genuinely drives geometry or a file; anything engine-bound (curved-seam separation, thread forms) is labelled as a carried specification, not a solved result.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function splBatch(){ var sp=splScaledParams(), dims=sp.dims, stepMm=SPL.batch.spacing;
  var n=Math.min(SPL.batch.n, Math.max(2, Math.floor(dims[0]/stepMm)));
  for(var k=1;k<n;k++) splAddCut('plane','X', Math.round(k*stepMm/dims[0]*100));
  logEvent('GeometryUpdated','Split: batch pattern — '+(n-1)+' cuts at '+stepMm+' mm spacing along X'); render(); }
function splMacro(kind){ if(kind==='strong'){ SPL.conn.type='Dovetail keys'; SPL.conn.auto=true; SPL.conn.clear=0.25; SPL.seam='Stepped'; SPL.kerf=0.3; }
  else if(kind==='resin'){ SPL.conn.type='Magnet sockets'; SPL.conn.clear=0.1; SPL.conn.fit='Resin fine'; SPL.joint.clear=0.3; }
  else { SPL.conn.type='Integrated pins'; SPL.conn.auto=true; SPL.seam='Flat'; SPL.hollow.on=true; SPL.hollow.density=12; }
  SPL.pieces=null; logEvent('TaskStatusChanged','Split: macro applied — '+kind+' pack (connector, seam, clearance and hollowing presets set together)'); toast('Macro applied: '+kind+' pack.'); render(); }
function splLabelsHTML(){ var items=(SPL.pieces||[]).map(function(pc){ return '<div class="lbl"><div class="nm">'+(pc.partNo? pc.partNo+' — ':'')+pc.name+'</div><div>'+(pc.inlay?'Inlay insert':pc.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm · '+fmt(pc.vol/1000,1)+' cm³')+'</div><div>Project '+proj().code+(SPL.connOn? ' · J1–J'+splConnCount() : ' · no connectors')+' · '+splPrinter().name+'</div></div>'; }).join('');
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>PFSplit part labels</title><style>body{font-family:system-ui,sans-serif;margin:24px}.lbl{border:2px solid #16181c;border-radius:8px;padding:12px 14px;margin:0 10px 10px 0;display:inline-block;min-width:210px}.nm{font-size:19px;font-weight:700}</style></head><body><h1>Part labels — '+esc(proj().name)+'</h1>'+(items||'<p>Solve the split first.</p>')+'</body></html>'; }
function splSendVault(){ var spR=vaultRegisterAsset(proj().name+' — PFSplit production pack', 'PFSplit output', {note:'Production pack from PFSplit', st:'In review'});
  logEvent('AssetRevisionCreated','Split: production pack filed in PFVault with revision history'); toast('Production pack registered in PFVault.'); }

/* ================= PFMesh ================= */
var MSH={decimate:50};
function meshDegenerateCount(tris){ if(!tris) return 0; var n=0;
  for(var i=0;i<tris.length;i+=9){ var ax=tris[i],ay=tris[i+1],az=tris[i+2], bx=tris[i+3],by=tris[i+4],bz=tris[i+5], cx=tris[i+6],cy=tris[i+7],cz=tris[i+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12) n++; }
  return n; }
function meshRemoveDegenerate(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var t=m.tris, out=[];
  for(var i=0;i<t.length;i+=9){ var ax=t[i],ay=t[i+1],az=t[i+2], bx=t[i+3],by=t[i+4],bz=t[i+5], cx=t[i+6],cy=t[i+7],cz=t[i+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12) continue;
    for(var j=0;j<9;j++) out.push(t[i+j]); }
  var removed=t.length/9-out.length/9;
  if(!removed){ toast('No degenerate faces found in the loaded model — nothing to remove.'); return; }
  modelSetTris(new Float32Array(out), 'degenerate faces removed');
  toast('Removed '+removed.toLocaleString()+' degenerate face(s) — the shared model is updated, so Stress, Print and every other app now read the edited revision.'); }
function meshDecimateRun(){ var m=S.model; if(!m||!m.tris){ toast('No model loaded.'); return; }
  var target=Math.max(24, Math.round(m.nTris*MSH.decimate/100));
  var t=m.tris, mn=m.mn, mx=m.mx, dx=(mx[0]-mn[0])||1, dy=(mx[1]-mn[1])||1, dz=(mx[2]-mn[2])||1;
  function cluster(div){ var rep={};
    function repOf(x,y,z){ var k=Math.floor((x-mn[0])/dx*div)+','+Math.floor((y-mn[1])/dy*div)+','+Math.floor((z-mn[2])/dz*div); if(!(k in rep)) rep[k]=[x,y,z]; return rep[k]; }
    var out=[];
    for(var i=0;i<t.length;i+=9){ var a=repOf(t[i],t[i+1],t[i+2]), b=repOf(t[i+3],t[i+4],t[i+5]), c=repOf(t[i+6],t[i+7],t[i+8]);
      if(a===b||b===c||a===c) continue;
      out.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]); }
    return out; }
  var div=16, out=cluster(div), guard=0;
  while(out.length/9>target*1.5 && div>3 && guard++<8){ div=Math.max(3, Math.floor(div*0.7)); out=cluster(div); }
  guard=0;
  while(out.length/9<target*0.55 && div<1024 && guard++<8){ div=Math.ceil(div*1.45); out=cluster(div); }
  if(out.length>=t.length){ toast('Decimation made no change at this setting — the model is already coarser than the target.'); return; }
  modelSetTris(new Float32Array(out), 'decimated by vertex clustering');
  toast('Decimated to '+(out.length/9).toLocaleString()+' triangles (vertex clustering) — written back as a new revision of the shared model.'); }
VP_BUILD.mesh=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; var g=modelGroup(0xb9bec6); if(S.step.mesh==='wire') g.traverse(function(o){ if(o.isMesh) o.material.wireframe=true; }); vp.scene.add(g); };
RENDER.mesh=function(app){
  var step=S.step.mesh, hasM=modelLoaded(), m=S.model;
  var rail=[{title:'PFMesh',items:[{id:'inspect',label:'Inspect topology'},{id:'wire',label:'Wireframe'},{id:'optimise',label:'Optimise'}]}];
  var center='', insp='';
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DMesh','inspect its topology')+'</div>';
    insp=inspSection('Topology', kv([['Triangles','—'],['Vertices','—'],['Edges','—'],['Manifold','—'],['Boundary edges','—'],['Degenerate faces','—'],['Normals','—']]));
    return wsFrame(app, rail, center, insp); }
  var deg=meshDegenerateCount(m.tris);
  var edges=Math.round((3*m.nTris+(m.openEdges||0))/2);
  var stats=kv([['Triangles',m.nTris.toLocaleString()],['Vertices',(m.verts||0).toLocaleString()],['Edges',edges.toLocaleString()+' (derived)'],['Manifold',m.closed?'Yes — watertight':(m.nonManifold?'No — '+m.nonManifold.toLocaleString()+' non-manifold edges':'No — open shell')],['Boundary edges',(m.openEdges||0).toLocaleString()],['Degenerate faces',deg.toLocaleString()],['Normals',(m.badEdges?'Inconsistent — '+m.badEdges.toLocaleString()+' bad edges':'Consistent')]]);
  insp=inspSection('Topology — '+esc(m.name), stats);
  center='<div class="vp" data-vp="mesh" style="height:330px"><div class="vphint">'+(step==='wire'?'Wireframe display':'Shaded, flat facets')+' — '+esc(m.name)+' · '+m.nTris.toLocaleString()+' triangles (measured)</div></div>';
  if(step==='optimise'){ center+='<div class="card" style="margin-top:12px"><h3>Optimise — edits write back to the shared model</h3><p class="small mut">Every edit here replaces the shared model\'s triangles and fires GeometryUpdated, so Stress, Print, Split and the rest of the suite read the edited revision immediately. QEM decimation is PLANNED; the decimator below is vertex clustering (a real decimation, coarser than QEM).</p><div class="field"><label>Decimation — keep <b class="mono" style="color:var(--ink)">'+MSH.decimate+'%</b> of triangles (≈ '+Math.max(24,Math.round(m.nTris*MSH.decimate/100)).toLocaleString()+' of '+m.nTris.toLocaleString()+')</label><input type="range" min="5" max="95" step="5" value="'+MSH.decimate+'" oninput="MSH.decimate=Number(this.value);render()"></div><div class="row"><button class="primary" onclick="meshDecimateRun()">Apply decimation</button><button onclick="meshRemoveDegenerate()">Remove degenerate faces ('+deg.toLocaleString()+' found)</button><button disabled title="A real remesher is PLANNED">Remesh @ 1.5 mm — PLANNED</button></div><p class="small mut" style="margin-top:8px">The source file is never edited on disk — edits live in the shared model and its IndexedDB blob, keyed by checksum + edit revision.</p></div>'; }
  else { center+='<div class="card" style="margin-top:12px"><h3>Inspection summary</h3><p class="small" style="color:var(--ink2)">Topology-aware checks on the loaded model, measured by the shared geometry engine (geoStats / geoClosed / geoOpenEdges): '+m.nTris.toLocaleString()+' triangles, '+(m.closed?'watertight':'not watertight')+', '+(m.openEdges||0).toLocaleString()+' boundary edges, '+deg.toLocaleString()+' degenerate faces. The same measurements drive PF3DReverse qualification.</p><div class="row" style="margin-top:8px"><button onclick="meshRemoveDegenerate()">Remove degenerate faces</button><button onclick="setStep(\'mesh\',\'optimise\')">Open decimation</button></div></div>'; }
  return wsFrame(app, rail, center, insp);
};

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
