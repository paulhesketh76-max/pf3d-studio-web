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
