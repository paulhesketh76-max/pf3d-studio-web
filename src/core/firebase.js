
"use strict";
/* ================= Firebase — Google sign-in for PF3DControl + cloud profile sync =================
   Project: pf3d-studio (config below is the public web-app config — the
   apiKey identifies the project to Google; it is not a secret).
   authDomain is the Firebase default, pf3d-studio.firebaseapp.com.
   - Sign-in: Firebase Authentication with the Google provider. Pop-up
     first on phone and desktop alike — the pop-up hands the credential
     straight back to this page; a full-page redirect is only the fallback
     when the pop-up is blocked or unsupported. The redirect path proved
     unreliable on phones: Chrome partitions/blocks the storage the
     firebaseapp.com sign-in handler uses to hand the result back to
     pf3dstudio.com, so a completed Google sign-in could return here with
     no user at all (Paul, 4 Dec 2026 — picked the account, carried on,
     came back not signed in). The return check in fbInit therefore waits
     for BOTH getRedirectResult and the first auth-state callback, plus a
     grace window for session restore, before it will call a return empty
     — the old check read currentUser the instant getRedirectResult
     resolved and declared failure even while the session was still
     being restored.
   - PF3DControl unlocks ONLY for the owner account
     (paulhesketh76@gmail.com). Any other signed-in Google account stays
     locked out, with a plain explanation in the gate, the account menu
     and the mobile home card.
   - Profile sync: while signed in, the profile (name, email and the
     Quick Launch tile order) lives in Firestore at profiles/{uid} — it is
     loaded on sign-in and saved on every change (saveDockOrder is wrapped
     below). Signed out or offline, the existing on-device record
     (pf3d-profile-v1) is the fallback and is synced up on the next
     sign-in. If the two disagree, the CLOUD copy wins — the UI says so
     (My account → Quick launch layout).
   - Honest limit: this wires real sign-in and profile sync only. The
     rest of the Control production model — server-side entitlement
     authority, MFA, signed offline licences, atomic token accounting —
     is still not built; the console's own wording keeps saying so. */
var FB_CFG={apiKey:'AIzaSyC3eDzGwdUabvJggVybjv0i_tjW9C0i7G8',authDomain:'pf3d-studio.firebaseapp.com',projectId:'pf3d-studio',storageBucket:'pf3d-studio.firebasestorage.app',messagingSenderId:'960915918538',appId:'1:960915918538:web:4c3faffb4673c06d086e33'};
var FB_OWNER_EMAIL='paulhesketh76@gmail.com';
var FB={auth:null,db:null,user:null,isOwner:false,lastError:null,returnPending:false,returnAwait:false,profileSource:'local',profileMsg:''};
/* Redirect round-trip marker: set just before signInWithRedirect leaves the
   page, read (and cleared) on the next load. Without it, a return that
   brings back no user — backed out of the Google screen, interrupted,
   blocked storage — is indistinguishable from never having tried, and the
   page used to sit there saying "Not signed in" with no explanation. */
function fbMarkReturn(){ try{ sessionStorage.setItem('pf3d-signin-return','1'); }catch(e){} }
function fbTakeReturn(){ var had=false; try{ had=sessionStorage.getItem('pf3d-signin-return')==='1'; if(had) sessionStorage.removeItem('pf3d-signin-return'); }catch(e){} return had; }
function fbIsMobileCtx(){ try{ if(typeof pf3dIsMobile==='function') return !!pf3dIsMobile(); }catch(e){} try{ return !!(window.matchMedia && window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches); }catch(e){ return false; } }
function fbErrText(err){ var code=(err&&err.code)||'', msg=(err&&err.message)||'Unknown error.';
  if(code==='auth/unauthorized-domain') return 'This domain ('+((window.location&&window.location.hostname)||'unknown host')+') is not on the Firebase authorised-domains list yet, so Google refused the sign-in.';
  if(code==='auth/operation-not-supported-in-this-environment') return 'This browser context does not support Google sign-in (embedded previews and blocked third-party storage can cause this). Try the live site in a normal browser tab.';
  if(code==='auth/network-request-failed') return 'A network problem interrupted Google sign-in. Check the connection and try again.';
  if(code==='auth/internal-error') return 'Google sign-in hit an internal error. Try again in a moment.';
  if(code==='auth/web-storage-unsupported') return 'This browser is blocking the storage Google sign-in needs (private browsing, an in-app browser, or blocked cookies can cause this). Allow cookies for this site, or open pf3dstudio.com in Chrome itself and sign in there.';
  return msg; }
