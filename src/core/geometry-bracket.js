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
