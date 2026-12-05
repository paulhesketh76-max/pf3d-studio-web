var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var _openApp = openApp;
openApp = function(id){
  if(id==='control' && !S.owner){ _openApp(id); return; }
  if(id==='studio'){ _openApp(id); return; }
  if(id!==S.route && SPLASH[id] && !reducedMotion){
    var sp=document.getElementById('splash'); document.getElementById('splashImg').src=SPLASH[id]; sp.hidden=false;
    setTimeout(function(){ sp.hidden=true; _openApp(id); }, 700);
  } else _openApp(id);
};
/* brand lockup follows the open app */
var SHORT={studio:'STUDIO',design:'DESIGN',generate:'GENERATE',materials:'MATERIALS',mold:'MOLD',print:'PRINT',manufacture:'MANUFACTURE',project:'PROJECT',convert:'CONVERT',cnc:'CNC',optimise:'OPTIMISE',repair:'REPAIR',reverse:'REVERSE',split:'SPLIT',texture:'TEXTURE',mesh:'MESH',inspect:'INSPECT',vault:'VAULT',platform:'PLATFORM',stress:'STRESS',control:'CONTROL'};
/* ================= Quick launch dock — pinned below the top bar, visible at all times ================= */
var DEFAULT_QUICK_IDS=['studio','design','generate','materials','mold','print','manufacture','project','convert','cnc','optimise','repair','reverse','split','texture','mesh','inspect','vault','platform','stress'];
var QUICK_IDS=DEFAULT_QUICK_IDS.slice();
/* ---------- tile order lives in the user's profile ----------
   Rearranging tiles (in the dock or the Applications panel) saves the new
   order into the signed-in profile — S.profile.tileOrder for
   paulhesketh76@gmail.com — not just as an anonymous device preference.
   The profile is persisted under pf3d-profile-v1 keyed by that email, is
   restored from the profile on every load (so the dock and the Applications
   panel come back exactly as the user left them), and is shown in
   My account → Profile. New apps are appended, removed ones dropped.
   The old pf3d-dock-order key is migrated into the profile on first load
   and kept in sync afterwards so older detached windows still agree.
   The local record is the fallback: while signed in with Google, the
   same profile lives in Firestore at profiles/{uid} and follows the
   account between desktop and phone (see the Firebase module at the end
   of this file). Signed out or offline, changes land here and sync up on
   the next sign-in; if the two disagree, the cloud copy wins. */