function fbGoogleSignIn(){
  if(!FB.auth){ toast('Google sign-in is not available in this browser session — PF3DControl stays locked.'); return; }
  FB.lastError=null;
  var provider=new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  closeModal();
  /* Pop-up FIRST on every device, phone included. The old flow forced the
     full-page redirect on mobile, and that is the path that loses the
     sign-in: Google sends the browser to the handler on
     pf3d-studio.firebaseapp.com, which hands the credential back through
     browser storage — storage Chrome on Android now partitions/blocks
     between the two domains, so the return arrived with no user even
     though the account pick had completed. A pop-up hands the credential
     directly to this page (postMessage from the handler window), with no
     cross-domain storage handoff to lose. Persistence is pinned to LOCAL
     first so the resulting session is written to this device's store
     before the Google window opens. The redirect remains only as the
     fallback for a blocked/unsupported pop-up. */
  function fbStartPopup(){
    FB.auth.signInWithPopup(provider).catch(function(err){
      var code=(err&&err.code)||'';
      if(code==='auth/popup-blocked'||code==='auth/operation-not-supported-in-this-environment'||code==='auth/internal-error'){
        fbMarkReturn(); FB.auth.signInWithRedirect(provider).catch(function(e2){ FB.lastError=fbErrText(e2); ownerGate(); });
      } else if(code==='auth/popup-closed-by-user'||code==='auth/cancelled-popup-request'){ /* user closed the Google window — nothing to report */ }
      else { FB.lastError=fbErrText(err); ownerGate(); }
    });
  }
  try{
    var pers=null;
    try{ pers=FB.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); }catch(e0){ pers=null; }
    if(pers && pers.then) pers.then(fbStartPopup).catch(fbStartPopup); else fbStartPopup();
  }catch(e){ fbStartPopup(); }
}
/* Applies a Firebase auth state to the suite: owner unlock, non-owner lock,
   audit entries, account menu, profile load. Also callable by the test
   harness with a stub user to exercise the states without a live Google
   round-trip. */
