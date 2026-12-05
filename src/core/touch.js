
"use strict";
/* ================= Touch controls layer (mobile mode only) =================
   Runs only when body.is-mobile is set by the detection above; on desktop
   every function below is a no-op and desktop mouse controls are untouched.
   - Tap = primary action (native click, >=44px targets from the mobile CSS)
   - Long-press (~300ms, highlighted) = right-click equivalent
   - Quick Launch reorder, easiest first: the Reorder button in the Quick
     Launch header opens an edit mode where every tile has Top / up / down
     tap controls (no dragging at all); long-press + drag still works, and
     the long-press sheet offers Move up / down / to top as the precise
     fallback. Order is written to QUICK_IDS and saved via saveDockOrder()
     — the same profile keys as desktop (pf3d-profile-v1 / pf3d-dock-order).
   - 3D viewports: OrbitControls already maps ONE finger -> rotate,
     TWO fingers -> dolly+pan; we pin that mapping, enable pan/zoom and
     force touch-action:none on the canvas so a swipe orbits, never scrolls.
   - Paint canvases already use Pointer Events; we add an undo snapshot
     stack, a finger-sized brush control and a clear Undo button.
   - Sketch: finger drawing layer on the sketch SVG (snap-to-grid guides +
     prominent Undo), without stealing taps on dimension callouts. */
function mIsMobile(){ return document.body.classList.contains('is-mobile'); }
/* ---------- bottom sheet ---------- */
/* The sheet is usually opened by a long-press release — and the tap that
   released it still has its synthetic click in flight. That click lands on
   whatever is topmost at the press point once the sheet is up (the scrim),
   and would close the sheet again instantly. Clicks within this window
   after opening are that stale click, never the user, so they are ignored. */
var mSheetOpenedAt=0;
function mSheetStaleClick(){ return Date.now()-mSheetOpenedAt<300; }
function mSheetEnsure(){
  var s=document.getElementById('mSheet');
  if(!s){ s=document.createElement('div'); s.id='mSheet'; s.hidden=true;
    s.innerHTML='<div class="m-scrim"></div><div class="m-panel" role="dialog" aria-modal="true"><h3 id="mSheetTitle"></h3><div id="mSheetActs"></div><button type="button" class="m-act" id="mSheetCancel" style="justify-content:center;color:var(--mut)">Cancel</button></div>';
    document.body.appendChild(s);
    s.querySelector('.m-scrim').addEventListener('click',function(){ if(mSheetStaleClick()) return; mSheetClose(); });
    s.querySelector('#mSheetCancel').addEventListener('click',function(){ if(mSheetStaleClick()) return; mSheetClose(); });
  }
  return s;
}
function mSheetOpen(title, actions){
  if(!mIsMobile()) return;
  var s=mSheetEnsure(); document.getElementById('mSheetTitle').textContent=title;
  var box=document.getElementById('mSheetActs'); box.innerHTML='';
  actions.forEach(function(a){ var b=document.createElement('button'); b.type='button'; b.className='m-act'; b.textContent=a.label;
    b.addEventListener('click',function(){ if(mSheetStaleClick()) return; mSheetClose(); a.fn&&a.fn(); }); box.appendChild(b); });
  mSheetOpenedAt=Date.now();
  s.hidden=false; if(navigator.vibrate) try{navigator.vibrate(12);}catch(e){}
}
function mSheetClose(){ var s=document.getElementById('mSheet'); if(s) s.hidden=true; }
/* ---------- app list: long-press menu + long-press drag reorder ---------- */
var mSuppressRowClick=false;
function mMoveApp(id, dir){
  if(typeof QUICK_IDS==='undefined') return;
  var i=QUICK_IDS.indexOf(id); if(i<0) return;
  var j=i+dir; if(j<0||j>=QUICK_IDS.length) return;
  var t=QUICK_IDS[i]; QUICK_IDS[i]=QUICK_IDS[j]; QUICK_IDS[j]=t;
  if(typeof saveDockOrder==='function') saveDockOrder();
  if(typeof logEvent==='function') logEvent('Workspace.QuickLaunchReordered','App moved '+(dir<0?'up':'down')+' in the mobile list — order saved to your profile');
  mKeepViewScroll(render);
}
function mEditTop(id){
  if(typeof QUICK_IDS==='undefined') return;
  var i=QUICK_IDS.indexOf(id); if(i<=0) return;
  QUICK_IDS.splice(i,1); QUICK_IDS.unshift(id);
  if(typeof saveDockOrder==='function') saveDockOrder();
  if(typeof logEvent==='function') logEvent('Workspace.QuickLaunchReordered','App moved to the top of Quick launch — order saved to your profile');
  mKeepViewScroll(render);
}
/* Reorder edit mode: the per-tile Top / up / down tap controls. Delegated,
   so it works in both Quick Launch grids (home + the bar inside an app). */
