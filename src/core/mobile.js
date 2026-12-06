
"use strict";
/* ================= Mobile mode v3.0 — phones / narrow touch only =================
   Automatic, no manual toggle. Active ONLY when (pointer:coarse) AND
   viewport <=820px. UA check is a fallback for engines without matchMedia.
   Desktops/laptops (fine pointer or wide viewport) never get this mode
   and keep the full version exactly as before. Same localStorage keys
   (pf3d-profile-v1, pf3d-dock-order, pf3d-studio-state-v1, pf3d-control-v1)
   are used as the on-device store; signed in with Google, the profile
   (tile order included) also syncs to Firestore profiles/{uid}, which is
   what carries the order between phone and desktop. */
var PF3D_MQ = (window.matchMedia ? window.matchMedia('(pointer: coarse) and (max-width: 820px)') : null);
function pf3dIsMobile(){
  if(PF3D_MQ){ try{ return !!PF3D_MQ.matches; }catch(e){} }
  var ua=(navigator.userAgent||'');
  var touch=('ontouchstart' in window)||(navigator.maxTouchPoints>0);
  return touch && /Android|webOS|iPhone|iPad|iPod|Mobile/i.test(ua) && (window.innerWidth||9999)<=820;
}
function pf3dApplyMobileClass(){
  var on=pf3dIsMobile();
  document.body.classList.toggle('is-mobile', on);
  document.documentElement.classList.toggle('is-mobile', on);
  return on;
}
function mobileGoHome(focusSearch){
  if(typeof _openApp==='function') _openApp('studio'); else openApp('studio');
  if(focusSearch) setTimeout(function(){ var i=document.getElementById('mSearchInput'); if(i) i.focus(); },60);
}
/* No app search on mobile — the Quick Launch grid IS the app finder (all 20
   apps, one tap away). Desktop keeps its search in the Apps dropdown and
   Quick Select. */
/* The mobile Sync control is a real switch wired to the same S.sync setting
   as the desktop top-bar switch; the two stay in step. */
function mobileToggleSync(){
  S.sync=!S.sync;
  var tg=document.getElementById('syncToggle'); if(tg) tg.setAttribute('aria-checked', S.sync?'true':'false');
  var lb=document.getElementById('syncLabel'); if(lb) lb.textContent=S.sync?'Sync on':'Sync off';
  if(typeof logEvent==='function') logEvent('Sync.'+(S.sync?'Enabled':'Disabled'), S.sync?'Live Sync Automatic — records will sync':'Sync off — records held on this device');
  render();
}
/* Quick Launch on mobile is ONE collapsible section, used in two places:
   on the home screen (starts expanded) and as a slim bar pinned inside the
   top bar of every open app (starts collapsed), so another app is always
   reachable without going back home. There is no separate 'All apps' list —
   it only ever repeated the Quick Launch tiles. The open/collapsed choice
   is remembered per place for the session. */
var mQLHomeOpen=true, mQLAppOpen=false;
/* Reorder edit mode (mobile only): entered from the Reorder button in the
   Quick Launch header — no long-press needed. Each tile gets Top / up /
   down tap controls; Done saves the order to the profile. */
var mQLEdit=false;
/* Preserve #view's scroll position across a re-render: on mobile the page
   scroll lives in #view (body is overflow:hidden), and render() rebuilds
   its content, resetting scrollTop to 0. Capture and restore in the same
   synchronous task so the jumped state is never painted. */