function fbApplyUser(user){
  FB.user=user||null;
  /* While a redirect return is still being settled (fbInit), a null
     auth-state callback is not yet proof of "not signed in" — the session
     may still be restoring. Keep the "Finishing sign-in…" card up until
     fbInit's settle check resolves it one way or the other. */
  if(user){ FB.returnPending=false; FB.returnAwait=false; }
  else if(!FB.returnAwait){ FB.returnPending=false; }
  if(user) FB.lastError=null;
  FB.isOwner=!!(user && String(user.email||'').toLowerCase()===FB_OWNER_EMAIL);
  if(user && FB.isOwner){
    S.owner=true; S.role='owner';
    S.audit.unshift({t:nowT(), who:user.email, what:'Owner signed in with Google — PF3DControl unlocked'});
    if(typeof ctlAudit==='function') ctlAudit('Sign-in','Owner signed in with Google — PF3DControl unlocked', user.email);
    if(typeof ctlRecordSession==='function') ctlRecordSession(user);
    if(typeof logEvent==='function') logEvent('EntitlementChanged','Owner session started (Google sign-in)');
    fbLoadCloudProfile(user);
    toast('Signed in as '+user.email+' — PF3DControl is unlocked (account menu).');
  } else {
    if(S.owner){ S.audit.unshift({t:nowT(), who:FB_OWNER_EMAIL, what:'Owner console locked'}); if(typeof ctlAudit==='function') ctlAudit('Sign-in','Owner console locked'); }
    S.owner=false; S.role='customer';
    if(user){
      S.audit.unshift({t:nowT(), who:user.email, what:'Signed in with Google — not the owner account, PF3DControl stays locked'});
      if(typeof ctlAudit==='function') ctlAudit('Sign-in','Google sign-in by a non-owner account — PF3DControl stays locked', user.email);
      if(typeof ctlRecordSession==='function') ctlRecordSession(user);
      fbLoadCloudProfile(user);
      toast('Signed in as '+user.email+'. PF3DControl stays locked — only the owner account unlocks it.');
    }
  }
  closeModal();
  buildAccount();
  if(S.route==='control' && !S.owner) openApp('studio'); else render();
}
function fbProfileDoc(){ return FB.db.collection('profiles').doc(FB.user.uid); }
function fbWriteLocalProfile(email){
  try{ var rec={email:email||FB_OWNER_EMAIL, tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated}; try{ var _old=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}'); if(_old){ ['printers','printerUnits','printerOverrides','printerTune','customPrinters','activeMachine','layouts','onboarded','notifSeen'].forEach(function(k){ if(_old[k]!=null) rec[k]=_old[k]; }); } }catch(e){} localStorage.setItem(PROFILE_KEY, JSON.stringify(rec)); localStorage.setItem('pf3d-dock-order', JSON.stringify(QUICK_IDS)); }catch(e){}
  if(typeof S!=='undefined'){ if(!S.profile) S.profile={name:'Paul Hesketh', email:email||FB_OWNER_EMAIL}; S.profile.tileOrder=QUICK_IDS.slice(); S.profile.tileOrderUpdated=profileTileUpdated; }
}
function fbLoadCloudProfile(user){
  if(!FB.db || !user || !user.uid){ FB.profileSource='local'; return; }
  fbProfileDoc().get().then(function(snap){
    if(snap.exists){
      var d=snap.data()||{};
      FB.profileSource='cloud';
      if(d.name && S.profile) S.profile.name=d.name;
      if(S.profile){ if(Array.isArray(d.printers)) S.profile.printers=d.printers; if(Array.isArray(d.printerUnits)) S.profile.printerUnits=d.printerUnits; /* v5.18: per-printer units */ if(d.printerOverrides) S.profile.printerOverrides=d.printerOverrides; if(d.printerTune) S.profile.printerTune=d.printerTune; if(Array.isArray(d.customPrinters)) S.profile.customPrinters=d.customPrinters; }
      if(Array.isArray(d.layouts)){ S.layouts=sanitiseLayouts(d.layouts); }
      if(d.onboarded===true) S.onboarded=true;
      if(Array.isArray(d.notifSeen)) S.notifSeen=d.notifSeen.slice(0,120);
      if(Array.isArray(d.layouts) || d.onboarded===true || Array.isArray(d.notifSeen)){ if(typeof saveStudioProfile==='function') saveStudioProfile(); }
      if(d.activeMachine && d.activeMachine!=='corexy220' && typeof PRT!=='undefined') PRT.machine=d.activeMachine; /* pre-v5.15 default 'corexy220' is not restored — see prtMachine() */
      var cloudOrder=(typeof sanitiseTileOrder==='function')?sanitiseTileOrder(d.tileOrder):null;
      if(cloudOrder){
        if(cloudOrder.join(',')!==QUICK_IDS.join(',')){
          QUICK_IDS=cloudOrder; profileTileUpdated=d.tileOrderUpdated||profileTileUpdated;
          fbWriteLocalProfile(user.email);
          if(typeof renderDock==='function') renderDock();
          FB.profileMsg='Your cloud profile was applied. If this device had a different tile order saved, the cloud copy won.';
          if(typeof logEvent==='function') logEvent('Workspace.ProfileSynced','Profile loaded from your cloud account — cloud tile order applied (cloud wins on conflict)');
          toast('Profile loaded from your account — the cloud tile order is now in use.');
        } else {
          FB.profileMsg='Cloud profile in sync with this device.';
        }
      } else { FB.profileMsg='Cloud profile found (no tile order in it yet).'; fbSaveCloudProfile(); }
      render();
    } else {
      /* First sign-in for this account: upload the on-device profile. */
      FB.profileSource='cloud';
      FB.profileMsg='This device\u2019s profile was uploaded to your cloud profile.';
      fbSaveCloudProfile();
      if(typeof logEvent==='function') logEvent('Workspace.ProfileSynced','Local profile uploaded to cloud profile on sign-in');
      render();
    }
  }).catch(function(err){
    FB.profileSource='local';
    FB.profileMsg='Cloud profile could not be reached — this device\u2019s profile is in use and will sync on the next successful sign-in.';
    if(typeof logEvent==='function') logEvent('Workspace.ProfileSyncDeferred','Cloud profile unreachable ('+((err&&err.code)||'error')+') — local profile kept');
    render();
  });
}
var fbSaveTimer=null;
function fbSaveCloudProfile(){
  if(!FB.user || !FB.db || !FB.user.uid) return;
  if(fbSaveTimer) clearTimeout(fbSaveTimer);
  fbSaveTimer=setTimeout(function(){
    fbSaveTimer=null;
    var rec={name:(S.profile&&S.profile.name)||'Paul Hesketh', email:FB.user.email, tileOrder:QUICK_IDS.slice(), tileOrderUpdated:profileTileUpdated, printers:(S.profile&&S.profile.printers)||[], printerUnits:(S.profile&&S.profile.printerUnits)||[], printerOverrides:(S.profile&&S.profile.printerOverrides)||{}, printerTune:(S.profile&&S.profile.printerTune)||{}, customPrinters:(S.profile&&S.profile.customPrinters)||[], activeMachine:(typeof PRT!=='undefined'? PRT.machine : null), layouts:(S.layouts||[]).slice(0,12), onboarded:!!S.onboarded, notifSeen:(S.notifSeen||[]).slice(0,120), updatedAt:new Date().toISOString()};
    fbProfileDoc().set(rec,{merge:true}).then(function(){ FB.profileSource='cloud'; }).catch(function(){ /* Firestore queues writes while offline and retries; the local record remains the fallback. */ });
  }, 350);
}
/* My account helpers — used by the Profile card and the tile layout card. */
function fbProfileRows(){
  var signRow = FB.user
    ? '<dt>Sign-in</dt><dd>Google · '+esc(FB.user.email)+(FB.isOwner?' · owner':' · not the owner account')+'</dd>'
    : '<dt>Sign-in</dt><dd>Not signed in — <a href="#" onclick="ownerGate();return false;">sign in with Google</a></dd>';
  var storeRow = '<dt>Profile stored</dt><dd>'+(FB.user ? (FB.profileSource==='cloud' ? 'Cloud profile (Firestore) — follows you between devices' : 'This device for now — cloud unreachable, will sync on the next sign-in') : 'This device only — sign in to sync it to your account')+'</dd>';
  return signRow+storeRow;
}
function fbProfileNote(){
  if(FB.user && FB.profileSource==='cloud') return 'Your profile lives in your cloud account (Firestore) and follows you between desktop and phone — reorder anywhere and it saves there straight away. If this device and the cloud ever disagree, the cloud copy wins.'+(FB.profileMsg?' '+FB.profileMsg:'');
  if(FB.user) return 'You are signed in, but the cloud profile could not be reached, so the order is being kept on this device for now and will sync up on the next successful sign-in.'+(FB.profileMsg?' '+FB.profileMsg:'');
  return 'You are signed out, so the profile is held on this device — rearranging here is remembered here, and it syncs up to your cloud profile the next time you sign in with Google.';
}
/* Every tile-order change funnels through saveDockOrder — mirror it to the
   cloud profile whenever a user is signed in. */
if(typeof saveDockOrder==='function'){ var _saveDockOrderFB=saveDockOrder; saveDockOrder=function(){ _saveDockOrderFB(); fbSaveCloudProfile(); }; }
(function fbInit(){
  var hadReturn=fbTakeReturn();
  try{
    if(typeof firebase==='undefined' || !firebase.auth || !firebase.firestore){
      if(hadReturn){ FB.lastError='You came back from Google, but the sign-in service did not load in this browser, so the sign-in could not be checked — you are not signed in here. Try the live site in a normal browser tab.'; render(); }
      return;
    }
    if(!firebase.apps || !firebase.apps.length) firebase.initializeApp(FB_CFG);
    FB.auth=firebase.auth();
    FB.db=firebase.firestore();
    /* Settling a redirect return takes BOTH channels: getRedirectResult
       AND the first onAuthStateChanged callback — plus a grace window,
       because on a phone the session restore from IndexedDB can land
       after both have reported "nothing". The previous check read
       FB.auth.currentUser the moment getRedirectResult resolved and
       branded the return a failure on the spot. */
    var fbAuthSettled=false, fbRedirectSettled=!hadReturn, fbFailTimer=null;
    function fbMaybeFailReturn(){
      if(!hadReturn || FB.user || !FB.returnAwait) return;
      if(!fbAuthSettled || !fbRedirectSettled || fbFailTimer) return;
      fbFailTimer=setTimeout(function(){
        fbFailTimer=null;
        if(FB.user || (FB.auth && FB.auth.currentUser)) return;
        FB.returnAwait=false; FB.returnPending=false;
        FB.lastError='You picked your Google account and carried on, but the sign-in never reached this page, so you are not signed in. The full-page redirect sign-in hands the result back through browser storage on pf3d-studio.firebaseapp.com, and your browser blocked that handoff. Sign-in now opens Google in a pop-up window instead, which passes the result straight to this page — tap Sign in to try that way. If it still fails, open pf3dstudio.com in Chrome itself (not inside another app) and allow cookies for this site.';
        render();
      }, 2500);
    }
    if(hadReturn){ FB.returnPending=true; FB.returnAwait=true; render(); }
    FB.auth.getRedirectResult().then(function(res){
      if(res && res.user){ FB.lastError=null; }
      fbRedirectSettled=true; fbMaybeFailReturn();
    }).catch(function(err){
      fbRedirectSettled=true;
      if(err){ FB.returnAwait=false; FB.returnPending=false; FB.lastError=fbErrText(err); toast('Google sign-in did not complete: '+FB.lastError); render(); }
      else fbMaybeFailReturn();
    });
    FB.auth.onAuthStateChanged(function(user){ fbAuthSettled=true; fbApplyUser(user||null); fbMaybeFailReturn(); });
  }catch(e){ FB.auth=null; FB.db=null; }
})();
