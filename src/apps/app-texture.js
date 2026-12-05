/* ================= PF3DTexture ================= */
var TEX={rough:.55, metal:.15, scale:6, ch:'Carbon twill'};
VP_BUILD.texture=function(vp){ var cv=document.createElement('canvas'); cv.width=cv.height=256; var x=cv.getContext('2d');
  x.fillStyle='#26262a'; x.fillRect(0,0,256,256); var s=256/TEX.scale;
  for(var i=0;i<TEX.scale;i++) for(var j=0;j<TEX.scale;j++){ x.fillStyle=((i+j)%2===0)?'#333338':'#1b1b1f'; x.fillRect(i*s,j*s,s,s); x.fillStyle='rgba(255,255,255,.05)'; x.fillRect(i*s,j*s,s,3); }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  if(!S.model||!S.model.tris||!S.model.tris.length) return;
  var m=S.model, cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, sc=120/Math.max(m.dims[0],m.dims[1],m.dims[2]);
  var pos=new Float32Array(m.tris.length), uv=new Float32Array((m.tris.length/3)*2);
  for(var i2=0;i2<m.tris.length;i2+=3){ pos[i2]=(m.tris[i2]-cx)*sc; pos[i2+1]=(m.tris[i2+1]-cy)*sc; pos[i2+2]=(m.tris[i2+2]-m.mn[2])*sc; }
  for(var j2=0;j2<pos.length;j2+=3){ uv[(j2/3)*2]=(pos[j2]/120+0.5)*TEX.scale; uv[(j2/3)*2+1]=(pos[j2+1]/120+0.5)*TEX.scale; }
  var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos,3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv,2)); geo.computeVertexNormals();
  var mesh=new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map:tex, roughness:TEX.rough, metalness:TEX.metal, bumpMap:tex, bumpScale:1.6}));
  vp.scene.add(mesh); };
function texApply(){ if(!modelLoaded()){ toast('No model loaded — upload a model to texture it.'); return; }
  proj().texture={preset:TEX.ch, rough:TEX.rough, metal:TEX.metal, scale:TEX.scale};
  logEvent('TextureAssigned','Texture applied to project: '+TEX.ch+' (rough '+TEX.rough+', metal '+TEX.metal+', weave ×'+TEX.scale+') on '+S.model.name);
  toast('Texture applied to the active project — stored on the project record; the material assignment is unchanged.'); render(); }
RENDER.texture=function(app){
  var rail=[{title:'PF3DTexture',items:[{id:'maps',label:'PBR maps'},{id:'uv',label:'UV mapping'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(S.step.texture==='maps'){ var chRows=[['Base colour',hasM?'Procedural weave — generated':'—'],['Roughness',hasM?'Derived from weave + slider':'—'],['Normal / bump',hasM?'Bump from weave height':'—'],['Metalness',hasM?'Uniform — slider':'—'],['AO','Baked from geometry (full build) — PLANNED']];
    center=(hasM? '<div class="vp" data-vp="texture" style="height:350px"><div class="vphint">Live PBR preview on '+esc(S.model.name)+' — procedural '+TEX.ch+' weave (canvas-generated maps)</div></div>' : '<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DTexture','texture it')+'</div>')
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Channels</h3><table><tbody>'+chRows.map(function(r){return '<tr><td>'+r[0]+'</td><td class="small">'+r[1]+'</td></tr>';}).join('')+'</tbody></table></div><div class="card"><h3>Surface</h3><div class="field"><label>Preset</label><select onchange="TEX.ch=this.value;render()"'+(hasM?'':' disabled')+'><option>Carbon twill</option><option>Forged carbon</option><option>Bead-blasted</option><option>Leather grain</option></select></div><div class="field"><label>Roughness — <b class="mono" style="color:var(--ink)">'+TEX.rough+'</b></label><input type="range" min="0.05" max="1" step="0.05" value="'+TEX.rough+'" oninput="TEX.rough=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Metalness — <b class="mono" style="color:var(--ink)">'+TEX.metal+'</b></label><input type="range" min="0" max="1" step="0.05" value="'+TEX.metal+'" oninput="TEX.metal=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Weave scale — <b class="mono" style="color:var(--ink)">'+TEX.scale+'</b></label><input type="range" min="3" max="14" step="1" value="'+TEX.scale+'" oninput="TEX.scale=Number(this.value);render()"'+(hasM?'':' disabled')+'></div></div></div>';
    insp=inspSection('Assignment','<p class="small">Applying a texture writes a texture record to the active project (preset, roughness, metalness, weave scale). It does not change the project\'s material — PF3DMaterials owns that assignment.</p><button class="primary" style="width:100%" onclick="texApply()"'+(hasM?'':' disabled')+'>Apply texture to project</button>'+(proj().texture? '<p class="small mut" style="margin-top:8px">Currently applied: '+esc(proj().texture.preset)+' · rough '+proj().texture.rough+' · metal '+proj().texture.metal+' · weave ×'+proj().texture.scale+'</p>':'<p class="small mut" style="margin-top:8px">No texture applied to this project yet.</p>')); }
  else { if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DTexture','see its UVs')+'<p class="small mut" style="margin-top:6px">Upload a model to see its UVs.</p></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">UV mapping — '+esc(S.model.name)+'</h2><div class="card"><p class="small" style="color:var(--ink2)">This build previews textures with a planar projection from +Z, generated at preview time from the loaded model\'s triangles. The loaded file\'s own UV channel is not read in this build, and UV editing is PLANNED — so there are no per-face-group UV figures to show yet.</p><dl class="kv"><dt>Projection</dt><dd>Planar from +Z (generated for preview)</dd><dt>File UV channel</dt><dd>Not read in this build</dd><dt>Face groups</dt><dd>—</dd><dt>Texel density</dt><dd>—</dd><dt>Seams</dt><dd>—</dd></dl></div>'; }
    insp=inspSection('Rule','<p class="small mut">UV edits are non-destructive: the source mesh UVs are preserved and the new set is stored as a named alternative.</p>'); }
  return wsFrame(app, rail, center, insp);
};

