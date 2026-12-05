/* Per-vertex colour heat maps — three.js carries a colour channel the native
   renderer lacks (repo audit), so deviation and von Mises maps are real colour here. */
function heatColor(t){ t=Math.max(0,Math.min(1,t)); var stops=[[0.13,0.24,0.85],[0.1,0.65,0.9],[0.15,0.8,0.4],[0.98,0.85,0.2],[0.95,0.45,0.1],[0.9,0.1,0.1]]; var x=t*(stops.length-1), i=Math.min(stops.length-2,Math.floor(x)), f=x-i; var a=stops[i],b=stops[i+1]; return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f]; }
function colorizeGroup(g, fn){ g.traverse(function(o){ if(!o.isMesh) return; var geo=o.geometry.index? o.geometry.toNonIndexed(): o.geometry; var pos=geo.attributes.position; var col=new Float32Array(pos.count*3);
  for(var i=0;i<pos.count;i++){ var c=fn(pos.getX(i),pos.getY(i),pos.getZ(i)); col[i*3]=c[0]; col[i*3+1]=c[1]; col[i*3+2]=c[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(col,3)); o.geometry=geo; o.material=new THREE.MeshStandardMaterial({vertexColors:true, roughness:.55, metalness:.15}); }); }
function mountViewports(){ document.querySelectorAll('[data-vp]').forEach(function(el){ var kind=el.getAttribute('data-vp'); var vp=makeViewport(el); if(!vp) return; VP_BUILD[kind] && VP_BUILD[kind](vp, el); }); }
/* Keep every live 3D viewport matched to its element's current size — called
   when the browser window resizes and while the workspace splitters drag, so
   the work window's canvas fills the space it is given instead of staying at
   the size it was first mounted with. */
function refitViewports(){ liveViewports.forEach(function(vp){ if(!vp.el||!vp.el.clientWidth||!vp.el.clientHeight) return; var w=vp.el.clientWidth, h=vp.el.clientHeight; vp.camera.aspect=w/h; vp.camera.updateProjectionMatrix(); vp.renderer.setSize(w,h,false); }); }
window.addEventListener('resize',function(){ refitViewports(); });
var VP_BUILD={};
