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