function mKeepViewScroll(fn){ var v=document.getElementById('view'); var st=v?v.scrollTop:0; fn(); var v2=document.getElementById('view'); if(v2) v2.scrollTop=st; }
function mQLReorderToggle(){
  mQLEdit=!mQLEdit;
  if(mQLEdit){ mQLHomeOpen=true; mQLAppOpen=true; }
  else {
    if(typeof saveDockOrder==='function') saveDockOrder();
    if(typeof logEvent==='function') logEvent('Workspace.QuickLaunchReordered','Quick launch reorder finished — order saved to your profile');
    if(typeof toast==='function') toast('Tile order saved to your profile.');
  }
  mKeepViewScroll(render);
}
function mobileQLHeadHTML(open, inBar){
  /* No hint in the resting header — the home paragraph above it already
     explains Reorder + long-press, and the text collided with the Reorder
     button at phone widths. Edit mode gets a short one. */
  var hint = (!inBar && mQLEdit) ? '<small>tap ↑ ↓ on a tile to move it</small>' : '';
  return '<div class="m-ql-head"><button type="button" class="m-ql-toggle" aria-expanded="'+(open?'true':'false')+'" onclick="mobileToggleQL(this)"><span>Quick launch</span>'+hint+'<span class="m-ql-chev" aria-hidden="true">'+(open?'▾':'▸')+'</span></button><button type="button" class="m-ql-reorder'+(mQLEdit?' on':'')+'" aria-pressed="'+(mQLEdit?'true':'false')+'" onclick="mQLReorderToggle()">'+(mQLEdit?'Done':'Reorder')+'</button></div>';
}
function mobileTilesHTML(){
  /* Tiles temporarily hidden from the mobile Quick Launch grid only.
     Empty this list to bring them back — the apps themselves are untouched. */
  var MOBILE_HIDDEN_TILES=['project','manufacture','platform'];
  var apps=customerApps().slice().filter(function(a){ return MOBILE_HIDDEN_TILES.indexOf(a.id)<0; });
  if(typeof QUICK_IDS!=='undefined') apps.sort(function(x,y){ var ix=QUICK_IDS.indexOf(x.id), iy=QUICK_IDS.indexOf(y.id); return (ix<0?99:ix)-(iy<0?99:iy); });
  return apps.map(function(a,idx){
    var inner=tileOrIcon(a,'timg');
    if(mQLEdit){
      var atTop=idx===0, atEnd=idx===apps.length-1;
      return '<div class="m-tile m-etile" data-app="'+a.id+'">'+inner+'<div class="m-ectl"><button type="button" data-mv="top" aria-label="Move '+esc(a.name)+' to the top"'+(atTop?' disabled':'')+'>Top</button><button type="button" data-mv="-1" aria-label="Move '+esc(a.name)+' up"'+(atTop?' disabled':'')+'>↑</button><button type="button" data-mv="1" aria-label="Move '+esc(a.name)+' down"'+(atEnd?' disabled':'')+'>↓</button></div></div>';
    }
    return '<button class="m-tile" data-app="'+a.id+'" aria-label="Open '+esc(a.name)+'" onclick="openApp(\''+a.id+'\')">'+inner+'</button>';
  }).join('');
}
function mobileToggleQL(btn){
  var wrap=btn.closest?btn.closest('.m-ql,.m-qlbar'):null; if(!wrap) return;
  var grid=wrap.querySelector('.m-tiles'); if(!grid) return;
  var open=grid.style.display==='none';
  grid.style.display=open?'':'none';
  btn.setAttribute('aria-expanded', open?'true':'false');
  var chev=btn.querySelector('.m-ql-chev'); if(chev) chev.textContent=open?'▾':'▸';
  if(wrap.classList.contains('m-ql-home')) mQLHomeOpen=open; else mQLAppOpen=open;
  if(open && typeof mBindTiles==='function') mBindTiles(grid);
}
function mobileHomeHTML(){
  var p=proj();
  var tiles=mobileTilesHTML();
  var acct = S.owner
    ? '<div class="m-acct"><div class="m-txt"><b>Signed in — owner</b><span>'+esc((typeof FB!=='undefined'&&FB.user&&FB.user.email)?FB.user.email:'paulhesketh76@gmail.com')+' · PF3DControl unlocked</span></div><button type="button" class="primary" onclick="openApp(\'control\')">PF3DControl</button></div>'
    : (typeof FB!=='undefined' && FB.user)
    ? '<div class="m-acct"><div class="m-txt"><b>Signed in</b><span>'+esc(FB.user.email)+' — not the owner account, so PF3DControl stays locked. Your tile order syncs to your profile.</span></div><button type="button" onclick="ownerOut()">Sign out</button></div>'
    : (typeof FB!=='undefined' && FB.returnPending)
    ? '<div class="m-acct"><div class="m-txt"><b>Finishing sign-in…</b><span>You have just come back from Google — checking whether the sign-in completed. This takes a few seconds; the card updates itself either way.</span></div></div>'
    : '<div class="m-acct"><div class="m-txt"><b>'+((typeof FB!=='undefined' && FB.lastError)?'Sign-in didn\'t complete':'Not signed in')+'</b><span>'+((typeof FB!=='undefined' && FB.lastError)?esc(FB.lastError):'Sign in with Google for the owner console; your tile order then syncs to your profile')+'</span></div><button type="button" class="primary" onclick="ownerGate()">Sign in</button></div>';
  return '<div class="m-home"><div class="m-home-head"><h1>Apps <span class="verbadge" title="PF3D Studio web build version">v'+PF3D_VERSION+'</span></h1><p>'+esc(p.name)+' · Rev '+p.rev+' · '+customerApps().length+' apps — tap one to open it full-screen. Tap Reorder to rearrange the tiles, or long-press a tile to move it.</p></div>'+
  '<div class="m-proj"><span class="chip">Project · '+esc(p.name)+'</span><span class="chip m-syncchip"><span>Sync</span><button type="button" class="switchbtn" role="switch" aria-checked="'+(S.sync?'true':'false')+'" aria-label="Sync" onclick="mobileToggleSync()"><span class="knob"></span></button></span><span class="chip">'+(S.owner?'Owner':'Customer')+'</span></div>'+
  acct+
  '<div class="m-ql m-ql-home">'+mobileQLHeadHTML(mQLHomeOpen,false)+'<div class="m-tiles'+(mQLEdit?' m-editing':'')+'" id="mTileGrid"'+(mQLHomeOpen?'':' style="display:none"')+'>'+tiles+'</div></div></div>';
}
function mobileToggleSection(btn){
  var body=btn.nextElementSibling; if(!body) return;
  var collapsed=body.classList.toggle('m-collapsed-body');
  btn.setAttribute('aria-expanded', collapsed?'false':'true');
  var lab=btn.querySelector('.m-toggle-state'); if(lab) lab.textContent=collapsed?'Show':'Hide';
}
function mobileEnhanceAppView(){
  var view=document.getElementById('view'); if(!view) return;
  var app=appById(S.route);
  var bar=view.querySelector('.mobile-backbar');
  if(!bar){
    bar=document.createElement('div'); bar.className='mobile-backbar';
    bar.innerHTML='<button type="button" onclick="mobileGoHome(false)">‹ Apps</button><b>'+esc(app.name)+'</b>';
    view.insertBefore(bar, view.firstChild);
  }
  /* Quick Launch lives inside the back bar (which is sticky at the top of
     the app view), so it stays pinned and reachable from inside any open
     app: a slim collapsed bar that expands to the same tile grid as home.
     Tapping a tile switches straight to that app. */
  if(bar && !bar.querySelector('.m-qlbar')){
    var ql=document.createElement('div'); ql.className='m-qlbar';
    ql.innerHTML=mobileQLHeadHTML(mQLAppOpen,true)+'<div class="m-tiles m-qlgrid'+(mQLEdit?' m-editing':'')+'"'+(mQLAppOpen?'':' style="display:none"')+'>'+mobileTilesHTML()+'</div>';
    bar.appendChild(ql);
  }
  /* Hide desktop-only pop-out controls inside the workspace head */
  view.querySelectorAll('button').forEach(function(b){ if(/pop out/i.test(b.textContent||'')) b.style.display='none'; });
  /* Rail + inspector become collapsible sections below the work area */
  ['.rail','.insp'].forEach(function(sel){
    var el=view.querySelector(sel); if(!el || el.querySelector('.m-toggle')) return;
    var label=sel==='.rail'?'Sections':'Details & inspector';
    var btn=document.createElement('button'); btn.type='button'; btn.className='m-toggle'; btn.setAttribute('aria-expanded','true');
    btn.innerHTML='<span>'+label+'</span><span class="m-toggle-state">Hide</span>';
    btn.addEventListener('click',function(){ mobileToggleSection(btn); });
    var wrap=document.createElement('div'); wrap.className='m-collapsible';
    while(el.firstChild) wrap.appendChild(el.firstChild);
    el.appendChild(btn); el.appendChild(wrap);
    btn._target=wrap;
    /* rewire toggle to wrap (nextElementSibling is the wrap) */
  });
}
/* No pop-outs / multi-window on mobile */
var _popOutAppM = (typeof popOutApp==='function')?popOutApp:null;
if(_popOutAppM){ popOutApp=function(id){ if(document.body.classList.contains('is-mobile')){ openApp(id); return; } return _popOutAppM(id); }; }
/* Wrap render: mobile home replaces the studio shell; apps get the back bar */
var _renderMobileBase = render;
render = function(){
  _renderMobileBase();
  if(!document.body.classList.contains('is-mobile')) return;
  var view=document.getElementById('view'); if(!view) return;
  var panel=document.getElementById('appsPanel'); if(panel) panel.hidden=true;
  if(S.route==='studio'){ view.innerHTML=mobileHomeHTML(); }
  else { mobileEnhanceAppView(); }
  if(typeof refitViewports==='function') setTimeout(refitViewports,60);
};
/* Live switching if the device rotates / window resizes across the breakpoint */
function pf3dOnViewportChange(){ var was=document.body.classList.contains('is-mobile'); var now=pf3dApplyMobileClass(); if(was!==now) render(); }
if(PF3D_MQ){ if(PF3D_MQ.addEventListener) PF3D_MQ.addEventListener('change',pf3dOnViewportChange); else if(PF3D_MQ.addListener) PF3D_MQ.addListener(pf3dOnViewportChange); }
window.addEventListener('resize',pf3dOnViewportChange);
window.addEventListener('orientationchange',function(){ setTimeout(pf3dOnViewportChange,80); });
pf3dApplyMobileClass();
render();