document.addEventListener('click',function(e){
  if(!mIsMobile() || typeof mQLEdit==='undefined' || !mQLEdit) return;
  var b=e.target&&e.target.closest?e.target.closest('.m-ectl button'):null; if(!b||b.disabled) return;
  var tile=b.closest?b.closest('.m-tile'):null; if(!tile||!tile.dataset.app) return;
  e.preventDefault(); e.stopPropagation();
  if(b.dataset.mv==='top') mEditTop(tile.dataset.app); else mMoveApp(tile.dataset.app, Number(b.dataset.mv));
},true);
function mCommitDomOrder(){
  var rows=[].slice.call(document.querySelectorAll('#mAppList .m-row'));
  if(!rows.length||typeof QUICK_IDS==='undefined') return;
  var dom=rows.map(function(r){return r.dataset.app;});
  var merged=dom.slice();
  QUICK_IDS.forEach(function(id){ if(merged.indexOf(id)<0) merged.push(id); });
  if(merged.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=merged; if(typeof saveDockOrder==='function') saveDockOrder(); if(typeof logEvent==='function') logEvent('Workspace.QuickLaunchReordered','App list reordered by drag — order saved to your profile'); }
}
function mBindAppRows(){
  var list=document.getElementById('mAppList'); if(!list||list.dataset.mBound) return; list.dataset.mBound='1';
  list.addEventListener('click',function(e){ if(mSuppressRowClick){ e.preventDefault(); e.stopPropagation(); mSuppressRowClick=false; } },true);
  list.querySelectorAll('.m-row').forEach(function(row){
    var pid=null, sx=0, sy=0, timer=null, active=false, moved=false, rowH=72;
    row.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    row.addEventListener('pointerdown',function(e){
      if(e.button!==undefined&&e.button!==0&&e.pointerType==='mouse') return;
      pid=e.pointerId; sx=e.clientX; sy=e.clientY; active=false; moved=false; rowH=row.offsetHeight+8;
      timer=setTimeout(function(){
        active=true; row.classList.add('m-lp'); if(navigator.vibrate) try{navigator.vibrate(18);}catch(err){}
      },500);
    });
    row.addEventListener('pointermove',function(e){
      if(pid===null||e.pointerId!==pid) return;
      var dy=e.clientY-sy, dx=e.clientX-sx;
      if(!active){ if(Math.abs(dy)>10||Math.abs(dx)>10){ clearTimeout(timer); timer=null; } return; }
      if(e.cancelable) e.preventDefault();
      row.classList.add('m-dragging'); row.style.transform='translateY('+dy+'px)'; moved=true;
      /* live swap when the dragged row crosses a sibling midpoint */
      var sibs=[].slice.call(list.querySelectorAll('.m-row'));
      var idx=sibs.indexOf(row);
      if(dy>rowH/2&&idx<sibs.length-1){ list.insertBefore(sibs[idx+1],row); sy+=rowH; row.style.transform='translateY('+(e.clientY-sy)+'px)'; }
      else if(dy<-rowH/2&&idx>0){ list.insertBefore(row,sibs[idx-1]); sy-=rowH; row.style.transform='translateY('+(e.clientY-sy)+'px)'; }
    });
    function end(e){
      if(pid===null) return; clearTimeout(timer); timer=null;
      var wasActive=active, wasMoved=moved; pid=null; active=false; moved=false;
      row.classList.remove('m-lp'); row.classList.remove('m-dragging'); row.style.transform='';
      if(wasActive){ mSuppressRowClick=true; setTimeout(function(){mSuppressRowClick=false;},350);
        if(wasMoved){ mCommitDomOrder(); render(); }
        else { var id=row.dataset.app, a=appById(id);
          mSheetOpen(a.name,[{label:'Open',fn:function(){ openApp(id); }},{label:'Move up',fn:function(){ mMoveApp(id,-1); }},{label:'Move down',fn:function(){ mMoveApp(id,1); }}]);
        }
      }
    }
    row.addEventListener('pointerup',end); row.addEventListener('pointercancel',end);
  });
}
/* ---------- 3D viewports: touch orbit / pinch zoom / two-finger pan ---------- */
function mSetupViewports(){
  if(typeof liveViewports==='undefined') return;
  liveViewports.forEach(function(vp){
    try{
      var c=vp.controls, dom=vp.renderer.domElement;
      dom.style.touchAction='none'; dom.style.overscrollBehavior='none';
      if(window.THREE&&THREE.TOUCH){ c.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN}; }
      c.enableRotate=true; c.enableZoom=true; c.enablePan=true; c.enabled=true;
      if(!dom.dataset.mLpBound){ dom.dataset.mLpBound='1';
        var pid=null,sx=0,sy=0,timer=null,fired=false;
        dom.addEventListener('contextmenu',function(e){ e.preventDefault(); });
        dom.addEventListener('pointerdown',function(e){ pid=e.pointerId; sx=e.clientX; sy=e.clientY; fired=false;
          timer=setTimeout(function(){ fired=true; mCanvasContext(dom); },550); });
        dom.addEventListener('pointermove',function(e){ if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10){ clearTimeout(timer); } });
        function up(){ clearTimeout(timer); pid=null; }
        dom.addEventListener('pointerup',up); dom.addEventListener('pointercancel',up);
      }
    }catch(e){}
  });
}
function mCanvasContext(dom){
  var host=dom.closest?dom.closest('.vp'):null;
  var acts=[];
  if(host){ host.querySelectorAll('.vptools button,.viewcube button').forEach(function(b){
    if(b.offsetParent===null&&!b.closest('.viewcube')) return;
    acts.push({label:(b.textContent||'View').trim(), fn:(function(btn){ return function(){ btn.click(); }; })(b)});
  }); }
  acts.push({label:'Reset view (fit)',fn:function(){ if(typeof refitViewports==='function') refitViewports(); if(typeof toast==='function') toast('View refitted to the screen.'); }});
  mSheetOpen('Model — touch actions',acts);
}
/* ---------- paint tool: undo stack + finger brush bar ---------- */
var mPaintUndoStack=[];
function mPaintSnapshot(){ try{ mPaintUndoStack.push(JSON.stringify((typeof PRT!=='undefined'&&PRT.zones)||[])); if(mPaintUndoStack.length>30) mPaintUndoStack.shift(); }catch(e){} }
function mPaintUndo(){
  if(!mPaintUndoStack.length){ if(typeof toast==='function') toast('Nothing to undo yet.'); return; }
  try{ PRT.zones=JSON.parse(mPaintUndoStack.pop()); PRT.zonesVer=(PRT.zonesVer||0)+1; if(PRT.paint.zone>=PRT.zones.length) PRT.paint.zone=Math.max(0,PRT.zones.length-1); }catch(e){}
  if(typeof drawInf==='function') drawInf(); render();
}
function mSetupPaint(){
  var plan=document.getElementById('infPlan'); if(!plan) return;
  [plan,document.getElementById('infSec')].forEach(function(c){ if(!c||c.dataset.mUndoBound) return; c.dataset.mUndoBound='1';
    c.addEventListener('pointerdown',function(){ mPaintSnapshot(); },true);
    c.addEventListener('contextmenu',function(e){ e.preventDefault(); });
  });
  var card=plan.closest?plan.closest('.card'):null; if(!card||document.getElementById('mPaintBar')) return;
  var bar=document.createElement('div'); bar.className='m-toolbars'; bar.id='mPaintBar';
  bar.innerHTML='<div class="m-tbar"><b>Brush</b><button type="button" data-b="-4" aria-label="Smaller brush">−</button><input type="range" min="4" max="40" step="1" value="'+PRT.paint.brush+'" aria-label="Brush size"><button type="button" data-b="4" aria-label="Bigger brush">+</button><span class="mono" id="mBrushVal">'+PRT.paint.brush+' mm</span><button type="button" id="mPaintUndoBtn">↩ Undo</button><button type="button" id="mPaintClearBtn">Clear</button></div>';
  card.parentNode.insertBefore(bar,card);
  var rng=bar.querySelector('input[type=range]');
  function setBrush(v){ v=Math.max(4,Math.min(40,Number(v)||12)); PRT.paint.brush=v; rng.value=v; document.getElementById('mBrushVal').textContent=v+' mm'; if(typeof drawInf==='function') drawInf(); }
  rng.addEventListener('input',function(){ setBrush(this.value); });
  bar.querySelectorAll('button[data-b]').forEach(function(b){ b.addEventListener('click',function(){ setBrush(PRT.paint.brush+Number(b.dataset.b)); }); });
  bar.querySelector('#mPaintUndoBtn').addEventListener('click',mPaintUndo);
  bar.querySelector('#mPaintClearBtn').addEventListener('click',function(){ mPaintSnapshot(); if(typeof infClearPaint==='function') infClearPaint(); });
}
/* ---------- sketch editor: finger drawing with snap guides + undo ---------- */
var mSketchStrokes=[], mSketchDraw=true;
function mSetupSketch(){
  var wrap=document.querySelector('.sketchwrap'); if(!wrap||document.getElementById('mSketchBar')) return;
  var svg=wrap.querySelector('svg'); if(!svg) return;
  var bar=document.createElement('div'); bar.className='m-toolbars'; bar.id='mSketchBar'; bar.style.margin='10px 10px 0';
  bar.innerHTML='<div class="m-tbar"><b>Sketch</b><button type="button" id="mSkDrawBtn" class="on">✎ Draw: on</button><button type="button" id="mSkUndoBtn">↩ Undo stroke</button><button type="button" id="mSkClearBtn">Clear</button><span class="small mut">Finger draws · snaps to grid · tap a dimension to edit it</span></div>';
  wrap.parentNode.insertBefore(bar,wrap);
  bar.querySelector('#mSkDrawBtn').addEventListener('click',function(){ mSketchDraw=!mSketchDraw; this.textContent=mSketchDraw?'✎ Draw: on':'✎ Draw: off'; this.classList.toggle('on',mSketchDraw); });
  bar.querySelector('#mSkUndoBtn').addEventListener('click',function(){ var s=mSketchStrokes.pop(); if(s&&s.parentNode) s.parentNode.removeChild(s); if(typeof undoAct==='function'&&!s) undoAct(); });
  bar.querySelector('#mSkClearBtn').addEventListener('click',function(){ mSketchStrokes.forEach(function(s){ if(s.parentNode) s.parentNode.removeChild(s); }); mSketchStrokes=[]; });
  var drawing=null, guideX=null, guideY=null;
  function toSVG(e){ var pt=svg.createSVGPoint(); pt.x=e.clientX; pt.y=e.clientY; var m=svg.getScreenCTM(); if(!m) return null; var p=pt.matrixTransform(m.inverse()); p.x=Math.round(p.x/5)*5; p.y=Math.round(p.y/5)*5; return p; }
  svg.addEventListener('contextmenu',function(e){ e.preventDefault(); });
  svg.addEventListener('pointerdown',function(e){
    if(!mSketchDraw) return;
    if(e.target&&e.target.closest&&e.target.closest('.skdim')) return;
    var p=toSVG(e); if(!p) return;
    if(e.cancelable) e.preventDefault(); try{ svg.setPointerCapture(e.pointerId); }catch(err){}
    var NS='http://www.w3.org/2000/svg';
    drawing=document.createElementNS(NS,'polyline'); drawing.setAttribute('class','m-stroke'); drawing.setAttribute('fill','none'); drawing.setAttribute('stroke','#ff7a1a'); drawing.setAttribute('stroke-width','2.4'); drawing.setAttribute('points',p.x+','+p.y);
    svg.appendChild(drawing); mSketchStrokes.push(drawing);
    guideX=document.createElementNS(NS,'line'); guideX.setAttribute('stroke','#ffb03a'); guideX.setAttribute('stroke-dasharray','5 5'); guideX.setAttribute('opacity','.55'); svg.appendChild(guideX);
    guideY=document.createElementNS(NS,'line'); guideY.setAttribute('stroke','#ffb03a'); guideY.setAttribute('stroke-dasharray','5 5'); guideY.setAttribute('opacity','.55'); svg.appendChild(guideY);
    drawing._pts=[[p.x,p.y]];
  });
  svg.addEventListener('pointermove',function(e){
    if(!drawing) return; var p=toSVG(e); if(!p) return;
    var last=drawing._pts[drawing._pts.length-1]; if(last&&(Math.abs(last[0]-p.x)+Math.abs(last[1]-p.y))<5) return;
    drawing._pts.push([p.x,p.y]); drawing.setAttribute('points',drawing._pts.map(function(q){return q[0]+','+q[1];}).join(' '));
    var vb=svg.viewBox.baseVal;
    if(guideX){ guideX.setAttribute('x1',p.x); guideX.setAttribute('x2',p.x); guideX.setAttribute('y1',vb.y); guideX.setAttribute('y2',vb.y+vb.height); }
    if(guideY){ guideY.setAttribute('y1',p.y); guideY.setAttribute('y2',p.y); guideY.setAttribute('x1',vb.x); guideY.setAttribute('x2',vb.x+vb.width); }
  });
  function endStroke(){ if(guideX&&guideX.parentNode) guideX.parentNode.removeChild(guideX); if(guideY&&guideY.parentNode) guideY.parentNode.removeChild(guideY); guideX=guideY=null; drawing=null; }
  svg.addEventListener('pointerup',endStroke); svg.addEventListener('pointercancel',endStroke);
}
/* ---------- sliders & numbers: large thumbs (CSS) + steppers ---------- */
function mStepRange(rng, dir){
  var step=parseFloat(rng.step)||1, min=(rng.min===''?-Infinity:parseFloat(rng.min)), max=(rng.max===''?Infinity:parseFloat(rng.max));
  var v=(parseFloat(rng.value)||0)+dir*step; v=Math.max(min,Math.min(max,v));
  var dec=(String(rng.step).split('.')[1]||'').length; rng.value=dec?v.toFixed(dec):v;
  rng.dispatchEvent(new Event('input',{bubbles:true})); rng.dispatchEvent(new Event('change',{bubbles:true}));
}
function mSetupSteppers(){
  document.querySelectorAll('#view input[type=range]').forEach(function(rng){
    if(rng.dataset.mStepper||rng.closest('.m-tbar')) return; rng.dataset.mStepper='1';
    var wrap=document.createElement('span'); wrap.className='m-stepper';
    var minus=document.createElement('button'); minus.type='button'; minus.className='m-step-btn'; minus.textContent='−'; minus.setAttribute('aria-label','Decrease');
    var plus=document.createElement('button'); plus.type='button'; plus.className='m-step-btn'; plus.textContent='+'; plus.setAttribute('aria-label','Increase');
    rng.parentNode.insertBefore(wrap,rng); wrap.appendChild(minus); wrap.appendChild(rng); wrap.appendChild(plus);
    minus.addEventListener('click',function(){ mStepRange(rng,-1); });
    plus.addEventListener('click',function(){ mStepRange(rng,1); });
  });
  document.querySelectorAll('#view .pmin input[type=number]').forEach(function(inp){
    if(inp.dataset.mStepper) return; inp.dataset.mStepper='1';
    var wrap=document.createElement('span'); wrap.className='m-numstep';
    var minus=document.createElement('button'); minus.type='button'; minus.className='m-step-btn'; minus.textContent='−'; minus.setAttribute('aria-label','Decrease value');
    var plus=document.createElement('button'); plus.type='button'; plus.className='m-step-btn'; plus.textContent='+'; plus.setAttribute('aria-label','Increase value');
    inp.parentNode.insertBefore(wrap,inp); wrap.appendChild(minus); wrap.appendChild(inp); wrap.appendChild(plus);
    function stepNum(dir){ var st=parseFloat(inp.step)||1; var v=(parseFloat(inp.value)||0)+dir*st; var dec=(String(inp.step).split('.')[1]||'').length; inp.value=dec?v.toFixed(dec):v; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); }
    minus.addEventListener('click',function(){ stepNum(-1); });
    plus.addEventListener('click',function(){ stepNum(1); });
  });
}
/* ---------- quick-launch tiles: long-press drag reorder + menu ---------- */
var mSuppressTileClick=false;
function mCommitTileOrder(grid){
  var tiles=grid? [].slice.call(grid.querySelectorAll('.m-tile')) : [].slice.call(document.querySelectorAll('#mTileGrid .m-tile'));
  if(!tiles.length||typeof QUICK_IDS==='undefined') return;
  var dom=tiles.map(function(t){return t.dataset.app;});
  QUICK_IDS.forEach(function(id){ if(dom.indexOf(id)<0) dom.push(id); });
  if(dom.join(',')!==QUICK_IDS.join(',')){ QUICK_IDS=dom; if(typeof saveDockOrder==='function') saveDockOrder(); if(typeof logEvent==='function') logEvent('Workspace.QuickLaunchReordered','Quick launch tiles reordered by drag — saved to your profile (pf3d-profile-v1)'); }
}
function mBindTiles(grid){
  grid=grid||document.getElementById('mTileGrid'); if(!grid||grid.dataset.mBound) return; grid.dataset.mBound='1';
  if(grid.classList.contains('m-editing')) return; /* edit mode: tap controls only, no drag binding */
  grid.addEventListener('click',function(e){ if(mSuppressTileClick){ e.preventDefault(); e.stopPropagation(); mSuppressTileClick=false; } },true);
  grid.querySelectorAll('.m-tile').forEach(function(tile){
    var pid=null, touchId=null, sx=0, sy=0, timer=null, active=false, moved=false, liftY=0;
    tile.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    /* Short hold (~300ms) picks the tile up: it lifts visibly (papaya
       highlight + scale + shadow via .m-lp) and then follows the finger,
       riding above the fingertip (liftY) so it is never hidden under it. */
    function arm(x,y){
      sx=x; sy=y; active=false; moved=false;
      timer=setTimeout(function(){
        active=true; liftY=Math.round(tile.offsetHeight*0.55);
        tile.classList.add('m-lp');
        if(navigator.vibrate) try{navigator.vibrate(18);}catch(err){}
      },300);
    }
    function dragTo(x,y){
      var dx=x-sx, dy=y-sy;
      if(!active){ if(Math.abs(dx)>12||Math.abs(dy)>12){ clearTimeout(timer); timer=null; } return; }
      tile.classList.add('m-dragging'); moved=true;
      tile.style.transform='translate('+dx+'px,'+(dy-liftY)+'px) scale(1.05)';
      /* Generous drop zones: the pointer's reading-order position among the
         siblings (row first, then column, judged at tile centres) is the
         insertion point — anywhere in a tile's cell counts, no precision
         needed. The transform anchor is re-based after each live swap so
         the tile never jumps. */
      var sibs=[].slice.call(grid.querySelectorAll('.m-tile')).filter(function(t){ return t!==tile; });
      var target=null;
      for(var i=0;i<sibs.length;i++){ var r=sibs[i].getBoundingClientRect(); var cx=r.left+r.width/2, cy=r.top+r.height/2, rowTol=r.height*0.55;
        if(cy-y>rowTol || (Math.abs(cy-y)<=rowTol && cx>x)){ target=sibs[i]; break; } }
      var before=tile.getBoundingClientRect();
      if(target) grid.insertBefore(tile,target); else grid.appendChild(tile);
      var after=tile.getBoundingClientRect();
      sx+=after.left-before.left; sy+=after.top-before.top;
      tile.style.transform='translate('+(x-sx)+'px,'+(y-sy-liftY)+'px) scale(1.05)';
    }
    function finish(){
      clearTimeout(timer); timer=null;
      var wasActive=active, wasMoved=moved; pid=null; touchId=null; active=false; moved=false;
      tile.classList.remove('m-lp'); tile.classList.remove('m-dragging'); tile.style.transform='';
      if(wasActive){ mSuppressTileClick=true; setTimeout(function(){mSuppressTileClick=false;},350);
        if(wasMoved){ mCommitTileOrder(grid); render(); }
        else { var id=tile.dataset.app, a=appById(id), idx=(typeof QUICK_IDS!=='undefined')?QUICK_IDS.indexOf(id):-1;
          var acts=[{label:'Open',fn:function(){ openApp(id); }}];
          if(idx>0) acts.push({label:'Move up',fn:function(){ mMoveApp(id,-1); }});
          if(idx>=0&&idx<QUICK_IDS.length-1) acts.push({label:'Move down',fn:function(){ mMoveApp(id,1); }});
          if(idx>0) acts.push({label:'Move to top',fn:function(){ mEditTop(id); }});
          acts.push({label:'Reorder with tap controls',fn:function(){ if(typeof mQLReorderToggle==='function') mQLReorderToggle(); }});
          mSheetOpen(a.name,acts);
        }
      }
    }
    /* Mouse uses Pointer Events (a mouse gesture is never claimed for
       scrolling). Touch deliberately does NOT: the browser samples
       touch-action when the touch starts and fires pointercancel on the
       first move of a held tile, killing a pointer-based drag — while raw
       touchmove events keep flowing to the tile, and preventDefault once
       the press has activated keeps the page still underneath. */
    tile.addEventListener('pointerdown',function(e){
      if(e.pointerType!=='mouse') return;
      if(e.button!==undefined&&e.button!==0) return;
      if(typeof mQLEdit!=='undefined'&&mQLEdit) return;
      pid=e.pointerId; arm(e.clientX,e.clientY);
    });
    tile.addEventListener('pointermove',function(e){ if(pid===null||e.pointerId!==pid) return; dragTo(e.clientX,e.clientY); });
    tile.addEventListener('pointerup',function(e){ if(pid===null||e.pointerId!==pid) return; finish(); });
    tile.addEventListener('pointercancel',function(e){ if(pid===null||e.pointerId!==pid) return; finish(); });
    tile.addEventListener('touchstart',function(e){
      if(typeof mQLEdit!=='undefined'&&mQLEdit) return;
      if(touchId!==null) return;
      var t=e.changedTouches[0]; touchId=t.identifier; arm(t.clientX,t.clientY);
    },{passive:true});
    tile.addEventListener('touchmove',function(e){
      if(touchId===null) return;
      for(var i=0;i<e.changedTouches.length;i++){ var t=e.changedTouches[i];
        if(t.identifier===touchId){ if(active&&e.cancelable) e.preventDefault(); dragTo(t.clientX,t.clientY); } }
    },{passive:false});
    function tend(e){
      if(touchId===null) return;
      for(var i=0;i<e.changedTouches.length;i++){ if(e.changedTouches[i].identifier===touchId){ finish(); return; } }
    }
    tile.addEventListener('touchend',tend);
    tile.addEventListener('touchcancel',tend);
  });
}
/* ---------- keyboard: keep the active field visible above the keyboard ---------- */
document.addEventListener('focusin',function(e){
  if(!mIsMobile()) return;
  var t=e.target; if(!t||!t.matches||!t.matches('input,select,textarea')) return;
  setTimeout(function(){ try{ t.scrollIntoView({block:'center',behavior:'smooth'}); }catch(err){ try{ t.scrollIntoView(); }catch(e2){} } },320);
});
if(window.visualViewport){ window.visualViewport.addEventListener('resize',function(){
  if(!mIsMobile()) return; var t=document.activeElement;
  if(t&&t.matches&&t.matches('input,select,textarea')){ setTimeout(function(){ try{ t.scrollIntoView({block:'center'}); }catch(e){} },120); }
}); }
/* ---------- sign-in state refresh on mobile (sign-out / lock) ---------- */
/* Google sign-in state changes are applied by the Firebase module
   (fbApplyUser), which re-renders on both desktop and mobile. */
if(typeof ownerOut==='function'){ var _ownerOutM=ownerOut; ownerOut=function(){ _ownerOutM(); if(mIsMobile()) render(); }; }
/* ---------- run all touch enhancements after each mobile render ---------- */
var _renderTouchBase = render;
render = function(){
  _renderTouchBase();
  if(!mIsMobile()) return;
  mSheetEnsure();
  if(S.route==='studio'){ mBindAppRows(); mBindTiles(); }
  else { mSetupViewports(); mSetupPaint(); mSetupSketch(); mSetupSteppers(); var qg=document.querySelector('#view .m-qlgrid'); if(qg) mBindTiles(qg); }
};
if(mIsMobile()) render();