var PROFILE_KEY='pf3d-profile-v1';
var profileTileUpdated=null;
function sanitiseTileOrder(saved){ if(!saved||!saved.length) return null; var order=saved.filter(function(id){ return DEFAULT_QUICK_IDS.indexOf(id)>=0; }); DEFAULT_QUICK_IDS.forEach(function(id){ if(order.indexOf(id)<0) order.push(id); }); return order.length===DEFAULT_QUICK_IDS.length ? order : null; }
(function(){ try{
  var fromProfile=null;
  var rawP=localStorage.getItem(PROFILE_KEY);
  if(rawP){ var prof=JSON.parse(rawP); if(prof && prof.tileOrder){ fromProfile=sanitiseTileOrder(prof.tileOrder); if(fromProfile && prof.tileOrderUpdated) profileTileUpdated=prof.tileOrderUpdated; } }
  if(fromProfile){ QUICK_IDS=fromProfile; }
  else { var raw=localStorage.getItem('pf3d-dock-order'); if(raw){ var legacy=sanitiseTileOrder(JSON.parse(raw)); if(legacy){ QUICK_IDS=legacy; profileTileUpdated=new Date().toISOString(); try{ localStorage.setItem(PROFILE_KEY, JSON.stringify({email:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated})); }catch(e){} } } }
  if(typeof S!=='undefined'){ S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated}; try{ var _pr=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}'); if(_pr){ if(Array.isArray(_pr.printers)) S.profile.printers=_pr.printers; if(_pr.printerOverrides) S.profile.printerOverrides=_pr.printerOverrides; if(Array.isArray(_pr.customPrinters)) S.profile.customPrinters=_pr.customPrinters; if(_pr.activeMachine&&typeof PRT!=='undefined') PRT.machine=_pr.activeMachine; if(Array.isArray(_pr.layouts)) S.layouts=sanitiseLayouts(_pr.layouts); if(_pr.onboarded===true) S.onboarded=true; if(Array.isArray(_pr.notifSeen)) S.notifSeen=_pr.notifSeen.slice(0,120); } }catch(e){} }
}catch(e){} })();
function saveDockOrder(){ try{ profileTileUpdated=new Date().toISOString(); var rec={email:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated}; try{ var _old=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}'); if(_old){ ['printers','printerOverrides','customPrinters','activeMachine','layouts','onboarded','notifSeen'].forEach(function(k){ if(_old[k]!=null) rec[k]=_old[k]; }); } }catch(e){} localStorage.setItem(PROFILE_KEY, JSON.stringify(rec)); localStorage.setItem('pf3d-dock-order', JSON.stringify(QUICK_IDS)); if(typeof S!=='undefined'){ if(!S.profile) S.profile={name:'Paul Hesketh', email:rec.email}; S.profile.tileOrder=QUICK_IDS.slice(); S.profile.tileOrderUpdated=profileTileUpdated; } }catch(e){} }
function profileTileUpdatedLabel(){ if(!profileTileUpdated) return 'Default order — not customised yet'; try{ return new Date(profileTileUpdated).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return profileTileUpdated; } }
function isCustomTileOrder(){ return QUICK_IDS.join(',')!==DEFAULT_QUICK_IDS.join(','); }
function resetTileOrder(){ QUICK_IDS=DEFAULT_QUICK_IDS.slice(); saveDockOrder(); renderDock(); logEvent('Workspace.TileOrderReset','Tile order reset to default — saved to your profile'); toast('Tile order reset to default — saved to your profile.'); if(S.route==='studio' && S.step.studio==='account') render(); }
function exportTileLayout(){ var rec={profile:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderNames:QUICK_IDS.map(function(id){ return appById(id).name; }), tileOrderUpdated:profileTileUpdated, exportedAt:new Date().toISOString()}; download('pf3d-profile-tile-order.json', JSON.stringify(rec,null,2),'application/json'); logEvent('Workspace.TileOrderExported','Profile tile order exported ('+QUICK_IDS.length+' tiles)'); }
var DOCK_CHEV_L='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>';
var DOCK_CHEV_R='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>';
function renderDock(){ var d=document.getElementById('quickDock'); if(!d) return;
  var tiles=QUICK_IDS.map(function(id){ var a=appById(id); var ent=(typeof appEntitled==='function')?appEntitled(id):true; return '<button class="qtile'+(S.route===id?' on':'')+'" data-app="'+id+'" '+(ent?'':'style="opacity:.45" ')+'onclick="dockTileClick(this)" title="'+a.name+(ent?'':' — not on your licence (opens an explanation)')+' — click to open · drag within the dock to reorder · drag out of the dock to work on it on another screen (top bar only there)" aria-label="Open '+a.name+'">'+tileOrIcon(a,'timg')+'</button>'; }).join('');
  d.innerHTML='<button type="button" class="dock-arrow" id="dockPrev" onclick="scrollDock(-1)" aria-label="Scroll quick launch left" hidden>'+DOCK_CHEV_L+'</button><div id="dockScroll"><div id="dockTrack">'+tiles+'</div></div><button type="button" class="dock-arrow" id="dockNext" onclick="scrollDock(1)" aria-label="Scroll quick launch right" hidden>'+DOCK_CHEV_R+'</button>';
  var s=document.getElementById('dockScroll'); if(s) s.addEventListener('scroll', updateDockArrows, {passive:true});
  document.documentElement.style.setProperty('--dockh', d.offsetHeight+'px'); updateDockArrows(); }
/* The dock row never wraps. The arrows show only when there is more to scroll to in
   that direction, and hide again when the whole row fits. */
function updateDockArrows(){ var s=document.getElementById('dockScroll'), p=document.getElementById('dockPrev'), n=document.getElementById('dockNext'); if(!s||!p||!n) return; var max=s.scrollWidth-s.clientWidth; p.hidden = s.scrollLeft<=2; n.hidden = max<=2 || s.scrollLeft>=max-2; }
function scrollDock(dir){ var s=document.getElementById('dockScroll'); if(!s) return; var amt=Math.max(236, Math.round(s.clientWidth*0.8)); try{ s.scrollBy({left:dir*amt, behavior: reducedMotion?'auto':'smooth'}); }catch(e){ s.scrollLeft += dir*amt; } setTimeout(updateDockArrows, 60); setTimeout(updateDockArrows, 380); }
/* ---------- tile dragging: short drag inside the dock reorders; drag out of the dock pops the app out ----------
   The two gestures are kept distinct by where the pointer is released: inside the dock bounds = reorder
   (order saved to the user's profile by saveDockOrder), outside = pop-out. A plain click (under the movement threshold) still opens the app. */
var dockDrag=null, dockClickSuppress=false;
function dockTileClick(el){ if(dockClickSuppress){ dockClickSuppress=false; return; } openApp(el.dataset.app); }
document.addEventListener('pointerdown',function(e){ var dock=document.getElementById('quickDock'); if(!dock||!dock.contains(e.target)) return; var t=e.target.closest?e.target.closest('.qtile'):null; if(!t||!t.dataset.app) return; if(e.button!==undefined && e.button!==0) return; dockDrag={id:t.dataset.app, el:t, pid:e.pointerId, x0:e.clientX, y0:e.clientY, active:false, out:false, ghost:null, win:preOpenWindow()}; });
document.addEventListener('pointermove',function(e){ if(!dockDrag||e.pointerId!==dockDrag.pid) return; var dx=e.clientX-dockDrag.x0, dy=e.clientY-dockDrag.y0;
  if(!dockDrag.active){ if(Math.sqrt(dx*dx+dy*dy)<9) return; startDockDrag(e); }
  if(e.cancelable) e.preventDefault(); moveDockDrag(e); });
document.addEventListener('pointerup',function(e){ if(!dockDrag||e.pointerId!==dockDrag.pid) return; if(dockDrag.active){ dockClickSuppress=true; finishDockDrag(true); } else closePrePop(dockDrag); dockDrag=null; });
document.addEventListener('pointercancel',function(e){ if(!dockDrag||e.pointerId!==dockDrag.pid) return; if(dockDrag.active) finishDockDrag(false); else closePrePop(dockDrag); dockDrag=null; });
function startDockDrag(e){ var d=dockDrag; d.active=true; document.body.classList.add('dock-dragging'); d.el.classList.add('drag-src');
  var g=document.createElement('div'); g.className='drag-ghost'; var c=d.el.cloneNode(true); c.style.width=d.el.offsetWidth+'px'; g.appendChild(c); g.style.left=e.clientX+'px'; g.style.top=e.clientY+'px'; document.body.appendChild(g); d.ghost=g; }
function moveDockDrag(e){ var d=dockDrag; if(d.ghost){ d.ghost.style.left=e.clientX+'px'; d.ghost.style.top=e.clientY+'px'; }
  var dock=document.getElementById('quickDock'); var r=dock.getBoundingClientRect();
  var inside = e.clientX>=r.left-4 && e.clientX<=r.right+4 && e.clientY>=r.top-4 && e.clientY<=r.bottom+6;
  var hint=document.getElementById('dropHint'), view=document.getElementById('view');
  if(inside){ d.out=false; if(hint) hint.classList.remove('show'); if(view) view.classList.remove('drop-armed'); reorderDockDrag(e); }
  else { d.out=true; if(hint){ hint.textContent='Release to open '+appById(d.id).name+' on another screen — its own window with only the top bar showing. Drag back into the dock to reorder instead'; hint.classList.add('show'); } if(view) view.classList.add('drop-armed'); } }
function reorderDockDrag(e){ var dock=document.getElementById('quickDock'), d=dockDrag;
  var tiles=[].slice.call(dock.querySelectorAll('.qtile')).filter(function(t){ return t!==d.el; });
  var ref=null;
  for(var i=0;i<tiles.length;i++){ var r=tiles[i].getBoundingClientRect(); if(e.clientY<r.top){ ref=tiles[i]; break; } if(e.clientY<=r.bottom && e.clientX<r.left+r.width/2){ ref=tiles[i]; break; } }
  var track=d.el.parentNode; if(ref) track.insertBefore(d.el, ref); else track.appendChild(d.el); }
function finishDockDrag(commit){ var d=dockDrag; if(!d) return;
  /* The window was already opened synchronously in the pointerdown handler
     (preOpenWindow) — pointerdown is a genuine user-activation event, so the
     browser honours window.open there. Here on drop we only decide its fate:
     dropped outside the dock → fill it with the app; reorder, plain click or
     cancelled drag → close it unused. No window.open happens on drop at all. */
  if(d.ghost) d.ghost.remove(); if(d.el) d.el.classList.remove('drag-src'); document.body.classList.remove('dock-dragging');
  var hint=document.getElementById('dropHint'); if(hint) hint.classList.remove('show');
  var view=document.getElementById('view'); if(view) view.classList.remove('drop-armed');
  if(!commit){ closePrePop(d); renderDock(); return; }
  if(d.out){ if(d.win && !d.win.closed){ fillPopWindow(d.win, d.id); d.win=null; } else showPopFallback(d.id); renderDock(); return; }
  closePrePop(d);
  var order=[].slice.call(document.querySelectorAll('#quickDock .qtile')).map(function(t){ return t.dataset.app; });
  if(order.length && order.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=order; saveDockOrder(); logEvent('Workspace.QuickLaunchReordered','Quick Launch tile order changed — saved to your profile'); toast('Tile order saved to your profile — it will be restored next time you open PF3D Studio.'); }
  renderDock(); }
/* Open an app in its own standalone browser WINDOW — the web stand-in for dragging
   it onto another screen. Not a tab: window.open is always called WITH window
   features (width/height/left/top), which is what makes the browser open a
   separate window instead of a tab. The window is a full copy of this page that
   boots straight into the chosen app, marked as a detached screen: the quick
   launch dock is not rendered there, so the top bar is the only menu visible
   and the whole window below it is the app's work area. It opens at the full
   available screen size (maximised in effect) and can be dragged onto a second
   monitor like any browser window. All open windows stay in sync — see the
   cross-window sync section below. */
function popOutApp(id){ var w=openPopWindow(); if(w) fillPopWindow(w, id); else showPopFallback(id); }
function popOutLink(){ showPopFallback(S.route); }
/* POP-UP BLOCKER RULE — read before touching this code:
   window.open() is ONLY honoured when it runs synchronously inside a recognised
   user-activation handler: pointerdown, click or pointerup. It is BLOCKED when
   it runs from pointermove, a timer, or any async callback. History: the first
   build opened on pointermove (blocked every time); the second opened on drop
   in pointerup (still unreliable, and dead inside the Muse preview panel,
   whose sandbox forbids pop-ups outright — the panel is NOT the reference
   environment; the live site running top-level in a real browser is).
   So the drag now PRE-OPENS the window in the pointerdown handler — the press
   itself is the activation — via preOpenWindow(). The window waits blank while
   the drag runs; on drop outside the dock it is filled with the app
   (fillPopWindow), and on a reorder, a plain click or a cancelled drag it is
   closed unused (closePrePop). Menu/button pop-outs call window.open directly
   inside their click handler. If a browser still refuses (strict pop-up
   setting), showPopFallback() offers a button that calls window.open WITH
   features from a genuine click — a proper window, never a tab link. */
function popFeatures(parked){ try{ var l=window.screen.availLeft||0, t=window.screen.availTop||0, aw=window.screen.availWidth||1280, ah=window.screen.availHeight||860; if(parked) return 'width=520,height=360,left='+(l+Math.max(0,aw-540))+',top='+(t+Math.max(0,ah-380))+',menubar=no,toolbar=no,location=no,status=no'; return 'width='+aw+',height='+ah+',left='+l+',top='+t+',menubar=no,toolbar=no,location=no,status=no'; }catch(e){ return 'width=1180,height=820,menubar=no,toolbar=no,location=no,status=no'; } }
function maximisePop(w){ try{ w.moveTo(window.screen.availLeft||0, window.screen.availTop||0); w.resizeTo(window.screen.availWidth||1280, window.screen.availHeight||860); }catch(e){} }
function openPopWindow(){ var w=null; try{ w=window.open('about:blank','_blank',popFeatures(false)); if(w){ try{ w.focus(); }catch(e){} } }catch(e){} return w; }
/* Pre-open the pop-out window at pointerdown (see the rule above). It is parked
   small in the corner of the screen while the drag runs, so it never covers the
   tile being dragged; on drop it is filled and maximised (fillPopWindow). Focus
   is handed back to this window so the drag itself is not interrupted. Returns
   null when the browser refuses. */
function preOpenWindow(){ var w=null; try{ w=window.open('about:blank','_blank',popFeatures(true)); if(w){ try{ w.document.title='PF3D Studio — release the tile to open the app here'; }catch(e){} try{ window.focus(); }catch(e){} } }catch(e){} return w; }
function closePrePop(d){ if(d&&d.win){ try{ d.win.close(); }catch(e){} d.win=null; } }
function detachedHTML(id){ var a=appById(id);
  var html='<!doctype html>\n'+document.documentElement.outerHTML;
  html=html.replace(/<body[^>]*>/, '<body class="detached">');
  /* The boot script MUST be inserted immediately before the document's OWN
     closing </body> — the LAST '</body>' in the serialised page, never the
     first match. The page's own script source contains the literal text
     '</body>' inside JavaScript strings (splGuideHTML(), for one, builds a
     complete HTML document as a string), so a first-match replace injects
     the boot script into the middle of that script block. The boot script's
     own closing script tag then terminates the block early when the new window
     parses it: everything after that point in the source is rendered as
     page text (raw code, unevaluated '+fmt(...)+' fragments, a blank
     viewport), the boot never runs, and the dragged app never opens — the
     window just shows whatever the spilled source and the copied page held
     (Split, the last app open). The serialised document always ends with
     '</body></html>', so the last '</body>' is unambiguously the real one,
     whichever app is popped out and whatever its code contains. */
  var boot='<scr'+'ipt>(function(){function go(){try{document.title="'+a.name+' — PF3D Studio";openApp("'+id+'");}catch(e){}}if(document.readyState==="loading")window.addEventListener("DOMContentLoaded",go);else go();})();</scr'+'ipt>';
  var cut=html.lastIndexOf('</body>');
  html = cut>=0 ? html.slice(0,cut)+boot+html.slice(cut) : html+boot;
  return html; }
function showPopFallback(id){ var a=appById(id);
  modal('<h2>Open '+esc(a.name)+' on your second screen</h2><p>The window that should open when you drop the tile was blocked. Use the button below instead — it opens a proper standalone window (not a tab) from your click, sized to fill the screen. Then drag that window onto your second monitor.</p><div class="row" style="margin:14px 0 6px"><button class="primary" onclick="closeModal();popOutApp(\''+id+'\')">Open '+esc(a.name)+' in a new window →</button><button onclick="closeModal();openApp(\''+id+'\')">Open here instead</button></div><p class="small mut" style="margin-top:10px">Every open window stays in sync — project, data and tile order update in all of them at once. Tip: allowing pop-ups for this site in your browser settings lets drag-out open the window directly. If you are viewing this inside the Muse preview panel, pop-ups are blocked by the panel itself and no window can open there — run PF3D Studio from the live site instead: <a href="https://paulhesketh76-max.github.io/pf3d-studio-web/" target="_blank" rel="noopener">paulhesketh76-max.github.io/pf3d-studio-web</a></p><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button></div>');
  logEvent('Window.PopBlocked', a.name+' — window open blocked; click-to-open window button shown'); }
function fillPopWindow(w, id){ var a=appById(id);
  if(!w || w.closed){ showPopFallback(id); return; }
  var done=false;
  try{ var html=detachedHTML(id);
    w.document.open(); w.document.write(html); w.document.close(); done=true; }catch(e){}
  if(!done){ try{ w.document.open(); w.document.write('<!doctype html><title>'+a.name+' — PF3D Studio</title><body style="background:#0b0c0e;color:#eceef0;font-family:sans-serif;padding:24px"><h2 style="color:#ff7a1a">'+a.name+'</h2><p>Detached screen for <b>'+esc(proj().name)+'</b> · Rev '+proj().rev+' · '+proj().units+' · '+proj().frame+'.</p><p style="color:#8b929c">This window could not load the full app, so it is showing the project summary instead. Web build: a pop-out window stands in for dragging the app onto another screen.</p></body>'); w.document.close(); }catch(e){} }
  /* The popped window must show the app that was dragged — never whatever
     app the copied page or the shared state happened to have open (the sync
     snapshot deliberately carries no route; each window keeps its own app).
     The boot script inside the copied page opens the dragged app, and this
     load hook is the opener-side guarantee of the same thing: once the new
     window has loaded, if it is not showing the dragged app, open it there. */
  if(done){ try{ w.addEventListener('load', function(){ try{ if(w.closed) return; if(w.document && w.document.body) w.document.body.classList.add('detached'); w.document.title=a.name+' — PF3D Studio'; if(typeof w.openApp==='function' && (!w.S || w.S.route!==id)) w.openApp(id); }catch(e){} }); }catch(e){} }
  maximisePop(w);
  try{ w.focus(); }catch(e){}
  logEvent('Window.PoppedOut', a.name+' — opened on another screen (top bar only)'); }
window.addEventListener('resize',function(){ var d=document.getElementById('quickDock'); if(d) document.documentElement.style.setProperty('--dockh', d.offsetHeight+'px'); updateDockArrows(); });
var _render = render;
render = function(){ _render(); var b=document.getElementById('brandApp'); if(b) b.textContent = SHORT[S.route]||'STUDIO'; renderDock(); if(typeof renderNotifBell==='function') renderNotifBell(); };
/* ================= Apps dropdown (Small / Medium / Large) ================= */
var appsSize='m', appsQuery='';
function toggleAppsPanel(force){
  var p=document.getElementById('appsPanel');
  if(force===false || !p.hidden){ p.hidden=true; return; }
  appsQuery='';
  p.className='sz-'+appsSize; p.hidden=false;
  p.innerHTML='<div class="spread" style="margin-bottom:9px"><b>Applications</b><span class="row"><span class="tiny mut">Size</span>'+['s','m','l'].map(function(z){ return '<button class="small'+(appsSize===z?' primary':'')+'" onclick="setAppsSize(\''+z+'\')">'+({s:'Small',m:'Medium',l:'Large'})[z]+'</button>'; }).join('')+'</span></div>'+
  '<input type="search" placeholder="Search applications…" style="width:100%;margin-bottom:9px" oninput="appsFilter(this.value)">'+
  '<div class="grid" id="appsGrid">'+appsTiles('')+'</div>'+
  '<p class="tiny mut" style="margin:9px 0 0">19 customer applications. PF3DControl is owner-only and never appears here — it sits behind the owner access check in the account menu. Drag the bottom-right corner to resize this window. Drag a tile to reorder it — your order is saved to your profile and restored next time — or drag it out of this window to open the app in its own full-size window on another screen. Every open window stays in sync: project, data and tile order update in all of them at once.</p>';
}
function setAppsSize(z){ appsSize=z; var p=document.getElementById('appsPanel'); p.className='sz-'+z; p.style.width=''; p.style.height=''; p.querySelectorAll('button.small').forEach(function(b){ b.classList.toggle('primary', b.textContent.toLowerCase()===({s:'small',m:'medium',l:'large'})[z]); }); }
function appsTiles(q){ q=(q||'').toLowerCase(); var list=customerApps().filter(function(a){ return !q || (a.name+' '+a.cat).toLowerCase().indexOf(q)>=0; }); list.sort(function(x,y){ var ix=QUICK_IDS.indexOf(x.id), iy=QUICK_IDS.indexOf(y.id); return (ix<0?99:ix)-(iy<0?99:iy); }); return list.map(function(a){ return '<button class="atile" data-app="'+a.id+'" title="'+a.name+' — click to open · drag to reorder · drag out to open on another screen (top bar only there)" aria-label="Open '+a.name+'" onclick="appsTileClick(this)">'+tileOrIcon(a,'timg')+'</button>'; }).join('') || '<span class="mut small">No match.</span>'; }
function appsFilter(q){ appsQuery=q||''; document.getElementById('appsGrid').innerHTML=appsTiles(appsQuery); }
function appsTileClick(el){ if(appsClickSuppress){ appsClickSuppress=false; return; } toggleAppsPanel(false); openApp(el.dataset.app); }
/* ---------- Applications dropdown tile dragging — the same two gestures as the quick launch dock ----------
   A short drag inside the panel reorders the tiles; the order is the dock's order (QUICK_IDS,
   saved to the user's profile by saveDockOrder), so the dock and this dropdown always stay in sync — and
   reordering here re-renders the dock. Dragging a tile out of the panel pops the app out into
   its own window with only the top bar, exactly like dragging out of the dock (popOutApp).
   A plain click (under the movement threshold) still opens the app in place. */
var appsDrag=null, appsClickSuppress=false;
document.addEventListener('pointerdown',function(e){ var p=document.getElementById('appsPanel'); if(!p||p.hidden||!p.contains(e.target)) return; var t=e.target.closest?e.target.closest('.atile'):null; if(!t||!t.dataset.app) return; if(e.button!==undefined && e.button!==0) return; appsDrag={id:t.dataset.app, el:t, pid:e.pointerId, x0:e.clientX, y0:e.clientY, active:false, out:false, ghost:null, win:preOpenWindow()}; });
document.addEventListener('pointermove',function(e){ if(!appsDrag||e.pointerId!==appsDrag.pid) return; var dx=e.clientX-appsDrag.x0, dy=e.clientY-appsDrag.y0;
  if(!appsDrag.active){ if(Math.sqrt(dx*dx+dy*dy)<9) return; startAppsDrag(e); }
  if(e.cancelable) e.preventDefault(); moveAppsDrag(e); });
document.addEventListener('pointerup',function(e){ if(!appsDrag||e.pointerId!==appsDrag.pid) return; if(appsDrag.active){ appsClickSuppress=true; finishAppsDrag(true); } else closePrePop(appsDrag); appsDrag=null; });
document.addEventListener('pointercancel',function(e){ if(!appsDrag||e.pointerId!==appsDrag.pid) return; if(appsDrag.active) finishAppsDrag(false); else closePrePop(appsDrag); appsDrag=null; });
function startAppsDrag(e){ var d=appsDrag; d.active=true; document.body.classList.add('dock-dragging'); d.el.classList.add('drag-src');
  var g=document.createElement('div'); g.className='drag-ghost'; var c=d.el.cloneNode(true); c.style.width=d.el.offsetWidth+'px'; g.appendChild(c); g.style.left=e.clientX+'px'; g.style.top=e.clientY+'px'; document.body.appendChild(g); d.ghost=g; }
function moveAppsDrag(e){ var d=appsDrag; if(d.ghost){ d.ghost.style.left=e.clientX+'px'; d.ghost.style.top=e.clientY+'px'; }
  var p=document.getElementById('appsPanel'); var r=p.getBoundingClientRect();
  var inside = e.clientX>=r.left-4 && e.clientX<=r.right+4 && e.clientY>=r.top-4 && e.clientY<=r.bottom+4;
  var hint=document.getElementById('dropHint'), view=document.getElementById('view');
  if(inside){ d.out=false; if(hint) hint.classList.remove('show'); if(view) view.classList.remove('drop-armed'); reorderAppsDrag(e); }
  else { d.out=true; if(hint){ hint.textContent='Release to open '+appById(d.id).name+' on another screen — its own window with only the top bar showing. Drag back into the panel to reorder instead'; hint.classList.add('show'); } if(view) view.classList.add('drop-armed'); } }
function reorderAppsDrag(e){ var d=appsDrag;
  var tiles=[].slice.call(document.querySelectorAll('#appsGrid .atile')).filter(function(t){ return t!==d.el; });
  var ref=null;
  for(var i=0;i<tiles.length;i++){ var r=tiles[i].getBoundingClientRect(); if(e.clientY<r.top){ ref=tiles[i]; break; } if(e.clientY<=r.bottom && e.clientX<r.left+r.width/2){ ref=tiles[i]; break; } }
  var grid=d.el.parentNode; if(ref) grid.insertBefore(d.el, ref); else grid.appendChild(d.el); }
function finishAppsDrag(commit){ var d=appsDrag; if(!d) return;
  /* Same rule as the dock: the window was pre-opened in the pointerdown handler;
     here we only fill it (dropped outside) or close it (reorder / cancelled). */
  if(d.ghost) d.ghost.remove(); if(d.el) d.el.classList.remove('drag-src'); document.body.classList.remove('dock-dragging');
  var hint=document.getElementById('dropHint'); if(hint) hint.classList.remove('show');
  var view=document.getElementById('view'); if(view) view.classList.remove('drop-armed');
  var grid=document.getElementById('appsGrid');
  if(!commit){ closePrePop(d); if(grid) grid.innerHTML=appsTiles(appsQuery); return; }
  if(d.out){ toggleAppsPanel(false); if(d.win && !d.win.closed){ fillPopWindow(d.win, d.id); d.win=null; } else showPopFallback(d.id); return; }
  closePrePop(d);
  if(grid){ var vis=[].slice.call(grid.querySelectorAll('.atile')).map(function(t){ return t.dataset.app; });
    var queue=vis.slice();
    var merged=QUICK_IDS.map(function(id){ return vis.indexOf(id)>=0 ? queue.shift() : id; });
    if(merged.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=merged; saveDockOrder(); renderDock(); logEvent('Workspace.AppsReordered','Applications tile order changed — saved to your profile, shared with the quick launch dock'); toast('Tile order saved to your profile — it will be restored next time you open PF3D Studio.'); }
    grid.innerHTML=appsTiles(appsQuery); } }
document.getElementById('appsBtn').addEventListener('click',function(e){ e.stopPropagation(); toggleAppsPanel(); });
document.addEventListener('click',function(e){ var p=document.getElementById('appsPanel'); if(!p.hidden && !p.contains(e.target)) p.hidden=true; });
/* ================= cross-window sync — every open window stays in sync =================
   Multi-screen working means several windows of this page open at once, each
   showing a different app. Whatever happens in one window — switching project,
   editing the design, tasks, milestones, vault entries, rearranging tiles —
   is mirrored into all the others live. Transport: BroadcastChannel (instant,
   same-origin) with a localStorage mirror ('storage' events) as the fallback
   for contexts without BroadcastChannel, and as the hand-off that lets a
   just-opened window pick up the current shared state. Each window keeps its
   OWN current app (that is the point of more screens); everything shared
   underneath syncs. The Sync toggle in the top bar gates it: sync off means
   this window neither sends nor applies. */
var WIN_ID='w'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);
var DETACHED=false;
var SYNC_STATE_KEY='pf3d-studio-state-v1';
var syncBC=null, syncLive=false, syncApplying=false, lastSyncHash='';
var openAppsReg={};
function syncSnapshot(){ return { projectIdx:S.projectIdx, projects:S.projects, model:(S.model? modelMetaOf(S.model):null), tasks:S.tasks, miles:S.miles, delivs:S.delivs, releases:S.releases, vault:S.vault, events:S.events, seq:S.seq, syncOn:S.sync, printers:(S.profile&&S.profile.printers)||[], printerOverrides:(S.profile&&S.profile.printerOverrides)||{}, customPrinters:(S.profile&&S.profile.customPrinters)||[], activeMachine:(typeof PRT!=='undefined'? PRT.machine : null), tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated }; }
function syncHash(snap){ try{ return JSON.stringify(snap); }catch(e){ return ''; } }
function postState(){ var snap=syncSnapshot(); lastSyncHash=syncHash(snap); try{ if(syncBC) syncBC.postMessage({kind:'state', from:WIN_ID, app:S.route, detached:DETACHED, snap:snap}); }catch(e){} try{ localStorage.setItem(SYNC_STATE_KEY, JSON.stringify({from:WIN_ID, ts:Date.now(), snap:snap})); }catch(e){} }
function postPresence(){ try{ if(syncBC) syncBC.postMessage({kind:'presence', from:WIN_ID, app:S.route, detached:DETACHED}); }catch(e){} }
function notePresence(m){ if(!m||!m.from||m.from===WIN_ID) return; openAppsReg[m.from]={app:m.app, detached:!!m.detached, t:Date.now()}; }
function pruneReg(){ var now=Date.now(); for(var k in openAppsReg){ if(now-openAppsReg[k].t>12000) delete openAppsReg[k]; } }
function queueSyncBroadcast(){ if(!syncLive || syncApplying || !S.sync) return; var h=syncHash(syncSnapshot()); if(!h || h===lastSyncHash) return; postState(); postPresence(); }
/* render() runs after virtually every state change in the app, so it is the one
   hook that keeps the broadcast complete without touching every mutator: after
   each render, if the shared snapshot actually changed, send it. */
var _renderForSync = render;
render = function(){ _renderForSync(); queueSyncBroadcast(); };
function applySyncSnapshot(snap){ if(!snap) return; var h=syncHash(snap); if(!h || h===lastSyncHash) return; syncApplying=true;
  try{
    if(typeof snap.projectIdx==='number' && snap.projectIdx!==S.projectIdx){ S.projectIdx=snap.projectIdx; syncProjSelect(); }
    if(snap.projects) S.projects=snap.projects;
    if('model' in snap){ var _sm=snap.model; var _cur=S.model? modelMetaOf(S.model):null;
      if(JSON.stringify(_sm)!==JSON.stringify(_cur)){ if(_sm){ if(!S.modelByProject) S.modelByProject={}; S.modelByProject[S.projects[S.projectIdx].id]=_sm; applyModelMeta(_sm); modelRestoreBlob(); } else { S.model=null; modelSyncDesignBody(); } } }
    if(snap.tasks) S.tasks=snap.tasks;
    if(snap.miles) S.miles=snap.miles;
    if(snap.delivs) S.delivs=snap.delivs;
    if(snap.releases) S.releases=snap.releases;
    if(snap.vault){ S.vault=snap.vault; suiteMigrate(); }
    if(Array.isArray(snap.printers)||Array.isArray(snap.customPrinters)){ if(!S.profile) S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com'}; if(Array.isArray(snap.printers)) S.profile.printers=snap.printers; if(snap.printerOverrides) S.profile.printerOverrides=snap.printerOverrides; if(Array.isArray(snap.customPrinters)) S.profile.customPrinters=snap.customPrinters; }
    if(snap.activeMachine && typeof PRT!=='undefined' && snap.activeMachine!==PRT.machine && typeof prtMachine==='function'){ PRT.machine=snap.activeMachine; PRT.layer=prtLayerFor(prtMachine()); }
    if(snap.events) S.events=snap.events;
    if(typeof snap.seq==='number' && snap.seq>S.seq) S.seq=snap.seq;
    if(typeof snap.syncOn==='boolean' && snap.syncOn!==S.sync){ S.sync=snap.syncOn; var tg=document.getElementById('syncToggle'); if(tg) tg.setAttribute('aria-checked', S.sync?'true':'false'); var lb=document.getElementById('syncLabel'); if(lb) lb.textContent=S.sync?'Sync on':'Sync off'; }
    if(snap.tileOrderUpdated && snap.tileOrderUpdated!==profileTileUpdated){ profileTileUpdated=snap.tileOrderUpdated; if(S.profile) S.profile.tileOrderUpdated=profileTileUpdated; }
    if(snap.tileOrder){ var ord=sanitiseTileOrder(snap.tileOrder); if(ord && ord.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=ord; try{ localStorage.setItem(PROFILE_KEY, JSON.stringify({email:'paulhesketh76@gmail.com', tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated})); localStorage.setItem('pf3d-dock-order', JSON.stringify(QUICK_IDS)); if(S.profile){ S.profile.tileOrder=QUICK_IDS.slice(); S.profile.tileOrderUpdated=profileTileUpdated; } }catch(e){} } }
    lastSyncHash=h;
    render();
    var panel=document.getElementById('appsPanel'), grid=document.getElementById('appsGrid');
    if(panel && !panel.hidden && grid) grid.innerHTML=appsTiles(appsQuery);
  }catch(e){}
  syncApplying=false; }
function onSyncMessage(m){ if(!m || m.from===WIN_ID) return;
  if(m.kind==='state'){ notePresence(m); if(S.sync) applySyncSnapshot(m.snap); }
  else if(m.kind==='hello'){ notePresence(m); postPresence(); if(S.sync) postState(); }
  else if(m.kind==='presence'){ notePresence(m); }
  else if(m.kind==='bye'){ delete openAppsReg[m.from]; } }
window.addEventListener('storage', function(e){ if(!e.key || !e.newValue || !S.sync) return;
  if(e.key===SYNC_STATE_KEY){ try{ var m=JSON.parse(e.newValue); if(m && m.from!==WIN_ID) applySyncSnapshot(m.snap); }catch(err){} }
  else if(e.key===PROFILE_KEY){ try{ var prof=JSON.parse(e.newValue); if(prof && prof.tileOrder){ var ord=sanitiseTileOrder(prof.tileOrder); if(ord && ord.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=ord; if(prof.tileOrderUpdated) profileTileUpdated=prof.tileOrderUpdated; lastSyncHash=''; renderDock(); var p2=document.getElementById('appsPanel'), g2=document.getElementById('appsGrid'); if(p2 && !p2.hidden && g2) g2.innerHTML=appsTiles(appsQuery); queueSyncBroadcast(); } } if(prof && Array.isArray(prof.layouts)){ var _ly=sanitiseLayouts(prof.layouts); if(JSON.stringify(_ly)!==JSON.stringify(S.layouts||[])){ S.layouts=_ly; if(typeof buildMenus==='function') buildMenus(); render(); } } if(prof && prof.onboarded===true) S.onboarded=true; if(prof && Array.isArray(prof.notifSeen)) S.notifSeen=prof.notifSeen.slice(0,120); }catch(err){} } });
function initSync(){ DETACHED=document.body.classList.contains('detached');
  try{ if('BroadcastChannel' in window){ syncBC=new BroadcastChannel('pf3d-studio-sync'); syncBC.onmessage=function(ev){ onSyncMessage(ev.data); }; } }catch(e){ syncBC=null; }
  /* Pick up the shared state a still-open window left in local storage (only if
     fresh — a live hand-off to a just-opened window, not a cross-session restore). */
  try{ var raw=localStorage.getItem(SYNC_STATE_KEY); if(raw){ var m=JSON.parse(raw); if(m && m.snap && m.from!==WIN_ID && (Date.now()-(m.ts||0))<60000) applySyncSnapshot(m.snap); } }catch(e){}
  lastSyncHash=syncHash(syncSnapshot());
  syncLive=true;
  try{ if(syncBC) syncBC.postMessage({kind:'hello', from:WIN_ID, app:S.route, detached:DETACHED}); }catch(e){}
  postPresence();
  setInterval(function(){ postPresence(); pruneReg(); }, 4000);
  window.addEventListener('beforeunload', function(){ try{ if(syncBC) syncBC.postMessage({kind:'bye', from:WIN_ID}); }catch(e){} }); }
function windowsBox(){ pruneReg(); var rows=['<tr><td><b>'+esc(appById(S.route).name)+'</b></td><td>'+(DETACHED?'Second screen (top bar only)':'Main window')+'</td><td><span class="ok">This window</span></td></tr>'];
  for(var k in openAppsReg){ var r=openAppsReg[k]; rows.push('<tr><td><b>'+esc(appById(r.app).name)+'</b></td><td>'+(r.detached?'Second screen (top bar only)':'Main window')+'</td><td><span class="ok">Open · synced</span></td></tr>'); }
  modal('<h2>Windows open now</h2><p class="small mut">Every open PF3D Studio window shares one workspace: same active project, same data, same tile order. Change anything in one window and the others update live. Each window keeps its own app on screen — that is what the extra screens are for.</p><table><thead><tr><th>App</th><th>Window</th><th>Status</th></tr></thead><tbody>'+rows.join('')+'</tbody></table><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="primary" onclick="closeModal()">Close</button></div>'); }
/* ================= wiring & init ================= */
document.getElementById('syncToggle').addEventListener('click',function(){ S.sync=!S.sync; this.setAttribute('aria-checked', S.sync?'true':'false'); document.getElementById('syncLabel').textContent=S.sync?'Sync on':'Sync off'; logEvent('Sync.'+(S.sync?'Enabled':'Disabled'), S.sync?'Live Sync Automatic — records will sync':'Sync off — records held on this device'); render(); });
document.getElementById('projSelect').addEventListener('change',function(){ switchProject(Number(this.value)); });
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); _openApp('studio'); S.step.studio='dashboard'; render(); setTimeout(function(){ var q=document.getElementById('qsInput'); if(q) q.focus(); },30); }
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s'){ e.preventDefault(); checkpoint(); }
  if(e.key==='Escape'){ closeModal(); document.getElementById('appsPanel').hidden=true; }
});
buildMenus(); buildAccount(); syncProjSelect();
S.step.studio='empty'; S.step.design='model'; S.step.reverse='import';
logEvent('Session.Started','PF3D Studio web build — local processing, nothing uploaded');
logEvent('Project.Loaded', proj().name+' ('+proj().code+') · Rev '+proj().rev);
render();
setTimeout(function(){ if(typeof studioMaybeOnboard==='function') studioMaybeOnboard(); }, 600);
initSync();
if(typeof modelRestore==='function') modelRestore();
