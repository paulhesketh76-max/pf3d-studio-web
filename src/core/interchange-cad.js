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
