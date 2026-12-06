/* ================= PF3DControl — OWNER ONLY · full admin console (v3.6) =================
   Paul's private admin console: identity, licensing, tokens, seats,
   security and administration for PF3D Studio (and PF3D Motorsport).
   It is the suite's single licensing authority: PFStudio and every app
   read entitlement state from this model — no app keeps its own licence
   database. HONEST SCOPE: sign-in is real (Google via Firebase
   Authentication, owner account only — see the Firebase module at the end
   of this file), but the console itself is a local model. All console
   state lives in this browser (localStorage, key pf3d-control-v1). There
   is NO server-side licensing or token service behind it yet — the
   production entitlement authority, MFA, signed offline licences and
   atomic token accounting are not built — and no passwords are ever stored.
   Licence keys are held in full in this owner-only console and revealed only
   after a step-up code verifies (text by default, email as backup); API keys
   are shown masked, exactly as a production service would. */
var CTL_KEY='pf3d-control-v1';
var CTL=null;
var CTL_ROLES={'owner':'Owner','administrator':'Administrator','seat-manager':'Seat manager','standard':'Standard user'};
var CTL_FEATURES=[{id:'ai',label:'AI generation (PF3DGenerate)'},{id:'batch',label:'Batch conversion (PF3DConvert)'},{id:'offline',label:'Offline use within grace'},{id:'farm',label:'Printer farm (PF3DPrint)'},{id:'api',label:'API access'}];
function ctlNow(){ var d=new Date(), M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return d.getDate()+' '+M[d.getMonth()]+' '+d.getFullYear()+' '+nowT(); }
function ctlSeed(){
  var c={
   users:[
    {id:'u1',name:'Paul Hesketh',email:'paulhesketh76@gmail.com',role:'owner',status:'Active',org:'org1',mfa:true,last:'Today',sample:false},
    {id:'u2',name:'Alex Mercer',email:'alex.mercer@3dprintforge.example',role:'administrator',status:'Active',org:'org1',mfa:true,last:'2 Dec 2026',sample:true},
    {id:'u3',name:'Priya Shah',email:'priya.shah@3dprintforge.example',role:'seat-manager',status:'Active',org:'org1',mfa:false,last:'1 Dec 2026',sample:true},
    {id:'u4',name:'Demo Customer',email:'demo.customer@example.com',role:'standard',status:'Active',org:null,mfa:false,last:'28 Nov 2026',sample:true},
    {id:'u5',name:'Tom Ellery',email:'tom.ellery@3dprintforge.example',role:'standard',status:'Active',org:'org1',mfa:false,last:'30 Nov 2026',sample:true},
    {id:'u6',name:'Workshop Guest',email:'guest@3dprintforge.example',role:'standard',status:'Disabled',org:'org1',mfa:false,last:'14 Nov 2026',sample:true}
   ],
   orgs:[{id:'org1',name:'3D Print Forge Ltd',plan:'PF3D Studio — Full Suite',contact:'paulhesketh76@gmail.com',since:'Nov 2026',status:'Active'}],
   licences:[
    {id:'lic1',product:'PF3D Studio — Full Suite',holderType:'organisation',holder:'org1',seats:6,expires:'1 Dec 2027',status:'Active',key:'PF3D-K7M2-9X4P-7Q2X',history:[{t:'26 Nov 2026 10:05',what:'Licence activated — 6 seats, expires 1 Dec 2027'},{t:'26 Nov 2026 10:04',what:'Assigned to organisation — 3D Print Forge Ltd'},{t:'26 Nov 2026 10:02',what:'Licence generated'}]},
    {id:'lic2',product:'PF3D Studio — Full Suite (personal)',holderType:'user',holder:'u4',seats:2,expires:'14 Feb 2027',status:'Active',key:'PF3D-Q8D3-5T6R-3M8D',history:[{t:'20 Nov 2026 09:31',what:'Licence activated — 2 seats, expires 14 Feb 2027'},{t:'20 Nov 2026 09:30',what:'Assigned to user — Demo Customer'},{t:'20 Nov 2026 09:28',what:'Licence generated'}]},
    {id:'lic3',product:'PF3D Motorsport — Full Suite',holderType:'organisation',holder:'org1',seats:4,expires:'—',status:'Planned — suite not yet released',key:'—',history:[{t:'26 Nov 2026 10:06',what:'Licence recorded as planned — the Motorsport suite is not yet released, so this licence cannot be activated'}]}
   ],
   seats:[
    {id:'s1',lic:'lic1',user:'u1',since:'26 Nov 2026',history:[{t:'26 Nov 2026 10:05',what:'Seat assigned to Paul Hesketh'}]},{id:'s2',lic:'lic1',user:'u2',since:'26 Nov 2026',history:[{t:'26 Nov 2026 10:05',what:'Seat assigned to Alex Mercer'}]},{id:'s3',lic:'lic1',user:'u3',since:'27 Nov 2026',history:[{t:'27 Nov 2026 09:12',what:'Seat assigned to Priya Shah'}]},{id:'s4',lic:'lic1',user:'u5',since:'28 Nov 2026',history:[{t:'28 Nov 2026 09:15',what:'Seat assigned to Tom Ellery'}]},{id:'s5',lic:'lic1',user:null,since:'',history:[]},{id:'s6',lic:'lic1',user:null,since:'',history:[]},
    {id:'s7',lic:'lic2',user:'u4',since:'20 Nov 2026',history:[{t:'20 Nov 2026 09:31',what:'Seat assigned to Demo Customer'}]},{id:'s8',lic:'lic2',user:null,since:'',history:[]}
   ],
   ent:{}, featEnt:{},
   tokens:{balance:12480, monthUsed:7520, monthLimit:20000, renews:'1 Jan 2027',
    ledger:[
     {id:'TX-1042',when:'3 Dec 2026 08:41',user:'u1',app:'PF3DGenerate',action:'Image-to-3D generation',amt:-240,flag:''},
     {id:'TX-1041',when:'3 Dec 2026 08:03',user:'u4',app:'PF3DGenerate',action:'Text-to-3D generation ×212 (burst)',amt:-5088,flag:'Abuse flag — burst consumption; auto-throttled at the rate limit'},
     {id:'TX-1036',when:'2 Dec 2026 17:22',user:'u1',app:'PF3DOptimise',action:'Parameter study (48 evaluations)',amt:-480,flag:''},
     {id:'TX-1031',when:'2 Dec 2026 11:05',user:'u5',app:'PF3DGenerate',action:'Text-to-3D generation',amt:-120,flag:''},
     {id:'TX-1027',when:'1 Dec 2026 15:48',user:'u1',app:'PF3DConvert',action:'Batch conversion (14 files)',amt:-140,flag:''},
     {id:'TX-1020',when:'1 Dec 2026 09:00',user:'u1',app:'—',action:'Monthly grant — Full Suite allowance',amt:20000,flag:''},
     {id:'TX-1014',when:'30 Nov 2026 14:31',user:'u3',app:'PF3DGenerate',action:'AI texturing (PBR set)',amt:-360,flag:''},
     {id:'TX-1009',when:'29 Nov 2026 10:12',user:'u4',app:'PF3DGenerate',action:'Image-to-3D generation',amt:-240,flag:''},
     {id:'TX-1003',when:'28 Nov 2026 09:44',user:'u1',app:'PF3DOptimise',action:'Parameter study (20 evaluations)',amt:-200,flag:''}
    ],
    keys:[
     {id:'pf3d_key_7f2…a91c',name:'Studio read access',purpose:'Read-only API access for the PFStudio registry sync',scope:'read',when:'18 Nov 2026',expires:'18 May 2027',status:'Active',uses:132,lastUsed:'3 Dec 2026 08:12',user:'u1'},
     {id:'pf3d_key_3bd…77e0',name:'Batch conversion worker',purpose:'Write access for scripted batch conversion jobs',scope:'write',when:'29 Nov 2026',expires:'—',status:'Active',uses:17,lastUsed:'2 Dec 2026 17:22',user:'u1'},
     {id:'pf3d_key_9c1…04aa',name:'Release pipeline (old)',purpose:'Release signing for the retired build pipeline',scope:'release',when:'2 Nov 2026',expires:'2 Feb 2027',status:'Revoked',uses:48,lastUsed:'29 Nov 2026 10:44',user:'u2'}
    ]},
   devices:[
    {id:'d1',name:'Windows PC — build machine',user:'u1',type:'Desktop',act:'26 Nov 2026',last:'Today',status:'Active',approval:'Approved'},
    {id:'d2',name:'Android phone',user:'u1',type:'Mobile',act:'26 Nov 2026',last:'Today',status:'Active',approval:'Approved'},
    {id:'d3',name:'Workshop PC',user:'u5',type:'Desktop',act:'28 Nov 2026',last:'30 Nov 2026',status:'Active',approval:'Approved'},
    {id:'d4',name:'Demo laptop',user:'u4',type:'Laptop',act:'20 Nov 2026',last:'28 Nov 2026',status:'Active',approval:'Approved'},
    {id:'d5',name:'Retired laptop',user:'u1',type:'Laptop',act:'26 Nov 2026',last:'19 Nov 2026',status:'Deactivated',approval:'Approved'},
    {id:'d6',name:'Field tablet — site kit',user:'u5',type:'Tablet',act:'—',last:'—',status:'Pending',approval:'Pending'}
   ],
   sessions:[
    {id:'SES-8f2c',user:'u1',device:'Windows PC — build machine',started:'Today 09:12',last:'Active now',current:true,status:'Active'},
    {id:'SES-8e01',user:'u1',device:'Android phone',started:'Today 08:47',last:'Today 09:02',current:false,status:'Active'},
    {id:'SES-7bd4',user:'u2',device:'Workshop PC',started:'2 Dec 2026 17:40',last:'2 Dec 2026 18:05',current:false,status:'Active'},
    {id:'SES-77aa',user:'u4',device:'Demo laptop',started:'28 Nov 2026 11:15',last:'28 Nov 2026 11:52',current:false,status:'Revoked'}
   ],
   alerts:[
    {id:'AL-3',when:'3 Dec 2026 07:58',sev:'High',text:'Token burst flagged on the Demo Customer account — 212 generation requests in 10 minutes; auto-throttle applied at the modelled rate limit.',status:'Open'},
    {id:'AL-2',when:'2 Dec 2026 21:14',sev:'Medium',text:'Two failed owner access attempts at the sign-in check (owner key not recognised). Both attempts are in the audit trail.',status:'Open'},
    {id:'AL-1',when:'30 Nov 2026 16:40',sev:'Low',text:'Licence PF3D-····-····-3M8D (Demo Customer, personal) expires in under 90 days — 14 Feb 2027.',status:'Acknowledged'}
   ],
   policies:{concurrent:1, offlineGraceDays:7, sessionHours:12, ratePerMin:60, deviceLimit:3, requireMfaAdmins:true, tokenMonthLimit:20000},
   audit:[
    {t:'3 Dec 2026 09:12',who:'paulhesketh76@gmail.com',cat:'Sign-in',what:'Owner signed in (access check passed)'},
    {t:'3 Dec 2026 08:03',who:'system (model)',cat:'Security',what:'Token burst auto-throttled — Demo Customer, 212 generation requests in 10 min (alert AL-3)'},
    {t:'2 Dec 2026 21:14',who:'unknown',cat:'Security',what:'FAILED owner access attempt — owner key not recognised'},
    {t:'2 Dec 2026 17:22',who:'paulhesketh76@gmail.com',cat:'Token',what:'Token consumption recorded — PF3DOptimise study, 480 tokens'},
    {t:'1 Dec 2026 09:00',who:'system (model)',cat:'Token',what:'Monthly token grant applied — 20,000 tokens (Full Suite allowance)'},
    {t:'29 Nov 2026 10:02',who:'paulhesketh76@gmail.com',cat:'Entitlement',what:'Entitlement changed — Demo Customer: PF3DCNC set to not entitled'},
    {t:'28 Nov 2026 09:15',who:'priya.shah@3dprintforge.example',cat:'Seat',what:'Seat assigned — Tom Ellery to PF3D Studio — Full Suite (seat 4 of 6)'},
    {t:'28 Nov 2026 09:02',who:'paulhesketh76@gmail.com',cat:'Device',what:'Device activated — Workshop PC (Tom Ellery)'},
    {t:'27 Nov 2026 13:40',who:'paulhesketh76@gmail.com',cat:'Role',what:'Role changed — Priya Shah: standard user → seat manager'},
    {t:'26 Nov 2026 10:05',who:'paulhesketh76@gmail.com',cat:'Licence',what:'Licence activated — PF3D Studio — Full Suite, 6 seats, expires 1 Dec 2027'},
    {t:'26 Nov 2026 09:58',who:'paulhesketh76@gmail.com',cat:'Policy',what:'Policies set — concurrent use 1 session per seat · offline grace 7 days · rate limit 60 req/min'}
   ],
   auditTrimmed:0,
   dailyUse:[420,380,512,466,590,438,355,610,572,498,530,664,721,752],
   sel:{user:'u1',org:'org1',lic:'lic1',device:'d1',prodUser:'u1'},
   auditFilter:'All', auditQ:'', auditActor:'All', auditFrom:'', auditTo:'', licFilter:'All', tokFilter:'All', userRoleFilter:'All', searchQ:'', searchResults:null
  };
  customerApps().forEach(function(a){
    ['u1','u2','u3','u5'].forEach(function(u){ (c.ent[u]=c.ent[u]||{})[a.id]=true; });
    (c.ent.u4=c.ent.u4||{})[a.id]=['cnc','stress','manufacture'].indexOf(a.id)<0;
    (c.ent.u6=c.ent.u6||{})[a.id]=true;
  });
  ['u1','u2','u3','u5'].forEach(function(u){ c.featEnt[u]={ai:true,batch:true,offline:true,farm:true,api:true}; });
  c.featEnt.u4={ai:true,batch:false,offline:true,farm:false,api:false};
  c.featEnt.u6={ai:true,batch:true,offline:true,farm:true,api:true};
  return c;
}
function ctlSave(){ try{ localStorage.setItem(CTL_KEY, JSON.stringify(CTL)); }catch(e){} }
function ctlLoad(){
  try{ var raw=localStorage.getItem(CTL_KEY); if(raw){ var p=JSON.parse(raw); if(p && p.users && p.licences && p.tokens){ CTL=p; } } }catch(e){}
  if(!CTL){ CTL=ctlSeed(); ctlSave(); return; }
  /* backfill: apps added to the suite after this store was seeded default to entitled */
  CTL.users.forEach(function(u){ CTL.ent[u.id]=CTL.ent[u.id]||{}; CTL.featEnt[u.id]=CTL.featEnt[u.id]||{}; customerApps().forEach(function(a){ if(CTL.ent[u.id][a.id]==null) CTL.ent[u.id][a.id]=true; }); CTL_FEATURES.forEach(function(f){ if(CTL.featEnt[u.id][f.id]==null) CTL.featEnt[u.id][f.id]=true; }); });
  CTL.sel=CTL.sel||{user:'u1',org:'org1',lic:'lic1',device:'d1',prodUser:'u1'};
  /* backfill (v3.6): fields added as the console deepened — existing records keep everything they had */
  CTL.licences.forEach(function(l){ if(!l.history) l.history=[{t:'',what:'Licence record carried over from the earlier console — its earlier history is in the audit trail below'}]; if(l.holder===undefined) l.holder=null; });
  /* backfill (v4.8): seeded licences now store their full key — an older store still holds the masked form, which kept only the last four characters that the full key preserves */
  CTL.licences.forEach(function(l){ if(l.id==='lic1'&&String(l.key).indexOf('····')>=0) l.key='PF3D-K7M2-9X4P-7Q2X'; if(l.id==='lic2'&&String(l.key).indexOf('····')>=0) l.key='PF3D-Q8D3-5T6R-3M8D'; });
  CTL.tokens.keys.forEach(function(k){ if(k.name==null) k.name='API key — '+k.scope+' scope'; if(k.purpose==null) k.purpose='API key issued before purposes were recorded ('+k.scope+' scope)'; if(k.expires==null) k.expires='—'; if(k.uses==null) k.uses=0; if(k.lastUsed==null) k.lastUsed='—'; if(k.user==null) k.user='u1'; });
  CTL.devices.forEach(function(d){ if(d.approval==null) d.approval='Approved'; });
  if(!CTL.sessions) CTL.sessions=[{id:'SES-8f2c',user:'u1',device:'Windows PC — build machine',started:'Today 09:12',last:'Active now',current:true,status:'Active'},{id:'SES-8e01',user:'u1',device:'Android phone',started:'Today 08:47',last:'Today 09:02',current:false,status:'Active'}];
  if(CTL.policies && CTL.policies.tokenMonthLimit==null) CTL.policies.tokenMonthLimit=(CTL.tokens&&CTL.tokens.monthLimit)||20000;
  if(CTL.auditActor==null) CTL.auditActor='All'; if(CTL.auditFrom==null) CTL.auditFrom=''; if(CTL.auditTo==null) CTL.auditTo='';
  if(CTL.auditTrimmed==null) CTL.auditTrimmed=0;
  CTL.seats.forEach(function(s){ if(!s.history) s.history=[]; });
  if(CTL.licFilter==null) CTL.licFilter='All'; if(CTL.tokFilter==null) CTL.tokFilter='All';
}
ctlLoad();
function ctlUser(id){ for(var i=0;i<CTL.users.length;i++) if(CTL.users[i].id===id) return CTL.users[i]; return null; }
function ctlOrg(id){ for(var i=0;i<CTL.orgs.length;i++) if(CTL.orgs[i].id===id) return CTL.orgs[i]; return null; }
function ctlLic(id){ for(var i=0;i<CTL.licences.length;i++) if(CTL.licences[i].id===id) return CTL.licences[i]; return null; }
function ctlDev(id){ for(var i=0;i<CTL.devices.length;i++) if(CTL.devices[i].id===id) return CTL.devices[i]; return null; }
function ctlHolderName(l){ if(!l.holder) return 'Unassigned'; if(l.holderType==='organisation'){ var o=ctlOrg(l.holder); return o?o.name:'—'; } var u=ctlUser(l.holder); return u?u.name:'—'; }
/* ---- date helpers: console dates are stored as display strings ("1 Dec 2027") ---- */
var CTL_MON={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
function ctlParseD(s){ if(!s) return null; var m=String(s).match(/(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})/); if(!m) return null; return new Date(Number(m[3]), CTL_MON[m[2]], Number(m[1])); }
function ctlFmtD(d){ var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return d.getDate()+' '+M[d.getMonth()]+' '+d.getFullYear(); }
function ctlISOToDisp(iso){ if(!iso) return ''; var p=iso.split('-'); if(p.length!==3) return ''; var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return Number(p[2])+' '+M[Number(p[1])-1]+' '+p[0]; }
function ctlDispToISO(disp){ var d=ctlParseD(disp); if(!d) return ''; function z(n){ return ('0'+n).slice(-2); } return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
/* effective licence status: an "Active" licence past its expiry date reads as Expired */
function ctlLicStatus(l){ if(l.status==='Active'){ var d=ctlParseD(l.expires); var today=new Date(); today.setHours(0,0,0,0); if(d && d<today) return 'Expired'; } return l.status; }
function ctlTokStatus(k){ if(k.status==='Active'){ var d=ctlParseD(k.expires); var today=new Date(); today.setHours(0,0,0,0); if(d && d<today) return 'Expired'; } return k.status; }
function ctlLicHist(l, what){ l.history=l.history||[]; l.history.unshift({t:ctlNow(), what:what}); }
function ctlGenKeyRaw(){ var cs='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; function g(){ var s=''; for(var i=0;i<4;i++) s+=cs.charAt(Math.floor(Math.random()*cs.length)); return s; } return 'PF3D-'+g()+'-'+g()+'-'+g(); }
function ctlMaskKey(raw){ var p=String(raw).split('-'); return p.length===4? 'PF3D-····-····-'+p[3] : raw; }
function ctlSeatsUsed(licId){ return CTL.seats.filter(function(s){ return s.lic===licId && s.user; }).length; }
function ctlAudit(cat, what, who){
  CTL.audit.unshift({t:ctlNow(), who:who||'paulhesketh76@gmail.com', cat:cat, what:what});
  if(CTL.audit.length>240){ CTL.auditTrimmed=(CTL.auditTrimmed||0)+(CTL.audit.length-240); CTL.audit.length=240; }
  ctlSave();
}

/* ---- licence-gated entitlement (F1): a user's licences are the gate ---- */
function ctlUserHasActiveLicence(uid){
  var u=ctlUser(uid); if(!u) return false;
  var ok=false;
  CTL.licences.forEach(function(l){
    var mine=(l.holderType==='user'&&l.holder===uid)||(l.holderType==='organisation'&&u.org&&l.holder===u.org);
    if(mine && ctlLicStatus(l)==='Active') ok=true;
  });
  return ok;
}
function ctlLicenceBlockReason(){
  var u=ctlUser('u1'); if(!u) return null;
  var worst=null;
  CTL.licences.forEach(function(l){
    var mine=(l.holderType==='user'&&l.holder==='u1')||(l.holderType==='organisation'&&u.org&&l.holder===u.org);
    if(!mine) return;
    var st=ctlLicStatus(l);
    if(st!=='Active' && !worst) worst={product:l.product, status:st};
  });
  return worst;
}
/* ---- live alerts (F3): generated by real events, deduped on key ---- */
function ctlNextAlertId(){ var n=0; CTL.alerts.forEach(function(a){ var m=String(a.id||'').match(/AL-(\d+)/); if(m&&Number(m[1])>n) n=Number(m[1]); }); return 'AL-'+(n+1); }
function ctlRaiseAlert(sev, text, key){
  var dup=null; CTL.alerts.forEach(function(a){ if(key && a.key===key) dup=a; });
  if(dup) return dup;
  var a={id:ctlNextAlertId(), when:ctlNow(), sev:sev, text:text, status:'Open'};
  if(key) a.key=key;
  CTL.alerts.unshift(a); ctlSave(); return a;
}
function ctlEvalLicenceAlerts(){
  var today=new Date(); today.setHours(0,0,0,0);
  CTL.licences.forEach(function(l){
    var d=ctlParseD(l.expires); if(!d) return;
    var days=Math.round((d-today)/86400000);
    if(days<=90 && days>=0){
      /* A seeded alert whose text already names this licence's masked key
         covers it — do not raise a duplicate for the same licence. */
      var suf=String(l.key).slice(-4);
      var covered=CTL.alerts.some(function(a){ return a.text && a.text.indexOf(suf)>=0; });
      if(!covered) ctlRaiseAlert('Low', 'Licence '+ctlMaskKey(l.key)+' ('+ctlHolderName(l)+', '+l.product+') expires in '+days+' day'+(days===1?'':'s')+' — '+ctlFmtD(d)+'.', 'lic-expiry:'+l.id);
    }
  });
}
function ctlEvalTokenAlerts(){
  var T=CTL.tokens;
  if(T.balance<=T.monthLimit*0.1) ctlRaiseAlert('Medium', 'Token balance low — '+T.balance.toLocaleString()+' of '+T.monthLimit.toLocaleString()+' monthly tokens remain.', 'token-low');
}
/* ---- shared token consumption (F4): balance, monthUsed, ledger, key ---- */
function ctlConsumeTokens(app, amt, why, keyId){
  amt=Math.round(amt);
  if(!amt||amt<1) return false;
  if(amt>CTL.tokens.balance){ toast('Not enough tokens — balance is '+CTL.tokens.balance.toLocaleString()+'.'); return false; }
  CTL.tokens.balance-=amt; CTL.tokens.monthUsed+=amt;
  CTL.tokens.ledger.unshift({id:ctlNextTx(), when:ctlNow(), user:'u1', app:app, action:why, amt:-amt, flag:''});
  var note='';
  if(keyId){ var k=null; CTL.tokens.keys.forEach(function(x){ if(x.id===keyId) k=x; }); if(k){ k.uses=(k.uses||0)+1; k.lastUsed=ctlNow(); note=' — run under token '+k.id+' (use #'+k.uses+' on its counter)'; } }
  ctlAudit('Token','Token consumption recorded — '+app+': '+why+', '+amt.toLocaleString()+' tokens'+note);
  ctlEvalTokenAlerts();
  ctlSave();
  return true;
}
function ctlDefaultKeyFor(uid){
  var found=null;
  CTL.tokens.keys.forEach(function(k){ if(!found && k.user===uid && ctlTokStatus(k)==='Active') found=k; });
  return found;
}
/* ---- organisation management (F5) ---- */
function ctlOrgForm(id){
  var o=id?ctlOrg(id):null;
  modal('<h2>'+(o?'Edit organisation':'Add organisation')+'</h2><p class="small mut">Organisations hold licences and seat pools. Members inherit the organisation\u2019s product entitlements unless a per-user override says otherwise.</p>'+
  '<div class="field"><label>Organisation name</label><input id="ogName" value="'+esc(o?o.name:'')+'"></div>'+
  '<div class="field"><label>Plan</label><select id="ogPlan">'+['PF3D Studio — Full Suite','PF3D Studio — Full Suite (personal)','PF3D Motorsport — Full Suite'].map(function(p){ return '<option'+((o?o.plan:'PF3D Studio — Full Suite')===p?' selected':'')+'>'+p+'</option>'; }).join('')+'</select></div>'+
  '<div class="field"><label>Contact email</label><input id="ogContact" value="'+esc(o?o.contact:'')+'"></div>'+
  '<div class="field"><label>Status</label><select id="ogStatus"><option'+((!o||o.status==='Active')?' selected':'')+'>Active</option><option'+(o&&o.status==='Suspended'?' selected':'')+'>Suspended</option></select></div>'+
  '<div id="ogErr" class="small bad"></div>'+
  '<div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlOrgSave('+(o?('\''+o.id+'\''):'null')+')">Save organisation</button></div>');
}
function ctlOrgSave(id){
  var name=document.getElementById('ogName').value.trim(), plan=document.getElementById('ogPlan').value, contact=document.getElementById('ogContact').value.trim(), status=document.getElementById('ogStatus').value;
  if(!name){ document.getElementById('ogErr').textContent='An organisation name is required.'; return; }
  if(id){ var o=ctlOrg(id); if(!o) return; var old=o.name; o.name=name; o.plan=plan; o.contact=contact; o.status=status; ctlAudit('Organisation','Organisation updated — "'+old+'" → "'+name+'" ('+plan+', '+contact+')'); }
  else { var d=new Date(), M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var nid='org'+Date.now().toString(36);
    CTL.orgs.push({id:nid, name:name, plan:plan, contact:contact, since:M[d.getMonth()]+' '+d.getFullYear(), status:status});
    ctlAudit('Organisation','Organisation added — "'+name+'" ('+plan+', '+contact+')'); }
  ctlSave(); closeModal(); toast('Organisation saved.'); render();
}
/* ---- real sessions (F6) ---- */
function ctlDeviceLabelForThisBrowser(){
  var ua=(typeof navigator!=='undefined'&&navigator.userAgent)||'';
  if(/Android/i.test(ua)) return 'Android phone';
  if(/iPhone/i.test(ua)) return 'iPhone';
  if(/iPad/i.test(ua)) return 'iPad';
  if(/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if(/Windows/i.test(ua)) return 'Windows PC';
  return 'This browser';
}
function ctlPlatformToken(){
  var ua=(typeof navigator!=='undefined'&&navigator.userAgent)||'';
  if(/Android/i.test(ua)) return 'Android';
  if(/iPhone|iPad/i.test(ua)) return 'iOS';
  if(/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if(/Windows/i.test(ua)) return 'Windows';
  return '';
}
function ctlDeviceTouch(uid, label){
  var tok=ctlPlatformToken(); if(!tok) return;
  var found=null;
  CTL.devices.forEach(function(d){ if(d.user===uid && d.name.indexOf(tok)>=0) found=d; });
  if(found){ found.last='Today'; ctlSave(); }
}
function ctlRecordSession(user){
  if(!user || !user.email) return null;
  var uid=user.email.toLowerCase()===FB_OWNER_EMAIL?'u1':((CTL.users.filter(function(u){ return u.email===user.email; })[0]||{}).id||user.email);
  var label=ctlDeviceLabelForThisBrowser();
  var hours=CTL.policies.sessionHours||12, now=Date.now();
  var reuse=null;
  CTL.sessions.forEach(function(s){
    if(s.user===uid && s.device===label && s.status==='Active' && s.startedISO && (now-new Date(s.startedISO).getTime())<hours*3600*1000) reuse=s;
  });
  if(reuse){ reuse.last='Active now'; reuse.current=true; ctlDeviceTouch(uid, label); ctlEvalSessions(); ctlSave(); return reuse; }
  var ns={id:'SES-'+Math.random().toString(16).slice(2,6), user:uid, device:label, started:ctlNow(), last:'Active now', current:true, status:'Active', startedISO:new Date().toISOString()};
  CTL.sessions.forEach(function(s){ if(s.user===uid) s.current=false; });
  CTL.sessions.unshift(ns);
  ctlDeviceTouch(uid, label);
  ctlEvalSessions();
  ctlSave();
  return ns;
}
function ctlEvalSessions(){
  var hours=CTL.policies.sessionHours||12, now=Date.now();
  CTL.sessions.forEach(function(s){
    if(s.status==='Active' && s.startedISO && (now-new Date(s.startedISO).getTime())>hours*3600*1000){ s.status='Expired'; s.current=false; }
  });
  var perUser={};
  CTL.sessions.forEach(function(s){ if(s.status==='Active'){ perUser[s.user]=(perUser[s.user]||0)+1; } });
  Object.keys(perUser).forEach(function(uid){
    var seats=CTL.seats.filter(function(x){ return x.user===uid; }).length;
    var allowed=Math.max(1, seats*(CTL.policies.concurrent||1));
    if(perUser[uid]>allowed){
      var u=ctlUser(uid);
      ctlRaiseAlert('Medium', 'Concurrent sessions above policy — '+(u?u.name:uid)+' has '+perUser[uid]+' active sessions against '+allowed+' allowed ('+seats+' seat(s) × '+CTL.policies.concurrent+' per seat). Sessions are recorded, not refused, in this local model.', 'concurrent:'+uid);
    }
  });
  ctlSave();
}
/* ---- wider CSV exports (F9) ---- */
function ctlCsvDownload(name, rows){
  function cell(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; }
  download(name, rows.map(function(r){ return r.map(cell).join(','); }).join('\n'), 'text/csv');
}
function ctlUsersCsv(){
  ctlCsvDownload('pf3d-control-users.csv', [['Name','Email','Role','Organisation','Status','Last seen']].concat(CTL.users.map(function(u){ return [u.name,u.email,CTL_ROLES[u.role]||u.role,(u.org?(ctlOrg(u.org)||{}).name||'—':'Personal'),u.status,u.last]; })));
  ctlAudit('Audit','Users exported to CSV — '+CTL.users.length+' users'); toast('Users CSV downloaded — '+CTL.users.length+' users.');
}
function ctlLicencesCsv(){
  ctlCsvDownload('pf3d-control-licences.csv', [['Product','Holder','Key','Seats used','Seats','Expires','Status']].concat(CTL.licences.map(function(l){ return [l.product,ctlHolderName(l),ctlMaskKey(l.key),ctlSeatsUsed(l.id),l.seats,l.expires,ctlLicStatus(l)]; })));
  ctlAudit('Audit','Licences exported to CSV — '+CTL.licences.length+' licences'); toast('Licences CSV downloaded — '+CTL.licences.length+' licences.');
}
function ctlLedgerCsv(){
  ctlCsvDownload('pf3d-control-token-ledger.csv', [['Ref','When','User','App','Action','Tokens']].concat(CTL.tokens.ledger.map(function(e){ var eu=ctlUser(e.user); return [e.id,e.when,eu?eu.name:e.user,e.app,e.action,e.amt]; })));
  ctlAudit('Audit','Token ledger exported to CSV — '+CTL.tokens.ledger.length+' entries'); toast('Token ledger CSV downloaded — '+CTL.tokens.ledger.length+' entries.');
}
function ctlKeysCsv(){
  ctlCsvDownload('pf3d-control-tokens.csv', [['Token','Purpose','Holder','Scope','Issued','Expires','Uses','Last used','Status']].concat(CTL.tokens.keys.map(function(k){ var ku=ctlUser(k.user); return [k.id,k.purpose||k.name||'',ku?ku.name:'—',k.scope,k.when,k.expires||'—',k.uses||0,k.lastUsed||'—',ctlTokStatus(k)]; })));
  ctlAudit('Audit','Issued tokens exported to CSV — '+CTL.tokens.keys.length+' tokens'); toast('Tokens CSV downloaded — '+CTL.tokens.keys.length+' tokens.');
}

/* ---- the suite-wide entitlement read: PFStudio and every app call this ---- */
function appEntitled(appId){
  if(appId==='studio'||appId==='platform'||appId==='control') return true;
  try{
    var u=ctlUser('u1'); if(!u) return true;
    if(u.status!=='Active') return false;
    if(!ctlUserHasActiveLicence('u1')) return false;
    if(!CTL.ent.u1) return true;
    return CTL.ent.u1[appId]!==false;
  }catch(e){ return true; }
}
function featEntitled(f){ try{ var u=ctlUser('u1'); if(!u||u.status!=='Active') return false; return !!(CTL.featEnt.u1 && CTL.featEnt.u1[f]); }catch(e){ return true; } }
function ctlEntitledCount(uid){ var n=0; customerApps().forEach(function(a){ if(CTL.ent[uid] && CTL.ent[uid][a.id]) n++; }); return n; }
/* ---- confirmation gate for sensitive actions ---- */
var ctlPending=null;
function ctlConfirm(title, body, okLabel, fn){ ctlPending=fn; modal('<h2>'+title+'</h2><p class="small">'+body+'</p><p class="tiny mut">This action is written to the audit trail.</p><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlDoConfirm()">'+okLabel+'</button></div>'); }
function ctlDoConfirm(){ var f=ctlPending; ctlPending=null; closeModal(); if(f) f(); }
/* ---- shared chrome: honesty banner, global status, search ---- */
function ctlHead(){
  var open=CTL.alerts.filter(function(a){return a.status==='Open';}).length;
  var seatsUsed=CTL.seats.filter(function(s){return s.user;}).length;
  return '<div class="note" style="margin-bottom:12px"><b>Console data is a local model — read this first.</b> Sign-in is real: Google via Firebase Authentication, and only the owner account unlocks this console. But everything the console administers — licences, tokens, seats, devices — is still held in local storage on this device. There is <b>no server-side licensing or token service</b> behind it yet: the production entitlement authority, MFA, signed offline licences and atomic token accounting are not built, so these screens model decisions rather than enforce them, and no passwords are stored. Licence keys are stored in full in this owner-only console and are revealed only after a one-time code verifies — sent by text by default, or by email as a backup if the text does not arrive; API tokens stay masked (a full token is shown once, at issue, and never stored in plain text).</div>'+
  '<div class="row" style="margin-bottom:12px"><span class="chip st-Tested">Owner session · '+esc((typeof FB!=='undefined'&&FB.user&&FB.user.email)?FB.user.email:'Paul Hesketh')+' · Google sign-in</span><span class="chip">Licences active: '+CTL.licences.filter(function(l){return l.status==='Active';}).length+' of '+CTL.licences.length+'</span><span class="chip">Seats: '+seatsUsed+' assigned</span><span class="chip">Token balance: '+CTL.tokens.balance.toLocaleString()+'</span>'+(open?'<span class="chip" style="border-color:var(--bad);color:var(--bad)">'+open+' open security alert'+(open>1?'s':'')+'</span>':'<span class="chip st-Tested">No open alerts</span>')+'<span style="flex:1"></span><input id="ctlQ" type="search" placeholder="Search users, organisations, devices, licences…" value="'+esc(CTL.searchQ||'')+'" style="min-width:230px;flex:0 1 320px" onkeydown="if(event.key===\'Enter\')ctlSearch()"><button class="primary small" onclick="ctlSearch()">Search</button></div>';
}
function ctlSearch(){
  var el=document.getElementById('ctlQ'); var q=(el?el.value:CTL.searchQ||'').trim().toLowerCase(); CTL.searchQ=q;
  if(!q){ CTL.searchResults=null; render(); return; }
  var res=[];
  CTL.users.forEach(function(u){ if((u.name+' '+u.email+' '+CTL_ROLES[u.role]).toLowerCase().indexOf(q)>=0) res.push({kind:'User',id:u.id,label:u.name+' — '+u.email}); });
  CTL.orgs.forEach(function(o){ if(o.name.toLowerCase().indexOf(q)>=0) res.push({kind:'Organisation',id:o.id,label:o.name+' — '+o.plan}); });
  CTL.devices.forEach(function(d){ if((d.name+' '+d.type).toLowerCase().indexOf(q)>=0) res.push({kind:'Device',id:d.id,label:d.name+' — '+d.status}); });
  CTL.licences.forEach(function(l){ if((l.product+' '+ctlMaskKey(l.key)).toLowerCase().indexOf(q)>=0) res.push({kind:'Licence',id:l.id,label:l.product+' — '+ctlHolderName(l)}); });
  CTL.searchResults=res; ctlSave(); S.step.control='search'; render();
}
function ctlBarChart(vals, labels, color){
  var max=1; vals.forEach(function(v){ if(v>max) max=v; });
  var W=560,H=150,bw=W/vals.length;
  var bars=vals.map(function(v,i){ var h=Math.round((H-28)*v/max); return '<rect x="'+(i*bw+5)+'" y="'+(H-20-h)+'" width="'+(bw-10)+'" height="'+h+'" rx="3" fill="'+(color||'#ff7a1a')+'"><title>'+labels[i]+': '+v+'</title></rect><text x="'+(i*bw+bw/2)+'" y="'+(H-6)+'" fill="#8a919c" font-size="9.5" text-anchor="middle">'+labels[i]+'</text><text x="'+(i*bw+bw/2)+'" y="'+(H-24-h)+'" fill="#cfd4da" font-size="9.5" text-anchor="middle">'+v+'</text>'; }).join('');
  return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block" role="img" aria-label="Bar chart">'+bars+'</svg>';
}
function ctlStatusChip(st){ return st==='Active'?'<span class="ok">Active</span>':(st==='Disabled'||st==='Deactivated'||st==='Revoked'||st==='Suspended'||st==='Expired'?'<span class="bad">'+st+'</span>':'<span class="warn">'+esc(st)+'</span>'); }

/* ================= the console ================= */
RENDER.control=function(app){
  if(!S.owner){ if(typeof FB!=='undefined' && FB.user && FB.user.email && typeof ctlRaiseAlert==='function') ctlRaiseAlert('Medium', 'Owner access attempt by a non-owner account — '+FB.user.email+' opened PF3DControl and was refused at the owner gate.', 'owner-gate:'+FB.user.email); return '<div class="wrap"><div class="note">PF3DControl is owner-only. Sign in with the owner Google account from the account menu to unlock it.</div></div>'; }
  if(typeof ctlEvalLicenceAlerts==='function') ctlEvalLicenceAlerts();
  if(typeof ctlEvalTokenAlerts==='function') ctlEvalTokenAlerts();
  if(typeof ctlEvalSessions==='function') ctlEvalSessions();
  var step=S.step.control;
  var openAlerts=CTL.alerts.filter(function(a){return a.status==='Open';}).length;
  var rail=[
   {title:'PF3DControl · owner',items:[
    {id:'dashboard',label:'Dashboard'},
    {id:'users',label:'Users',n:CTL.users.length},
    {id:'orgs',label:'Organisations',n:CTL.orgs.length},
    {id:'roles',label:'Roles'},
    {id:'products',label:'Products & entitlements'},
    {id:'licences',label:'Licences',n:CTL.licences.length},
    {id:'tokens',label:'Tokens'},
    {id:'seats',label:'Seats'},
    {id:'devices',label:'Devices',n:CTL.devices.filter(function(d){return d.status==='Active';}).length},
    {id:'security',label:'Security',n:openAlerts||''},
    {id:'audit',label:'Audit',n:CTL.audit.length},
    {id:'policies',label:'Policies'}]},
   {title:'Self-service',items:[{id:'self',label:'My account (Paul)'}]}
  ];
  var sec=ctlSection(step);
  var center=ctlHead()+sec.center, insp=sec.insp;
  return wsFrame(app, rail, center, insp);
};
/* ---- Control section bodies (v4.9): one step's centre + inspector, shared by
   its route. Collapse-back: a section opened from a dashboard card carries a
   collapse chevron in its header that returns to the dashboard. ---- */
function ctlSection(step){
  var center='', insp='';
  var H=function(t){ if(CTL.dashOpen===step) return '<h2 class="ctl-collapse" tabindex="0" role="button" aria-label="Collapse back to dashboard" title="Back to dashboard" onclick="ctlCollapseBack()" onkeydown="ctlCollapseKey(event)" style="font-size:17px;margin-bottom:8px"><span class="card-go">⌃</span> '+t+' <span class="tiny mut">— tap to return to dashboard</span></h2>'; return '<h2 style="font-size:17px;margin-bottom:8px">'+t+'</h2>'; };
  var openAlerts=CTL.alerts.filter(function(a){return a.status==='Open';}).length;

  if(step==='search'){
    var res=CTL.searchResults||[];
    center+=H('Search — “'+esc(CTL.searchQ)+'”')+(res.length? '<table><thead><tr><th>Type</th><th>Match</th><th></th></tr></thead><tbody>'+res.map(function(r,i){ return '<tr class="clickable" onclick="ctlGoResult('+i+')"><td>'+r.kind+'</td><td>'+esc(r.label)+'</td><td><button class="small" onclick="event.stopPropagation();ctlGoResult('+i+')">Open</button><span class="row-go">›</span></td></tr>'; }).join('')+'</tbody></table>' : '<p class="mut">No users, organisations, devices or licences match. Try a name, an email or part of a licence key.</p>');
    insp=inspSection('Search scope','<p class="small mut">Search covers console records only — users, organisations, devices and licences. Project and asset search lives in PF3DStudio and PFVault.</p>');
  }
  else if(step==='users'){
    center+=H('Users')+'<p class="small mut" style="margin-top:0">Account lifecycle: add, edit, suspend, disable and reinstate. Suspending or disabling a user ends their entitlement immediately — every app checks this state and shows them an explanation, never a dead end — and both are confirmed and audited. Select a user to open their detail drawer: licences, seats, tokens and devices in one place. Sample accounts are marked; only Paul\u2019s is real.</p>'+
    '<div class="row" style="margin-bottom:10px"><span class="small mut">Role</span>'+['All'].concat(Object.keys(CTL_ROLES)).map(function(r){ return '<button class="small'+((CTL.userRoleFilter||'All')===r?' primary':'')+'" onclick="CTL.userRoleFilter=\''+r+'\';ctlSave();render()">'+(r==='All'?'All roles':CTL_ROLES[r])+'</button>'; }).join('')+'</div>'+
    '<div style="overflow:auto"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Organisation</th><th>Status</th><th>Last seen</th></tr></thead><tbody>'+
    CTL.users.filter(function(u){ return (CTL.userRoleFilter||'All')==='All'||u.role===CTL.userRoleFilter; }).map(function(u){ return '<tr class="'+(CTL.sel.user===u.id?'sel':'')+' clickable" onclick="CTL.sel.user=\''+u.id+'\';ctlSave();render()"><td><b>'+esc(u.name)+'</b>'+(u.sample?' <span class="chip">sample</span>':'')+'</td><td class="mono">'+esc(u.email)+'</td><td>'+CTL_ROLES[u.role]+'</td><td>'+(u.org?(ctlOrg(u.org)||{}).name||'—':'Personal')+'</td><td>'+ctlStatusChip(u.status)+'</td><td class="mono">'+esc(u.last)+'<span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table></div><div class="row" style="margin-top:10px"><button class="primary" onclick="ctlUserForm(null)">Add user</button><button onclick="ctlUsersCsv()">Export users CSV</button></div>';
    var u=ctlUser(CTL.sel.user)||CTL.users[0];
    insp=inspSection('Selected user', kv([['Name',esc(u.name)],['Email',esc(u.email)],['Role',CTL_ROLES[u.role]],['Status',u.status],['Organisation',u.org?(ctlOrg(u.org)||{}).name||'—':'Personal'],['MFA (modelled)',u.mfa?'On':'Off'],['Entitled apps',ctlEntitledCount(u.id)+' of '+customerApps().length],['Devices',CTL.devices.filter(function(d){return d.user===u.id;}).length],['Seat',CTL.seats.some(function(s){return s.user===u.id;})?'Assigned':'None']]))+
    '<div class="row" style="margin-top:8px"><button class="small" onclick="ctlUserForm(\''+u.id+'\')">Edit</button>'+(u.id!=='u1'?(u.status==='Disabled'?'<button class="small" onclick="ctlUserEnable(\''+u.id+'\')">Re-enable</button>':'<button class="small" onclick="ctlUserDisable(\''+u.id+'\')">Disable</button>'):'')+'</div>'+
    inspSection('Role','<div class="field"><label>Change role</label><select id="cuRoleSel">'+Object.keys(CTL_ROLES).map(function(r){ return '<option value="'+r+'"'+(u.role===r?' selected':'')+'>'+CTL_ROLES[r]+'</option>'; }).join('')+'</select></div><button class="small" onclick="ctlRoleChange(\''+u.id+'\')">Apply role change</button><p class="tiny mut" style="margin-top:6px">Role changes are confirmed and written to the audit trail.</p>');
    center+=ctlUserDrawer(u);
  }
  else if(step==='orgs'){
    center+=H('Organisations & teams')+'<p class="small mut" style="margin-top:0">Organisations hold licences and seat pools; their members inherit the organisation\u2019s product entitlements unless a per-user override says otherwise.</p>'+
    CTL.orgs.map(function(o){ var members=CTL.users.filter(function(x){return x.org===o.id;}); return '<div class="card menucard clickable" style="margin-bottom:12px" tabindex="0" onclick="ctlOrgDetail(\''+o.id+'\')" onkeydown="ctlOrgKey(event,\''+o.id+'\')"><div class="spread"><h3 style="margin:0">'+esc(o.name)+'<span class="card-go">›</span></h3><span class="row">'+ctlStatusChip(o.status)+'<button class="small" onclick="event.stopPropagation();ctlOrgForm(\''+o.id+'\')">Edit</button></span></div><dl class="kv" style="margin-top:8px;max-width:560px"><dt>Plan</dt><dd style="font-family:var(--sans);text-align:left">'+esc(o.plan)+'</dd><dt>Contact</dt><dd>'+esc(o.contact)+'</dd><dt>Customer since</dt><dd>'+esc(o.since)+'</dd><dt>Members</dt><dd>'+members.length+'</dd></dl><h4 style="font-size:12.5px;margin:12px 0 6px">Members</h4><table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Seat</th></tr></thead><tbody>'+members.map(function(m){ return '<tr class="clickable" onclick="event.stopPropagation();ctlUserGo(\''+m.id+'\')"><td><b>'+esc(m.name)+'</b></td><td>'+CTL_ROLES[m.role]+'</td><td>'+ctlStatusChip(m.status)+'</td><td>'+(CTL.seats.some(function(s){return s.user===m.id;})?'Assigned':'—')+'<span class="row-go">›</span></td></tr>'; }).join('')+'</tbody></table></div>'; }).join('')+
    '<div class="row" style="margin-top:10px"><button class="primary" onclick="ctlOrgForm(null)">Add organisation</button></div>'+
    '<div class="card menucard"><h3>Personal licence holders</h3><p class="small mut">Users without an organisation hold personal licences directly.</p><table><tbody>'+CTL.users.filter(function(x){return !x.org;}).map(function(m){ return '<tr class="clickable" onclick="event.stopPropagation();ctlUserGo(\''+m.id+'\')"><td><b>'+esc(m.name)+'</b></td><td class="mono">'+esc(m.email)+'</td><td>'+ctlStatusChip(m.status)+'<span class="row-go">›</span></td></tr>'; }).join('')+'</tbody></table></div>';
    insp=inspSection('Seat pools','<p class="small mut">Organisation licences pool their seats: any member can be assigned any free seat in the pool, and the Seats section enforces the pool size. Concurrent use is limited by policy (currently '+CTL.policies.concurrent+' session per seat).</p>')+inspSection('Teams','<p class="small mut">Teams are modelled as role groups inside the organisation — owner, administrators, seat managers and standard users (see Roles). A production service adds per-team project scoping here.</p>');
  }
  else if(step==='roles'){
    var caps=CTL_ROLE_CAPS;
    center+=H('Roles & access')+'<p class="small mut" style="margin-top:0">Four roles. A user\u2019s role decides what they can administer; their licence decides which apps they can use. The owner role exists once — Paul.</p>'+
    '<div style="overflow:auto"><table><thead><tr><th>Capability</th>'+Object.keys(CTL_ROLES).map(function(r){return '<th>'+CTL_ROLES[r]+'</th>';}).join('')+'</tr></thead><tbody>'+
    caps.map(function(c,ci){ return '<tr class="clickable" onclick="ctlRoleCapDetail('+ci+')"><td>'+c[0]+' <span class="row-go">›</span></td>'+Object.keys(CTL_ROLES).map(function(r){ return '<td>'+(c.indexOf(r)>=0?'<span class="ok">Yes</span>':'<span class="mut">—</span>')+'</td>'; }).join('')+'</tr>'; }).join('')+
    '</tbody></table></div><h3 style="font-size:14px;margin:16px 0 6px">Who holds what</h3><table><thead><tr><th>Role</th><th>Users</th></tr></thead><tbody>'+
    Object.keys(CTL_ROLES).map(function(r){ var us=CTL.users.filter(function(x){return x.role===r;}); return '<tr class="clickable" onclick="ctlRoleDetail(\''+r+'\')"><td><b>'+CTL_ROLES[r]+'</b> <span class="row-go">›</span></td><td>'+(us.length?us.map(function(x){return esc(x.name)+(x.status!=='Active'?' ('+x.status.toLowerCase()+')':'');}).join(', '):'<span class="mut">none</span>')+'</td></tr>'; }).join('')+'</tbody></table>';
    insp=inspSection('Enforcement note','<p class="small mut">In this local model the console is only reachable inside an owner session, so role enforcement for the other roles is shown as policy, not enforced against a server. Entitlement enforcement (which apps a user can open) <b>is</b> live — see Products.</p>');
  }
  else if(step==='products'){
    var pu=ctlUser(CTL.sel.prodUser)||CTL.users[0];
    center+=H('Products & entitlement matrix')+'<p class="small mut" style="margin-top:0">This matrix is the suite\u2019s single source of truth. PFStudio\u2019s registry and every app read it live: switch an app off for the signed-in user (Paul) and it becomes unavailable across the suite, with an explanation — never a dead end. Changes are audited.</p>'+
    '<div class="row" style="margin-bottom:10px"><span class="small mut">Entitlements for</span><select onchange="CTL.sel.prodUser=this.value;ctlSave();render()">'+CTL.users.map(function(x){ return '<option value="'+x.id+'"'+(pu.id===x.id?' selected':'')+'>'+esc(x.name)+' ('+CTL_ROLES[x.role]+')'+(x.id==='u1'?' — signed in':'')+'</option>'; }).join('')+'</select>'+(pu.status!=='Active'?'<span class="chip" style="border-color:var(--bad);color:var(--bad)">Account '+pu.status.toLowerCase()+' — nothing is available to this user</span>':'')+'</div>'+
    '<div style="overflow:auto"><table><thead><tr><th>Application</th><th>Suite</th><th>Entitled</th><th></th></tr></thead><tbody>'+
    customerApps().map(function(a){ var on=!!(CTL.ent[pu.id]&&CTL.ent[pu.id][a.id]); return '<tr class="clickable" onclick="ctlProductDetail(\''+a.id+'\',\''+pu.id+'\')"><td><b>'+a.name+'</b></td><td>PF3D Studio</td><td>'+(on?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>')+'</td><td><button class="small" onclick="event.stopPropagation();ctlEntToggle(\''+pu.id+'\',\''+a.id+'\')">'+(on?'Switch off':'Switch on')+'</button><span class="row-go">›</span></td></tr>'; }).join('')+
    '<tr class="clickable" onclick="ctlMotorsportDetail()"><td><b>PF3D Motorsport apps</b></td><td>PF3D Motorsport</td><td colspan="2"><span class="warn">Covered by licence “PF3D Motorsport — Full Suite” — the Motorsport suite is not part of this build, so its apps have no screens here; entitlement is held at product level until the suite ships.</span> <span class="row-go">›</span></td></tr>'+
    '</tbody></table></div>'+
    '<h3 style="font-size:14px;margin:16px 0 6px">Feature entitlements — '+esc(pu.name)+'</h3><table><thead><tr><th>Feature</th><th>Entitled</th><th></th></tr></thead><tbody>'+
    CTL_FEATURES.map(function(f){ var on=!!(CTL.featEnt[pu.id]&&CTL.featEnt[pu.id][f.id]); return '<tr class="clickable" onclick="ctlFeatureDetail(\''+f.id+'\',\''+pu.id+'\')"><td>'+f.label+'</td><td>'+(on?'<span class="ok">Entitled</span>':'<span class="bad">Not entitled</span>')+'</td><td><button class="small" onclick="event.stopPropagation();ctlFeatToggle(\''+pu.id+'\',\''+f.id+'\')">'+(on?'Switch off':'Switch on')+'</button><span class="row-go">›</span></td></tr>'; }).join('')+'</tbody></table>';
    insp=inspSection('How apps consume this','<p class="small mut">Every app calls the same entitlement check when it opens and shows its state on its launcher card and in PFStudio\u2019s registry. An app the signed-in user is not entitled to opens an explanation page naming the licence that includes it. There is no second licence database anywhere in the suite.</p>')+inspSection('Signed-in user','<p class="small">Paul currently has <b>'+ctlEntitledCount('u1')+' of '+customerApps().length+'</b> apps entitled. Switch one off above (with “Entitlements for” set to Paul) and try opening it from the launcher.</p>');
  }
  else if(step==='licences'){
    var lf=CTL.licFilter||'All';
    var licList=CTL.licences.filter(function(x){ if(lf==='All') return true; if(lf==='Unassigned') return !x.holder; return ctlLicStatus(x)===lf; });
    var l=ctlLic(CTL.sel.lic)||CTL.licences[0];
    var lst=ctlLicStatus(l);
    center+=H('Licences')+'<p class="small mut" style="margin-top:0">Full licence lifecycle: generate, assign, activate, deactivate, revoke. Keys are generated in PF3D-XXXX-XXXX-XXXX format and stored in full in this owner-only console. The full key is shown masked here; it is revealed only after a one-time code verifies — sent by text by default, or by email as a backup if the text does not arrive. Codes are short-lived, single-use and rate-limited. Every action below writes an audit entry and appears in the licence\u2019s own history.</p>'+
    '<div class="row" style="margin-bottom:10px">'+['All','Active','Expired','Revoked','Suspended','Unassigned'].map(function(f){ return '<button class="small'+(lf===f?' primary':'')+'" onclick="CTL.licFilter=\''+f+'\';ctlSave();render()">'+f+'</button>'; }).join('')+'<span style="flex:1"></span><button class="small" onclick="ctlLicencesCsv()">Export licences CSV</button><button class="primary small" onclick="ctlLicenceGenerateForm()">Generate licence</button></div>'+
    '<div style="overflow:auto"><table><thead><tr><th>Product</th><th>Holder</th><th>Key</th><th>Seats</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>'+
    (licList.length? licList.map(function(x){ return '<tr class="'+(CTL.sel.lic===x.id?'sel':'')+' clickable" onclick="CTL.sel.lic=\''+x.id+'\';ctlSave();render()"><td><b>'+esc(x.product)+'</b></td><td>'+esc(ctlHolderName(x))+'</td><td class="mono">'+esc(ctlMaskKey(x.key))+'</td><td class="mono">'+ctlSeatsUsed(x.id)+' / '+x.seats+'</td><td class="mono">'+esc(x.expires)+'</td><td>'+ctlStatusChip(ctlLicStatus(x))+'</td><td><button class="small" onclick="event.stopPropagation();CTL.sel.lic=\''+x.id+'\';ctlSave();setStep(\'control\',\'seats\')">Seats</button><span class="row-go">›</span></td></tr>'; }).join('') : '<tr><td colspan="7" class="mut">No licences match this filter.</td></tr>')+
    '</tbody></table></div>'+
    '<div class="card menucard" style="margin-top:12px"><div class="spread"><h3 style="margin:0">Licence detail — '+esc(l.product)+'</h3>'+ctlStatusChip(lst)+'</div>'+
    '<dl class="kv" style="margin-top:8px;max-width:560px"><dt>Key (masked)</dt><dd>'+esc(ctlMaskKey(l.key))+'</dd><dt>Holder</dt><dd style="font-family:var(--sans)">'+esc(ctlHolderName(l))+(l.holder?' <span class="mut">('+(l.holderType==='organisation'?'organisation':'user')+')</span>':'')+'</dd><dt>Seats</dt><dd>'+ctlSeatsUsed(l.id)+' assigned of '+l.seats+'</dd><dt>Expires</dt><dd>'+esc(l.expires)+'</dd><dt>Status</dt><dd style="font-family:var(--sans)">'+esc(lst)+(lst!==l.status?' <span class="mut">(recorded as '+esc(l.status)+')</span>':'')+'</dd></dl>'+
    '<div class="row" style="margin-top:6px"><button class="small" onclick="ctlLicenceAssignForm(\''+l.id+'\')">'+(l.holder?'Reassign':'Assign')+'…</button>'+
    (l.status==='Active'?'<button class="small" onclick="ctlLicenceDeactivate(\''+l.id+'\')">Deactivate</button><button class="small" onclick="ctlLicenceSuspend(\''+l.id+'\')">Suspend</button>':'')+
    (l.status==='Suspended'?'<button class="small" onclick="ctlLicenceReinstate(\''+l.id+'\')">Reinstate</button>':'')+
    (l.status==='Deactivated'?'<button class="small" onclick="ctlLicenceActivate(\''+l.id+'\')">Activate</button>':'')+
    (l.status!=='Revoked'?'<button class="small" onclick="ctlLicenceRevoke(\''+l.id+'\')">Revoke</button>':'')+
    (l.status==='Active'?'<button class="small" onclick="ctlLicenceAddSeat(\''+l.id+'\')">Add a seat</button>'+(l.expires!=='—'?'<button class="small" onclick="ctlLicenceRenew(\''+l.id+'\')">Renew +12 months</button>':''):'')+
    '</div>'+
    '<div class="field" style="margin-top:12px;max-width:320px"><label>Expiry date</label><div class="row"><input type="date" id="licExpDate" value="'+ctlDispToISO(l.expires)+'"><button class="small" onclick="ctlLicenceExpirySave(\''+l.id+'\')">Save expiry</button></div><p class="tiny mut" style="margin-top:4px">Clear the date and save to remove the expiry. A licence past its expiry reads as Expired and can be renewed above.</p></div>'+
    '<h4 style="font-size:12.5px;margin:14px 0 6px">Activation history</h4><div class="log">'+((l.history&&l.history.length)? l.history.map(function(hx){ return '<div>'+(hx.t?'<span class="t">'+esc(hx.t)+'</span> ':'')+esc(hx.what)+'</div>'; }).join('') : '<div class="mut">No history recorded for this licence.</div>')+'</div></div>';
    insp=inspSection('Selected licence', kv([['Product',esc(l.product)],['Holder',esc(ctlHolderName(l))],['Key (masked)',esc(ctlMaskKey(l.key))],['Seats',ctlSeatsUsed(l.id)+' assigned of '+l.seats],['Expires',esc(l.expires)],['Status',lst]]))+
    inspSection('Lifecycle rules','<p class="small mut">Deactivate, suspend and revoke are sensitive actions: each asks for confirmation first and writes an audit entry. Revoking is permanent in this model — a revoked licence cannot be reactivated; generate a replacement instead. Licence status gates app availability directly: a licence that is Revoked, Suspended, Deactivated or Expired stops its holders opening apps, as well as the entitlement matrix (Products).</p>');
  }

  else if(step==='tokens'){
    var T=CTL.tokens, pct=Math.min(100,Math.round(T.monthUsed/T.monthLimit*100));
    var tf=CTL.tokFilter||'All';
    var tokList=T.keys.filter(function(k){ return tf==='All'||ctlTokStatus(k)===tf; });
    var byApp={}; T.ledger.forEach(function(e){ if(e.amt<0) byApp[e.app]=(byApp[e.app]||0)-e.amt; });
    var appNames=Object.keys(byApp).sort(function(a,b){return byApp[b]-byApp[a];});
    center+=H('Tokens')+'<p class="small mut" style="margin-top:0">Token accounting for metered work (AI generation, studies, batch jobs): one balance, a monthly limit, a full consumption ledger, renewal date and abuse flags. Nothing is charged anywhere — tokens are the suite\u2019s internal meter.</p>'+
    '<div class="grid g3"><div class="card menucard"><div class="small mut">Balance</div><b class="mono" style="font-size:22px">'+T.balance.toLocaleString()+'</b><div class="tiny mut">tokens available</div></div>'+
    '<div class="card menucard"><div class="small mut">Used this month</div><b class="mono" style="font-size:22px">'+T.monthUsed.toLocaleString()+' / '+T.monthLimit.toLocaleString()+'</b><div class="bar" style="margin-top:6px"><i class="'+(pct>85?'bad':pct>60?'warn':'ok')+'" style="width:'+pct+'%"></i></div><div class="tiny mut">'+pct+'% of the monthly limit</div></div>'+
    '<div class="card menucard"><div class="small mut">Renewal</div><b class="mono" style="font-size:22px">'+esc(T.renews)+'</b><div class="tiny mut">monthly grant of '+T.monthLimit.toLocaleString()+' lands then; unused balance carries over in this model</div></div></div>'+
    '<h3 style="font-size:14px;margin:16px 0 6px">Consumption by app (ledger total)</h3>'+ctlBarChart(appNames.map(function(a){return byApp[a];}), appNames.map(function(a){return a.replace('PF3D','').replace('PF','');}), '#7fb4c7')+
    '<h3 style="font-size:14px;margin:16px 0 6px">Ledger</h3><div style="overflow:auto"><table><thead><tr><th>Ref</th><th>When</th><th>User</th><th>App</th><th>Action</th><th style="text-align:right">Tokens</th><th></th></tr></thead><tbody>'+
    T.ledger.map(function(e,i){ var eu=ctlUser(e.user); return '<tr class="clickable" onclick="ctlLedgerDetail('+i+')"><td class="mono">'+e.id+'</td><td class="mono">'+esc(e.when)+'</td><td>'+(eu?esc(eu.name):'—')+'</td><td>'+esc(e.app)+'</td><td>'+esc(e.action)+(e.flag?'<br><span class="bad">'+esc(e.flag)+'</span>':'')+'</td><td class="mono" style="text-align:right;color:'+(e.amt<0?'var(--bad)':'var(--ok)')+'">'+(e.amt>0?'+':'')+e.amt.toLocaleString()+'</td><td>'+(e.flag?'<button class="small" onclick="event.stopPropagation();ctlFlagClear('+i+')">Clear flag</button>':'')+'<span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table></div>'+
    '<div class="row" style="margin-top:10px"><button class="primary" onclick="ctlAdjustForm()">Adjust balance</button><button onclick="ctlConsumeForm()">Record consumption</button><button onclick="ctlLedgerCsv()">Export ledger CSV</button><button onclick="ctlKeysCsv()">Export tokens CSV</button></div>'+
    '<h3 style="font-size:14px;margin:18px 0 6px">Issued tokens (API keys)</h3><p class="small mut">Each token is issued for a named purpose with its own expiry and usage counter. The counter increments every time the token is used in the suite — recording consumption below against a token counts as a use, as does “Record use”. Revocation is immediate in this model. Tokens are shown masked — a full token is displayed once, at issue, and never stored in plain text. Every issue, use and revocation writes an audit entry.</p>'+
    '<div class="row" style="margin-bottom:10px">'+['All','Active','Expired','Revoked'].map(function(f){ return '<button class="small'+(tf===f?' primary':'')+'" onclick="CTL.tokFilter=\''+f+'\';ctlSave();render()">'+f+'</button>'; }).join('')+'<span style="flex:1"></span><button class="primary small" onclick="ctlKeyIssue()">Issue token</button></div>'+
    '<div style="overflow:auto"><table><thead><tr><th>Token</th><th>Purpose</th><th>Holder</th><th>Scope</th><th>Issued</th><th>Expires</th><th>Uses</th><th>Last used</th><th>Status</th><th></th></tr></thead><tbody>'+
    (tokList.length? tokList.map(function(k){ var ku=ctlUser(k.user); return '<tr class="clickable" onclick="ctlTokenDetail(\''+k.id+'\')"><td class="mono">'+k.id+'<br><span class="tiny mut" style="font-family:var(--sans)">'+esc(k.name||'')+'</span></td><td>'+esc(k.purpose||'—')+'</td><td>'+(ku?esc(ku.name):'—')+'</td><td>'+k.scope+'</td><td class="mono">'+esc(k.when)+'</td><td class="mono">'+esc(k.expires||'—')+'</td><td class="mono">'+(k.uses||0)+'</td><td class="mono">'+esc(k.lastUsed||'—')+'</td><td>'+ctlStatusChip(ctlTokStatus(k))+'</td><td><div class="row">'+(ctlTokStatus(k)==='Active'?'<button class="small" onclick="event.stopPropagation();ctlTokenUse(\''+k.id+'\')">Record use</button><button class="small" onclick="event.stopPropagation();ctlKeyRevoke(\''+k.id+'\')">Revoke</button>':'')+'</div><span class="row-go">›</span></td></tr>'; }).join('') : '<tr><td colspan="10" class="mut">No tokens match this filter.</td></tr>')+
    '</tbody></table></div>';
    insp=inspSection('Limits & abuse','<p class="small mut">Monthly limit <b class="mono">'+T.monthLimit.toLocaleString()+'</b> tokens (policy). Consumption above the modelled rate limit ('+CTL.policies.ratePerMin+' requests/min) is auto-throttled and flagged in the ledger — see TX-1041 and alert AL-3. Flags are cleared by an administrator here, and clearing is audited.</p>')+inspSection('Expiry','<p class="small mut">The monthly allowance renews on '+esc(T.renews)+'. Licence expiry is separate and lives under Licences; an expired licence stops entitlement at renewal check in a production service — here it is shown as a date and a Security alert when it falls inside 90 days.</p>');
  }
  else if(step==='seats'){
    function seatRows(l){ var ls=CTL.seats.filter(function(s){return s.lic===l.id;});
      return '<h4 style="font-size:12.5px;margin:12px 0 4px">'+esc(l.product)+' <span class="mut">— '+ctlSeatsUsed(l.id)+' of '+l.seats+' seats used</span></h4><table><thead><tr><th>Seat</th><th>Assigned to</th><th>Since</th><th></th></tr></thead><tbody>'+
      ls.map(function(s,i){ var su=s.user?ctlUser(s.user):null; return '<tr class="clickable" onclick="ctlSeatDetail(\''+s.id+'\')"><td class="mono">Seat '+(i+1)+'</td><td>'+(su?'<b>'+esc(su.name)+'</b> <span class="mono tiny mut">'+esc(su.email)+'</span>'+(su.status!=='Active'?' <span class="warn">User '+su.status.toLowerCase()+' — seat held</span>':''):'<span class="mut">Free</span>')+'</td><td class="mono">'+esc(s.since||'—')+'</td><td><div class="row">'+(su?'<button class="small" onclick="event.stopPropagation();ctlSeatAssignForm(\''+s.id+'\')">Reassign</button><button class="small" onclick="event.stopPropagation();ctlSeatRevoke(\''+s.id+'\')">Release</button>':'<button class="small primary" onclick="event.stopPropagation();ctlSeatAssignForm(\''+s.id+'\')">Assign</button>')+'</div><span class="row-go">›</span></td></tr>'; }).join('')+
      '</tbody></table>'; }
    function poolCard(title, sub, lics, showEmpty){ if(!lics.length && !showEmpty) return '';
      var tot=lics.reduce(function(s,l){ return s+l.seats; },0), used=lics.reduce(function(s,l){ return s+ctlSeatsUsed(l.id); },0);
      return '<div class="card menucard" style="margin-bottom:12px"><div class="spread"><h3 style="margin:0">'+esc(title)+'</h3><span class="chip">'+used+' of '+tot+' seats used</span></div>'+(sub?'<p class="small mut" style="margin:4px 0 0">'+sub+'</p>':'')+'<div class="bar" style="margin-top:8px"><i class="'+(used>=tot?'warn':'ok')+'" style="width:'+(tot?Math.round(used/tot*100):0)+'%"></i></div>'+(lics.length?lics.map(seatRows).join(''):'<p class="small mut">No licences held yet — add a licence to this organisation to open its seat pool.</p>')+'</div>'; }
    center+=H('Seats')+'<p class="small mut" style="margin-top:0">Seat pools are held per organisation (personal licences pool per holder). Assign a seat to a user, or release it back to the pool — releasing is confirmed and audited, and frees the seat immediately. Usage is shown against each pool\u2019s entitlement. Concurrent use: '+CTL.policies.concurrent+' active session per seat (Policies).</p>'+
    CTL.orgs.map(function(o){ return poolCard(o.name, 'Organisation pool — every licence this organisation holds contributes its seats here.', CTL.licences.filter(function(l){ return l.holderType==='organisation'&&l.holder===o.id&&l.seats>0&&l.id!=='lic3'; }), true); }).join('')+
    poolCard('Personal licences', 'Seats on licences held by individual users, pooled per licence.', CTL.licences.filter(function(l){ return l.holderType==='user'&&l.seats>0; }));
    insp=inspSection('Concurrent-use policy','<p class="small mut">Each seat allows <b>'+CTL.policies.concurrent+' concurrent session</b>. A second sign-in on the same seat is refused in the production model; here the policy is displayed and enforced only as far as this local model can — it cannot see other browsers. Change it under Policies.</p>')+inspSection('Seat rules','<p class="small mut">Only active users can hold a seat. Suspending or disabling a user does not silently free their seat — release it here (or from the user\u2019s detail drawer) so the change is audited. The planned Motorsport licence holds no seat records yet, so it is not shown as a pool.</p>');
  }
  else if(step==='devices'){
    center+=H('Devices')+'<p class="small mut" style="margin-top:0">Register a device to tie a seat to named hardware. New devices start Pending — an owner approves them under Security before they can hold a seat. Deactivating a device ends its access at the next entitlement check and is confirmed and audited. Limit: '+CTL.policies.deviceLimit+' active devices per user (policy). Last seen updates when the device signs in.</p>'+
    '<div style="overflow:auto"><table><thead><tr><th>Device</th><th>Type</th><th>User</th><th>Activated</th><th>Last seen</th><th>Status</th><th></th></tr></thead><tbody>'+
    CTL.devices.map(function(d){ var du=ctlUser(d.user); return '<tr class="'+(CTL.sel.device===d.id?'sel':'')+' clickable" onclick="CTL.sel.device=\''+d.id+'\';ctlSave();render()"><td><b>'+esc(d.name)+'</b></td><td>'+d.type+'</td><td>'+(du?esc(du.name):'—')+'</td><td class="mono">'+esc(d.act)+'</td><td class="mono">'+esc(d.last)+'</td><td>'+ctlStatusChip(d.status)+((d.approval||'Approved')!=='Approved'?'<br><span class="tiny mut">approval: '+esc(d.approval)+'</span>':'')+'</td><td>'+(d.status==='Pending'?'<button class="small" onclick="event.stopPropagation();setStep(\'control\',\'security\')">Review approval</button>':(d.status==='Active'?'<button class="small" onclick="event.stopPropagation();ctlDeviceDeactivate(\''+d.id+'\')">Deactivate</button>':'<button class="small" onclick="event.stopPropagation();ctlDeviceActivate(\''+d.id+'\')">Reactivate</button>'))+'<span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table></div><div class="row" style="margin-top:10px"><button class="primary" onclick="ctlDeviceForm()">Register a device</button></div>';
    var dv=ctlDev(CTL.sel.device)||CTL.devices[0], dvu=ctlUser(dv.user);
    insp=inspSection('Selected device', kv([['Device',esc(dv.name)],['Type',dv.type],['User',dvu?esc(dvu.name):'—'],['Activated',esc(dv.act)],['Last seen',esc(dv.last)],['Status',dv.status],['Approval',dv.approval||'Approved']]))+inspSection('Offline grace','<p class="small mut">An activated device may keep working offline for <b>'+CTL.policies.offlineGraceDays+' days</b> (policy, modelled) before it must check in. Past grace, apps open read-only in the production model. Device approvals are managed under Security.</p>');
  }
  else if(step==='security'){
    center+=H('Security')+'<p class="small mut" style="margin-top:0">Alerts, rate limits, revocations and suspicious-use flags. This console models the policy and the workflow — it is not itself a security control (see the banner above).</p>'+
    '<h3 style="font-size:14px;margin:6px 0 6px">Alerts</h3>'+
    CTL.alerts.map(function(a,i){ return '<div class="card menucard clickable" style="margin-bottom:9px" tabindex="0" onclick="ctlAlertDetail('+i+')" onkeydown="ctlAlertKey(event,'+i+')"><div class="spread"><div><b>'+a.id+'</b> <span class="chip" style="'+(a.sev==='High'?'border-color:var(--bad);color:var(--bad)':a.sev==='Medium'?'border-color:var(--warn);color:var(--warn)':'')+'">'+a.sev+'</span> <span class="chip">'+a.status+'</span><span class="card-go">›</span><div class="small" style="color:var(--ink2);margin-top:4px">'+esc(a.text)+'</div><div class="tiny mut">'+esc(a.when)+'</div></div><div class="row">'+(a.status==='Open'?'<button class="small" onclick="event.stopPropagation();ctlAlertSet('+i+',\'Acknowledged\')">Acknowledge</button>':'')+(a.status!=='Resolved'?'<button class="small" onclick="event.stopPropagation();ctlAlertSet('+i+',\'Resolved\')">Resolve</button>':'')+'</div></div></div>'; }).join('')+
    '<h3 style="font-size:14px;margin:16px 0 6px">Active sessions</h3><p class="small mut">Signed-in sessions across the console\u2019s users. Revoking a session ends it at the next check and is confirmed and audited; revoking this browser\u2019s session signs you out and locks the console immediately.</p><div style="overflow:auto"><table><thead><tr><th>Session</th><th>User</th><th>Device</th><th>Started</th><th>Last active</th><th>Status</th><th></th></tr></thead><tbody>'+
    CTL.sessions.map(function(s){ var su=ctlUser(s.user); return '<tr class="clickable" onclick="ctlSessionDetail(\''+s.id+'\')"><td class="mono">'+s.id+(s.current?' <span class="chip st-Tested">this browser</span>':'')+'</td><td>'+(su?esc(su.name):'—')+'</td><td>'+esc(s.device)+'</td><td class="mono">'+esc(s.started)+'</td><td class="mono">'+esc(s.last)+'</td><td>'+ctlStatusChip(s.status)+'</td><td>'+(s.status==='Active'?'<button class="small" onclick="event.stopPropagation();ctlSessionRevoke(\''+s.id+'\')">Revoke</button>':'')+'<span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table></div>'+
    '<h3 style="font-size:14px;margin:16px 0 6px">Device approvals</h3><p class="small mut">A device must be approved before it can hold a seat. Approving a pending device activates it; revoking approval deactivates the device at the next check. Both are audited.</p><div style="overflow:auto"><table><thead><tr><th>Device</th><th>User</th><th>Type</th><th>Approval</th><th>Status</th><th></th></tr></thead><tbody>'+
    CTL.devices.map(function(d){ var du=ctlUser(d.user); var ap=d.approval||'Approved'; return '<tr class="clickable" onclick="ctlDeviceGo(\''+d.id+'\')"><td><b>'+esc(d.name)+'</b></td><td>'+(du?esc(du.name):'—')+'</td><td>'+d.type+'</td><td>'+(ap==='Approved'?'<span class="ok">Approved</span>':ap==='Pending'?'<span class="warn">Pending</span>':'<span class="bad">Revoked</span>')+'</td><td>'+ctlStatusChip(d.status)+'</td><td><div class="row">'+(ap==='Pending'?'<button class="small" onclick="event.stopPropagation();ctlDeviceApprove(\''+d.id+'\')">Approve</button>':'')+(ap!=='Revoked'?'<button class="small" onclick="event.stopPropagation();ctlDeviceRevokeApproval(\''+d.id+'\')">Revoke approval</button>':'')+'</div><span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table></div>'+
    '<div class="grid g2" style="margin-top:14px"><div class="card menucard"><h3>Rate limits & session policy</h3>'+kv([['API / generation rate limit',CTL.policies.ratePerMin+' requests / min per user'],['Concurrent sessions',CTL.policies.concurrent+' per seat'],['Session length',CTL.policies.sessionHours+' hours'],['MFA for owner / admin roles',CTL.policies.requireMfaAdmins?'Required (modelled)':'Not required'],['Owner sign-in','Google (Firebase Authentication) — owner account only'],['Failed attempts','Written to audit; 2+ in an hour raises an alert']])+'<div class="row" style="margin-top:8px"><button class="small" onclick="setStep(\'control\',\'policies\')">Edit in Policies</button><button class="small" onclick="ownerOut()">Sign out &amp; lock console now</button></div></div>'+
    '<div class="card menucard"><h3>Revocations in force</h3><table><tbody>'+
    CTL.tokens.keys.filter(function(k){return k.status==='Revoked';}).map(function(k){ return '<tr class="clickable" onclick="ctlTokenDetail(\''+k.id+'\')"><td class="mono">'+k.id+'</td><td>API key · '+k.scope+'</td><td><span class="bad">Revoked</span><span class="row-go">›</span></td></tr>'; }).join('')+
    CTL.devices.filter(function(d){return d.status==='Deactivated';}).map(function(d){ return '<tr class="clickable" onclick="ctlDeviceGo(\''+d.id+'\')"><td>'+esc(d.name)+'</td><td>Device</td><td><span class="bad">Deactivated</span><span class="row-go">›</span></td></tr>'; }).join('')+
    CTL.users.filter(function(x){return x.status==='Disabled';}).map(function(x){ return '<tr class="clickable" onclick="ctlUserGo(\''+x.id+'\')"><td>'+esc(x.name)+'</td><td>Account</td><td><span class="bad">Disabled</span><span class="row-go">›</span></td></tr>'; }).join('')+
    '</tbody></table><p class="tiny mut" style="margin-top:6px">Revocation takes effect at the next entitlement check in this model; a production service pushes it to live sessions.</p></div></div>'+
    '<h3 style="font-size:14px;margin:16px 0 6px">Suspicious use</h3>'+(CTL.tokens.ledger.filter(function(e){return e.flag;}).length? CTL.tokens.ledger.filter(function(e){return e.flag;}).map(function(e){ return '<div class="planline ctl-dash-row" onclick="ctlLedgerDetail('+CTL.tokens.ledger.indexOf(e)+')"><b>'+e.id+'</b> — '+esc(e.flag)+' <span class="mut">('+esc(e.when)+')</span><span class="row-go">›</span></div>'; }).join('') : '<p class="mut">No flagged consumption at present.</p>');
    insp=inspSection('Honest note','<p class="small mut">Sign-in is real Google authentication (Firebase) and only the owner account opens this console. MFA and the licensing backend do not exist yet: these screens model the policy and record the decisions; server-side enforcement belongs to the production identity service.</p>');
  }
  else if(step==='audit'){
    var cats=['All','Sign-in','User','Role','Entitlement','Licence','Token','Seat','Device','Security','Policy','Audit'];
    var list=ctlAuditFiltered();
    var actors=['All']; CTL.audit.forEach(function(a){ if(actors.indexOf(a.who)<0) actors.push(a.who); });
    var sess=S.audit.map(function(a){ return {t:a.t, who:a.who, cat:'Session', what:a.what}; });
    var noFilters=CTL.auditFilter==='All'&&CTL.auditActor==='All'&&!CTL.auditQ&&!CTL.auditFrom&&!CTL.auditTo;
    center+=H('Audit trail')+'<p class="small mut" style="margin-top:0">Every console action writes an entry here — actor, action, target and time: licence and token lifecycle, seat changes, user suspension and roles, device and session revocations, security events. Sensitive actions write here as they complete. Stored locally with the rest of the console state.</p>'+
    '<div class="row" style="margin-bottom:8px">'+cats.map(function(c){ return '<button class="small'+(CTL.auditFilter===c?' primary':'')+'" onclick="CTL.auditFilter=\''+c+'\';ctlSave();render()">'+c+'</button>'; }).join('')+'</div>'+
    '<div class="row" style="margin-bottom:10px"><span class="small mut">Actor</span><select onchange="CTL.auditActor=this.value;ctlSave();render()">'+actors.map(function(a){ return '<option value="'+esc(a)+'"'+(CTL.auditActor===a?' selected':'')+'>'+(a==='All'?'All actors':esc(a))+'</option>'; }).join('')+'</select><span class="small mut">From</span><input type="date" value="'+esc(CTL.auditFrom||'')+'" onchange="CTL.auditFrom=this.value;ctlSave();render()"><span class="small mut">To</span><input type="date" value="'+esc(CTL.auditTo||'')+'" onchange="CTL.auditTo=this.value;ctlSave();render()"><input type="search" placeholder="Filter text, then Enter…" value="'+esc(CTL.auditQ)+'" style="flex:1;min-width:140px" onchange="CTL.auditQ=this.value;ctlSave();render()"><button class="small" onclick="ctlAuditCsv()">Export CSV ('+list.length+')</button>'+(noFilters?'':'<button class="small" onclick="CTL.auditFilter=\'All\';CTL.auditActor=\'All\';CTL.auditQ=\'\';CTL.auditFrom=\'\';CTL.auditTo=\'\';ctlSave();render()">Clear filters</button>')+'</div>'+
    '<div class="card menucard"><div class="log">'+(list.length? list.map(function(a,i){ return '<div class="ctl-audit-row" tabindex="0" onclick="ctlAuditDetail('+i+',false)" onkeydown="ctlAuditKey(event,'+i+',false)"><span class="t">'+esc(a.t)+'</span> <b style="color:var(--amb)">'+esc(a.cat)+'</b> <b style="color:var(--sil)">'+esc(a.who)+'</b> — '+esc(a.what)+'<span class="row-go">›</span></div>'; }).join('') : '<div>No audit entries match these filters.</div>')+'</div></div>'+
    (noFilters&&sess.length? '<h3 style="font-size:14px;margin:16px 0 6px">This browser session (owner gate)</h3><div class="card menucard"><div class="log">'+sess.map(function(a,i){ return '<div class="ctl-audit-row" tabindex="0" onclick="ctlAuditSessionDetail('+i+')" onkeydown="ctlAuditSessionKey(event,'+i+')"><span class="t">'+esc(a.t)+'</span> <b style="color:var(--sil)">'+esc(a.who)+'</b> — '+esc(a.what)+'<span class="row-go">›</span></div>'; }).join('')+'</div></div>':'');
    insp=inspSection('Retention','<p class="small mut">The trail keeps the newest 240 entries in this local model. A production service retains the full trail, tamper-evident, for the life of the account.</p>'+(CTL.auditTrimmed? '<p class="small bad">Warning: '+CTL.auditTrimmed+' older entr'+(CTL.auditTrimmed===1?'y has':'ies have')+' been trimmed by the 240-entry cap — export the trail regularly to keep the full record.</p>':''))+inspSection('What gets recorded','<p class="small mut">Sign-in and failed sign-in · user add / edit / suspend / reinstate / disable · role changes · entitlement grants and denials · licence generate / assign / activate / deactivate / suspend / revoke / renew / expiry edits · token issue / use / revoke, grants, consumption and adjustments · seat assign / reassign / release · device activate / deactivate / approve / revoke · session revocations · policy changes · security alerts and their resolution · audit exports.</p>')+inspSection('Export','<p class="small mut">Export CSV downloads exactly the list currently shown — every active filter (actor, action type, date range, text) applies to the file. The export itself is written to the trail.</p>');
  }
  else if(step==='policies'){
    var P=CTL.policies;
    center+=H('Policies')+'<p class="small mut" style="margin-top:0">The rules the console runs by. Saving writes an audit entry. Offline grace is shown as modelled — this build cannot enforce it on other devices.</p>'+
    '<div class="grid g2"><div class="card menucard"><h3>Use & concurrency</h3>'+
    '<div class="field"><label>Concurrent sessions per seat</label><input id="polConc" type="number" min="1" max="8" value="'+P.concurrent+'"></div>'+
    '<div class="field"><label>Offline grace (days, modelled)</label><input id="polGrace" type="number" min="0" max="30" value="'+P.offlineGraceDays+'"></div>'+
    '<div class="field"><label>Session length (hours)</label><input id="polSess" type="number" min="1" max="72" value="'+P.sessionHours+'"></div>'+
    '<div class="field"><label>Active devices per user</label><input id="polDev" type="number" min="1" max="10" value="'+P.deviceLimit+'"></div></div>'+
    '<div class="card menucard"><h3>Tokens & abuse</h3>'+
    '<div class="field"><label>Rate limit (requests / min per user)</label><input id="polRate" type="number" min="1" max="600" value="'+P.ratePerMin+'"></div>'+
    '<div class="field"><label>Monthly token limit (display)</label><input id="polTok" type="number" min="0" step="500" value="'+P.tokenMonthLimit+'"></div>'+
    '<div class="field"><label>MFA for owner / administrator roles</label><select id="polMfa"><option value="1"'+(P.requireMfaAdmins?' selected':'')+'>Required (modelled)</option><option value="0"'+(P.requireMfaAdmins?'':' selected')+'>Not required</option></select></div>'+
    '<p class="small mut">Passwords are never stored by this console — there is no password field anywhere in the model. A production service delegates credentials to the identity provider.</p></div></div>'+
    '<div class="row" style="margin-top:12px"><button class="primary" onclick="ctlPoliciesSave()">Save policies</button></div>';
    insp=inspSection('Offline grace — modelled','<p class="small mut">Policy: an activated device may work offline for <b>'+P.offlineGraceDays+' days</b>. In the production design the device carries a signed entitlement with an expiry; past grace, apps open read-only until the device checks in. In this web build there is no device service, so the policy is displayed and recorded, not enforced.</p>');
  }
  else if(step==='self'){
    var me=ctlUser('u1');
    var myLic=CTL.licences.filter(function(l){ return (l.holderType==='user'&&l.holder==='u1')||(l.holderType==='organisation'&&l.holder===me.org); });
    var myDev=CTL.devices.filter(function(d){return d.user==='u1';});
    var myUse=CTL.tokens.ledger.filter(function(e){return e.user==='u1'&&e.amt<0;}).reduce(function(s,e){return s-e.amt;},0);
    center+=H('My account — self-service')+'<p class="small mut" style="margin-top:0">Your own corner of the console: profile, licences, devices and usage — the same records the admin sections manage, and the same data shown in PF3DStudio → My account. One record, two views.</p>'+
    '<div class="grid g2"><div class="card menucard"><h3>Profile</h3><dl class="kv"><dt>Name</dt><dd style="font-family:var(--sans)">'+esc(me.name)+'</dd><dt>Email</dt><dd>'+esc(me.email)+'</dd><dt>Role</dt><dd>'+CTL_ROLES[me.role]+'</dd><dt>Organisation</dt><dd style="font-family:var(--sans)">'+(me.org?(ctlOrg(me.org)||{}).name:'—')+'</dd><dt>MFA (modelled)</dt><dd>'+(me.mfa?'On':'Off')+'</dd><dt>Status</dt><dd>'+me.status+'</dd></dl><div class="field" style="margin-top:10px"><label>Display name</label><input id="selfName" value="'+esc(me.name)+'"></div><button class="small primary" onclick="ctlSelfNameSave()">Save name</button></div>'+
    '<div class="card menucard"><h3>My licences</h3><table><tbody>'+myLic.map(function(l){ return '<tr><td>'+esc(l.product)+'</td><td>'+ctlStatusChip(l.status)+'</td><td class="mono">'+esc(l.expires)+'</td></tr>'; }).join('')+'</tbody></table><p class="small" style="margin-top:8px">Apps entitled: <b>'+ctlEntitledCount('u1')+' of '+customerApps().length+'</b> · Features: '+CTL_FEATURES.filter(function(f){return CTL.featEnt.u1&&CTL.featEnt.u1[f.id];}).map(function(f){return f.label.split(' (')[0];}).join(', ')+'</p><button class="small" onclick="setStep(\'control\',\'products\')">View entitlement matrix</button></div>'+
    '<div class="card menucard"><h3>My devices</h3><table><tbody>'+myDev.map(function(d){ return '<tr><td>'+esc(d.name)+'</td><td>'+ctlStatusChip(d.status)+'</td><td>'+(d.status==='Active'?'<button class="small" onclick="ctlDeviceDeactivate(\''+d.id+'\')">Deactivate</button>':'<button class="small" onclick="ctlDeviceActivate(\''+d.id+'\')">Reactivate</button>')+'</td></tr>'; }).join('')+'</tbody></table></div>'+
    '<div class="card menucard"><h3>My usage</h3><dl class="kv"><dt>Tokens used (ledger)</dt><dd>'+myUse.toLocaleString()+'</dd><dt>Suite token balance</dt><dd>'+CTL.tokens.balance.toLocaleString()+'</dd><dt>Active project</dt><dd style="font-family:var(--sans)">'+esc(proj().name)+'</dd><dt>Event records this session</dt><dd>'+S.events.length+'</dd></dl><button class="small" style="margin-top:8px" onclick="setStep(\'control\',\'tokens\')">Open token ledger</button></div></div>';
    insp=inspSection('One record','<p class="small mut">Self-service and administration read and write the same console state. Rename yourself here and the Users table shows it; deactivate a device here and the Devices table agrees. PF3DStudio\u2019s My account page reads these same records.</p>');
  }
  else { /* dashboard */
    var seatsUsed=CTL.seats.filter(function(s){return s.user;}).length, seatsTotal=CTL.seats.length;
    /* live aggregates: every number on this dashboard is computed from the stored console state, nothing is a static sample */
    var licActive=CTL.licences.filter(function(l){return ctlLicStatus(l)==='Active';}).length;
    var tokIssued=CTL.tokens.keys.length, tokActive=CTL.tokens.keys.filter(function(k){return ctlTokStatus(k)==='Active';}).length, tokUses=CTL.tokens.keys.reduce(function(s,k){return s+(k.uses||0);},0);
    var days=[]; for(var di=13; di>=0; di--){ var dd=new Date(); dd.setDate(dd.getDate()-di); days.push(dd); }
    var dayVals=days.map(function(dt){ var sum=0; CTL.tokens.ledger.forEach(function(e){ if(e.amt<0){ var ed=ctlParseD(e.when); if(ed&&ed.getFullYear()===dt.getFullYear()&&ed.getMonth()===dt.getMonth()&&ed.getDate()===dt.getDate()) sum+=-e.amt; } }); return sum; });
    var labels=days.map(function(dt,i){ return i===days.length-1?'today':dt.getDate()+'/'+(dt.getMonth()+1); });
    center+=H('Dashboard')+
    '<div class="grid g3">'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'users\')" onkeydown="ctlCardKey(event,\'users\')"><div class="small mut">Users<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+CTL.users.filter(function(x){return x.status==='Active';}).length+' active</b><div class="tiny mut">'+CTL.users.length+' total · '+CTL.users.filter(function(x){return x.status!=='Active';}).length+' disabled / invited</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'licences\')" onkeydown="ctlCardKey(event,\'licences\')"><div class="small mut">Licences<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+licActive+' active</b><div class="tiny mut">'+CTL.licences.length+' total · '+CTL.licences.filter(function(l){return ctlLicStatus(l)==='Revoked';}).length+' revoked · '+CTL.licences.filter(function(l){return !l.holder;}).length+' unassigned</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'seats\')" onkeydown="ctlCardKey(event,\'seats\')"><div class="small mut">Seats<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+seatsUsed+' / '+seatsTotal+'</b><div class="bar" style="margin-top:6px"><i style="width:'+Math.round(seatsUsed/seatsTotal*100)+'%"></i></div><div class="tiny mut">assigned across '+CTL.licences.length+' licences</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'tokens\')" onkeydown="ctlCardKey(event,\'tokens\')"><div class="small mut">Tokens issued<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+tokIssued+'</b><div class="tiny mut">'+tokActive+' active · '+tokUses.toLocaleString()+' recorded uses across all tokens</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'tokens\')" onkeydown="ctlCardKey(event,\'tokens\')"><div class="small mut">Token balance<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+CTL.tokens.balance.toLocaleString()+'</b><div class="tiny mut">'+CTL.tokens.monthUsed.toLocaleString()+' used this month · renews '+esc(CTL.tokens.renews)+'</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'devices\')" onkeydown="ctlCardKey(event,\'devices\')"><div class="small mut">Devices<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+CTL.devices.filter(function(d){return d.status==='Active';}).length+' active</b><div class="tiny mut">'+CTL.devices.filter(function(d){return d.status!=='Active';}).length+' deactivated</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'security\')" onkeydown="ctlCardKey(event,\'security\')"><div class="small mut">Security<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+(openAlerts?openAlerts+' open alert'+(openAlerts>1?'s':''):'Clear')+'</b><div class="tiny mut">'+CTL.alerts.length+' alerts on record</div></div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'products\')" onkeydown="ctlCardKey(event,\'products\')"><div class="small mut">Entitlements (you)<span class="card-go">›</span></div><b class="mono" style="font-size:22px">'+ctlEntitledCount('u1')+' / '+customerApps().length+'</b><div class="tiny mut">apps entitled for the signed-in user</div></div></div>'+
    '<div class="grid g2" style="margin-top:12px"><div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'tokens\')" onkeydown="ctlCardKey(event,\'tokens\')"><h3>Token consumption — last 14 days (from the ledger)<span class="card-go">›</span></h3>'+ctlBarChart(dayVals, labels)+'</div>'+
    '<div class="card menucard clickable" tabindex="0" role="button" onclick="ctlDashGo(\'seats\')" onkeydown="ctlCardKey(event,\'seats\')"><h3>Seats by licence<span class="card-go">›</span></h3>'+CTL.licences.map(function(l){ var u2=ctlSeatsUsed(l.id); return '<div class="ctl-dash-row" style="margin-bottom:10px" onclick="event.stopPropagation();setStep(\'control\',\'seats\')"><div class="spread"><span class="small">'+esc(l.product)+'</span><span class="mono small">'+u2+' / '+l.seats+' <span class="row-go">›</span></span></div><div class="bar" style="margin-top:4px"><i class="'+(u2>=l.seats?'warn':'ok')+'" style="width:'+(l.seats?Math.round(u2/l.seats*100):0)+'%"></i></div></div>'; }).join('')+'<h3 style="margin-top:14px">Users by role</h3>'+Object.keys(CTL_ROLES).map(function(r){ var n=CTL.users.filter(function(x){return x.role===r;}).length; return '<div class="spread ctl-dash-row" style="margin-bottom:4px" onclick="event.stopPropagation();ctlDashRoleGo(\''+r+'\')"><span class="small">'+CTL_ROLES[r]+'</span><span><b class="mono">'+n+'</b> <span class="row-go">›</span></span></div>'; }).join('')+'</div></div>'+
    '<div class="card menucard clickable" style="margin-top:12px" tabindex="0" role="button" onclick="ctlDashGo(\'audit\')" onkeydown="ctlCardKey(event,\'audit\')"><h3>Recent audit activity — five most recent<span class="card-go">›</span></h3><div class="log">'+CTL.audit.slice(0,5).map(function(a,i){ return '<div class="ctl-audit-row" tabindex="0" onclick="event.stopPropagation();ctlAuditDetail('+i+',true)" onkeydown="ctlAuditKey(event,'+i+',true)"><span class="t">'+esc(a.t)+'</span> <b style="color:var(--amb)">'+esc(a.cat)+'</b> <b style="color:var(--sil)">'+esc(a.who)+'</b> — '+esc(a.what)+'<span class="row-go">›</span></div>'; }).join('')+'</div><div class="row" style="margin-top:8px"><button class="small" onclick="event.stopPropagation();setStep(\'control\',\'audit\')">Open audit trail</button>'+(openAlerts?'<button class="small" onclick="event.stopPropagation();setStep(\'control\',\'security\')">Review '+openAlerts+' open alert'+(openAlerts>1?'s':'')+'</button>':'')+'</div></div>';
    insp=inspSection('Console status', kv([['Console','PF3DControl — build v5.5'],['Mode','Local model (this browser)'],['Licensing authority','This console — sole source'],['Organisation',(ctlOrg('org1')||{}).name||'—'],['Next token renewal',CTL.tokens.renews],['Offline grace',CTL.policies.offlineGraceDays+' days (modelled)']]))+inspSection('What is real here','<p class="small mut">The data, the entitlement wiring and the audit trail are real — they run in this page and drive the other apps. Every figure on this dashboard is computed live from the stored console state. The identity, licensing and token <i>services</i> are not real: there is no server behind this console yet, and it does not pretend otherwise.</p>');
  }
  return {center:center, insp:insp};
}
/* ---- collapse back (v4.9): tapping a dashboard card navigates to its
   section (v4.7 behaviour); the section header then carries a collapse
   chevron that returns to the dashboard. CTL.dashOpen records which section
   was opened from a dashboard card — the header affordance shows only while
   the open section is that one, and any other navigation clears it via
   setStep. The v4.8 dashboard accordion is superseded and removed. ---- */
function ctlDashGo(step){ CTL.dashOpen=step; ctlSave(); S.step.control=step; render(); }
function ctlCollapseBack(){ setStep('control','dashboard'); }
function ctlCollapseKey(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); ctlCollapseBack(); } }
/* the audit list, filtered by actor, action type, date range and text — shared by the Audit screen and the CSV export */
function ctlAuditFiltered(){
  var from=CTL.auditFrom? new Date(CTL.auditFrom+'T00:00:00') : null;
  var to=CTL.auditTo? new Date(CTL.auditTo+'T23:59:59') : null;
  return CTL.audit.filter(function(a){
    if(CTL.auditFilter && CTL.auditFilter!=='All' && a.cat!==CTL.auditFilter) return false;
    if(CTL.auditActor && CTL.auditActor!=='All' && a.who!==CTL.auditActor) return false;
    if(CTL.auditQ && (a.who+' '+a.what+' '+a.cat).toLowerCase().indexOf(CTL.auditQ.toLowerCase())<0) return false;
    if(from||to){ var d=ctlParseD(a.t); if(d){ if(from&&d<from) return false; if(to&&d>to) return false; } }
    return true;
  });
}
function ctlAuditCsv(){
  var list=ctlAuditFiltered();
  function cell(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; }
  var rows=[['Time','Actor','Action type','Action'].map(cell).join(',')];
  list.forEach(function(a){ rows.push([a.t,a.who,a.cat,a.what].map(cell).join(',')); });
  download('pf3d-control-audit.csv', rows.join('\n'), 'text/csv');
  ctlAudit('Audit','Audit trail exported to CSV — '+list.length+' entries (filters: '+(CTL.auditFilter||'All')+' / '+(CTL.auditActor||'All actors')+(CTL.auditFrom||CTL.auditTo? ' / '+(CTL.auditFrom||'…')+' to '+(CTL.auditTo||'…') : '')+')'+(CTL.auditTrimmed? ' WARNING: '+CTL.auditTrimmed+' older entries have already been trimmed by the 240-entry cap.' : ''));
  toast('Audit CSV downloaded — '+list.length+' entries.'+(CTL.auditTrimmed? ' WARNING: '+CTL.auditTrimmed+' older entries were trimmed by the 240-entry cap.' : '')); render();
}
function ctlGoResult(i){ var r=(CTL.searchResults||[])[i]; if(!r) return; CTL.dashOpen=null;
  if(r.kind==='User'){ CTL.sel.user=r.id; S.step.control='users'; }
  else if(r.kind==='Organisation'){ CTL.sel.org=r.id; S.step.control='orgs'; }
  else if(r.kind==='Device'){ CTL.sel.device=r.id; S.step.control='devices'; }
  else if(r.kind==='Licence'){ CTL.sel.lic=r.id; S.step.control='licences'; }
  ctlSave(); render(); }

/* ================= console actions (all audited) ================= */
function ctlUserForm(id){
  var u=id?ctlUser(id):null;
  modal('<h2>'+(u?'Edit user':'Add user')+'</h2>'+
  '<div class="field"><label>Full name</label><input id="cuName" value="'+(u?esc(u.name):'')+'" placeholder="Full name"></div>'+
  '<div class="field"><label>Email</label><input id="cuEmail" type="email" value="'+(u?esc(u.email):'')+'" placeholder="name@example.com"></div>'+
  '<div class="field"><label>Role</label><select id="cuRole">'+Object.keys(CTL_ROLES).map(function(r){ return '<option value="'+r+'"'+(u&&u.role===r?' selected':'')+'>'+CTL_ROLES[r]+'</option>'; }).join('')+'</select></div>'+
  '<div class="field"><label>Organisation</label><select id="cuOrg"><option value="">Personal (no organisation)</option>'+CTL.orgs.map(function(o){ return '<option value="'+o.id+'"'+(u&&u.org===o.id?' selected':'')+'>'+esc(o.name)+'</option>'; }).join('')+'</select></div>'+
  '<p class="tiny mut">No password is set or stored here — sign-in belongs to the identity service in production; this model records the account only. New users start as “Invited”.</p><div id="cuErr" class="small bad"></div>'+
  '<div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlUserSave('+(u?'\''+u.id+'\'':'null')+')">'+(u?'Save changes':'Add user')+'</button></div>');
}
function ctlUserSave(id){
  var name=document.getElementById('cuName').value.trim(), email=document.getElementById('cuEmail').value.trim().toLowerCase(), role=document.getElementById('cuRole').value, org=document.getElementById('cuOrg').value||null;
  var err=document.getElementById('cuErr');
  if(!name||email.indexOf('@')<1){ err.textContent='A name and a valid email are required.'; return; }
  var clash=CTL.users.some(function(x){ return x.email===email && x.id!==id; });
  if(clash){ err.textContent='That email already belongs to another user.'; return; }
  if(id){ var u=ctlUser(id); var changes=[]; if(u.name!==name)changes.push('name'); if(u.email!==email)changes.push('email'); if(u.org!==org)changes.push('organisation'); u.name=name; u.email=email; u.org=org;
    if(u.role!==role){ u.role=role; ctlAudit('Role','Role changed — '+name+': '+CTL_ROLES[role]); }
    ctlAudit('User','User edited — '+name+(changes.length?' ('+changes.join(', ')+' updated)':'')); }
  else { var nid='u'+Date.now().toString(36); CTL.users.push({id:nid,name:name,email:email,role:role,status:'Invited',org:org,mfa:false,last:'—',sample:false});
    CTL.ent[nid]={}; customerApps().forEach(function(a){ CTL.ent[nid][a.id]=true; }); CTL.featEnt[nid]={}; CTL_FEATURES.forEach(function(f){ CTL.featEnt[nid][f.id]=true; });
    CTL.sel.user=nid; ctlAudit('User','User added — '+name+' ('+email+', '+CTL_ROLES[role]+', invited)'); }
  ctlSave(); closeModal(); logEvent('EntitlementChanged','Control: user '+(id?'updated':'added')+' — '+name); toast(id?'User updated.':'User added and invited (modelled — no email is sent by this build).'); render();
}
function ctlUserDisable(id){ var u=ctlUser(id); if(!u) return;
  ctlConfirm('Disable this user?', 'Disable <b>'+esc(u.name)+'</b>? Their entitlement ends immediately across the suite, and their seat stays assigned until you revoke it in Seats. The account is kept — you can re-enable it at any time.', 'Disable user', function(){
    u.status='Disabled'; ctlAudit('User','User disabled — '+u.name+' ('+u.email+')'); ctlSave(); logEvent('EntitlementChanged','Control: user disabled — '+u.name); toast(u.name+' disabled.'); render(); });
}
function ctlUserEnable(id){ var u=ctlUser(id); if(!u) return; u.status='Active'; ctlAudit('User','User re-enabled — '+u.name); ctlSave(); toast(u.name+' re-enabled.'); render(); }
function ctlUserSuspend(id){ var u=ctlUser(id); if(!u||u.status==='Suspended') return;
  ctlConfirm('Suspend this user?', 'Suspend <b>'+esc(u.name)+'</b>? While suspended, every application in the suite is unavailable to them and says why — their account, licences, seats and devices are all kept, and reinstating restores access exactly as it was.'+(id==='u1'?' <b>Note:</b> this is your own account — the console stays open to you as owner, but the suite apps will show you the suspension notice until you reinstate yourself here.':''), 'Suspend user', function(){
    u.status='Suspended'; ctlAudit('User','User SUSPENDED — '+u.name+' ('+u.email+')'); ctlSave(); logEvent('EntitlementChanged','Control: user suspended — '+u.name); toast(u.name+' suspended — the suite is now unavailable to them, with an explanation.'); render(); });
}
function ctlUserReinstate(id){ var u=ctlUser(id); if(!u||u.status!=='Suspended') return; u.status='Active'; ctlAudit('User','User reinstated — '+u.name+' ('+u.email+')'); ctlSave(); logEvent('EntitlementChanged','Control: user reinstated — '+u.name); toast(u.name+' reinstated.'); render(); }
/* the user detail drawer: licences, seats, tokens and devices in one place */
function ctlUserDrawer(u){
  var lics=CTL.licences.filter(function(l){ return (l.holderType==='user'&&l.holder===u.id)||(l.holderType==='organisation'&&u.org&&l.holder===u.org); });
  var seats=CTL.seats.filter(function(s){ return s.user===u.id; });
  var toks=CTL.tokens.keys.filter(function(k){ return k.user===u.id; });
  var ledUse=CTL.tokens.ledger.filter(function(e){ return e.user===u.id&&e.amt<0; }).reduce(function(s,e){ return s-e.amt; },0);
  var devs=CTL.devices.filter(function(d){ return d.user===u.id; });
  function block(title, inner){ return '<div><h4 style="font-size:12.5px;margin:0 0 6px">'+title+'</h4>'+inner+'</div>'; }
  function rows(items, fn, empty){ return items.length? '<table><tbody>'+items.map(fn).join('')+'</tbody></table>' : '<p class="small mut" style="margin:0">'+empty+'</p>'; }
  return '<div class="card menucard" style="margin-top:12px"><div class="spread"><h3 style="margin:0">User detail — '+esc(u.name)+'</h3>'+ctlStatusChip(u.status)+'</div>'+
  '<p class="tiny mut" style="margin:4px 0 0">'+esc(u.email)+' · '+CTL_ROLES[u.role]+' · '+(u.org?esc((ctlOrg(u.org)||{}).name||'—'):'Personal')+' · entitled to '+ctlEntitledCount(u.id)+' of '+customerApps().length+' apps</p>'+
  '<div class="row" style="margin-top:10px"><button class="small" onclick="ctlUserForm(\''+u.id+'\')">Edit</button>'+
  (u.status==='Active'?'<button class="small" onclick="ctlUserSuspend(\''+u.id+'\')">Suspend</button>':'')+
  (u.status==='Suspended'?'<button class="small" onclick="ctlUserReinstate(\''+u.id+'\')">Reinstate</button>':'')+
  (u.id!=='u1'?(u.status==='Disabled'?'<button class="small" onclick="ctlUserEnable(\''+u.id+'\')">Re-enable</button>':'<button class="small" onclick="ctlUserDisable(\''+u.id+'\')">Disable</button>'):'')+
  '</div>'+
  '<div class="grid g2" style="margin-top:12px">'+
  block('Licences', rows(lics, function(l){ return '<tr><td>'+esc(l.product)+'</td><td>'+ctlStatusChip(ctlLicStatus(l))+'</td><td class="mono">'+esc(l.expires)+'</td></tr>'; }, 'No licences held directly or through an organisation.'))+
  block('Seats', rows(seats, function(s){ var sl=ctlLic(s.lic); return '<tr><td>'+esc(sl?sl.product:'—')+'</td><td class="mono">since '+esc(s.since||'—')+'</td><td><button class="small" onclick="event.stopPropagation();ctlSeatRevoke(\''+s.id+'\')">Release</button></td></tr>'; }, 'No seat assigned — assign one in Seats.'))+
  block('Tokens', rows(toks, function(k){ return '<tr><td class="mono">'+k.id+'</td><td>'+ctlStatusChip(ctlTokStatus(k))+'</td><td class="mono">'+(k.uses||0)+' uses</td></tr>'; }, 'No tokens issued to this user.')+'<p class="tiny mut" style="margin-top:6px">Metered consumption on the ledger: '+ledUse.toLocaleString()+' tokens.</p>')+
  block('Devices', rows(devs, function(d){ return '<tr><td>'+esc(d.name)+'</td><td>'+ctlStatusChip(d.status)+'</td><td class="mono">'+esc(d.last)+'</td></tr>'; }, 'No devices activated.'))+
  '</div></div>';
}
function ctlRoleChange(id){ var u=ctlUser(id); var sel=document.getElementById('cuRoleSel'); if(!u||!sel||sel.value===u.role) return;
  var from=CTL_ROLES[u.role], to=CTL_ROLES[sel.value];
  ctlConfirm('Change role?', 'Change <b>'+esc(u.name)+'</b> from '+from+' to <b>'+to+'</b>? This decides what they can administer across the platform.', 'Change role', function(){
    u.role=sel.value; ctlAudit('Role','Role changed — '+u.name+': '+from+' → '+to); ctlSave(); logEvent('EntitlementChanged','Control: role changed — '+u.name); toast('Role updated.'); render(); });
}
function ctlEntToggle(uid, appId){ var u=ctlUser(uid); if(!u) return; CTL.ent[uid]=CTL.ent[uid]||{}; var now=!CTL.ent[uid][appId]; CTL.ent[uid][appId]=now;
  ctlAudit('Entitlement','Entitlement '+(now?'granted':'removed')+' — '+u.name+': '+appById(appId).name+(now?'':' (app now unavailable to this user)'));
  logEvent('EntitlementChanged', u.name+': '+appById(appId).name+' → '+(now?'entitled':'not entitled')); ctlSave(); render(); }
function ctlFeatToggle(uid, fid){ var u=ctlUser(uid); if(!u) return; CTL.featEnt[uid]=CTL.featEnt[uid]||{}; var now=!CTL.featEnt[uid][fid]; CTL.featEnt[uid][fid]=now;
  var f=CTL_FEATURES.filter(function(x){return x.id===fid;})[0];
  ctlAudit('Entitlement','Feature entitlement '+(now?'granted':'removed')+' — '+u.name+': '+(f?f.label:fid)); ctlSave(); render(); }
function ctlLicenceAddSeat(id){ var l=ctlLic(id); if(!l) return;
  ctlConfirm('Add a seat?', 'Add one seat to <b>'+esc(l.product)+'</b> ('+esc(ctlHolderName(l))+')? The pool grows from '+l.seats+' to '+(l.seats+1)+' seats.', 'Add seat', function(){
    l.seats++; CTL.seats.push({id:'s'+Date.now().toString(36), lic:l.id, user:null, since:''});
    ctlLicHist(l,'Seat added — pool is now '+l.seats+' seats');
    ctlAudit('Licence','Seat added — '+l.product+' now has '+l.seats+' seats'); ctlSave(); logEvent('EntitlementChanged','Control: seat added to '+l.product); toast('Seat added.'); render(); });
}
function ctlLicenceRenew(id){ var l=ctlLic(id); if(!l||l.expires==='—') return;
  ctlConfirm('Renew licence?', 'Renew <b>'+esc(l.product)+'</b> for 12 months beyond '+esc(l.expires)+'? (Modelled — no payment is taken in this build.)', 'Renew +12 months', function(){
    var m=l.expires.match(/(\d+) (\w+) (\d+)/); if(m){ l.expires=m[1]+' '+m[2]+' '+(Number(m[3])+1); }
    if(l.status!=='Active'){ l.status='Active'; ctlLicHist(l,'Licence reactivated by renewal'); }
    ctlLicHist(l,'Licence renewed — new expiry '+l.expires);
    ctlAudit('Licence','Licence renewed — '+l.product+', new expiry '+l.expires); ctlSave(); toast('Licence renewed to '+l.expires+'.'); render(); });
}
function ctlLicenceSuspend(id){ var l=ctlLic(id); if(!l) return;
  ctlConfirm('Suspend this licence?', 'Suspend <b>'+esc(l.product)+'</b> ('+esc(ctlHolderName(l))+')? Suspension is recorded and reversible; in the production service it stops entitlement checks passing for its holders.', 'Suspend licence', function(){
    l.status='Suspended'; ctlLicHist(l,'Licence suspended'); ctlAudit('Licence','Licence SUSPENDED — '+l.product+' ('+ctlHolderName(l)+')'); ctlSave(); logEvent('EntitlementChanged','Control: licence suspended — '+l.product); toast('Licence suspended.'); render(); });
}
function ctlLicenceReinstate(id){ var l=ctlLic(id); if(!l) return; l.status='Active'; ctlLicHist(l,'Licence reinstated'); ctlAudit('Licence','Licence reinstated — '+l.product); ctlSave(); toast('Licence reinstated.'); render(); }
function ctlLicenceActivate(id){ var l=ctlLic(id); if(!l||l.status==='Active'||l.status==='Revoked') return; l.status='Active'; ctlLicHist(l,'Licence activated'); ctlAudit('Licence','Licence activated — '+l.product+' ('+ctlHolderName(l)+')'); ctlSave(); logEvent('EntitlementChanged','Control: licence activated — '+l.product); toast('Licence activated.'); render(); }
function ctlLicenceDeactivate(id){ var l=ctlLic(id); if(!l) return;
  ctlConfirm('Deactivate this licence?', 'Deactivate <b>'+esc(l.product)+'</b> ('+esc(ctlHolderName(l))+')? A deactivated licence keeps its seats, holder and history, and can be activated again at any time.', 'Deactivate licence', function(){
    l.status='Deactivated'; ctlLicHist(l,'Licence deactivated'); ctlAudit('Licence','Licence DEACTIVATED — '+l.product+' ('+ctlHolderName(l)+')'); ctlSave(); logEvent('EntitlementChanged','Control: licence deactivated — '+l.product); toast('Licence deactivated.'); render(); });
}
function ctlLicenceRevoke(id){ var l=ctlLic(id); if(!l) return;
  ctlConfirm('Revoke this licence?', 'Revoke <b>'+esc(l.product)+'</b> ('+esc(ctlHolderName(l))+')? Revocation is permanent in this model — the licence cannot be reactivated. Its record and history are kept.', 'Revoke licence', function(){
    l.status='Revoked'; ctlLicHist(l,'Licence REVOKED — permanent'); ctlAudit('Licence','Licence REVOKED — '+l.product+' ('+ctlHolderName(l)+')'); ctlSave(); logEvent('EntitlementChanged','Control: licence revoked — '+l.product); toast('Licence revoked.'); render(); });
}
function ctlLicenceExpirySave(id){ var l=ctlLic(id); var el=document.getElementById('licExpDate'); if(!l||!el) return;
  var disp=el.value? ctlISOToDisp(el.value) : '—';
  if(disp===l.expires){ toast('Expiry unchanged.'); return; }
  var old=l.expires; l.expires=disp;
  ctlLicHist(l,'Expiry '+(disp==='—'?'removed (was '+old+')':'changed — '+old+' → '+disp));
  ctlAudit('Licence','Licence expiry '+(disp==='—'?'removed':'set to '+disp)+' — '+l.product+' (was '+old+')');
  ctlSave(); toast(disp==='—'?'Expiry removed.':'Expiry set to '+disp+'.'); render();
}
/* holder picker shared by the generate and assign forms */
function ctlHolderTargetOptions(type, selId){ if(type==='organisation') return CTL.orgs.map(function(o){ return '<option value="'+o.id+'"'+(selId===o.id?' selected':'')+'>'+esc(o.name)+'</option>'; }).join(''); if(type==='user') return CTL.users.map(function(x){ return '<option value="'+x.id+'"'+(selId===x.id?' selected':'')+'>'+esc(x.name)+' — '+esc(x.email)+'</option>'; }).join(''); return '<option value="">Unassigned — no holder</option>'; }
function ctlHolderTypeChg(){ var t=document.getElementById('lhType'), tg=document.getElementById('lhTarget'); if(!t||!tg) return; tg.innerHTML=ctlHolderTargetOptions(t.value,''); tg.disabled=(t.value==='none'); }
function ctlLicenceAssignForm(id){ var l=ctlLic(id); if(!l) return;
  var curType=l.holder? l.holderType : 'none';
  modal('<h2>Assign licence — '+esc(l.product)+'</h2><p class="small mut">A licence can be held by one organisation or one user, or left unassigned in the pool. Reassigning keeps the licence\u2019s seats, key and history.</p>'+
  '<div class="field"><label>Holder type</label><select id="lhType" onchange="ctlHolderTypeChg()"><option value="organisation"'+(curType==='organisation'?' selected':'')+'>Organisation</option><option value="user"'+(curType==='user'?' selected':'')+'>User</option><option value="none"'+(curType==='none'?' selected':'')+'>Unassigned</option></select></div>'+
  '<div class="field"><label>Holder</label><select id="lhTarget"'+(curType==='none'?' disabled':'')+'>'+ctlHolderTargetOptions(curType, l.holder||'')+'</select></div>'+
  '<div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlLicenceAssignSave(\''+l.id+'\')">Save assignment</button></div>');
}
function ctlLicenceAssignSave(id){ var l=ctlLic(id); if(!l) return; var t=document.getElementById('lhType').value, tg=document.getElementById('lhTarget').value;
  var oldName=ctlHolderName(l);
  if(t==='none'){ l.holder=null; l.holderType='none'; } else { l.holder=tg; l.holderType=t; }
  var newName=ctlHolderName(l);
  ctlLicHist(l,'Assignment changed — '+oldName+' → '+newName);
  ctlAudit('Licence','Licence assigned — '+l.product+': '+oldName+' → '+newName);
  ctlSave(); closeModal(); toast('Licence assigned to '+newName+'.'); render();
}
function ctlLicenceGenerateForm(){
  modal('<h2>Generate licence</h2><p class="small mut">A new key is generated in PF3D-XXXX-XXXX-XXXX format and stored in full in this owner-only console. The full key is revealed only after a one-time code verifies — sent by text by default, or by email as a backup if the text does not arrive. The licence starts Active; leave the holder unassigned to keep it in the pool.</p>'+
  '<div class="field"><label>Product</label><select id="lgProd"><option>PF3D Studio — Full Suite</option><option>PF3D Studio — Full Suite (personal)</option><option>PF3D Motorsport — Full Suite</option></select></div>'+
  '<div class="field"><label>Seats</label><input id="lgSeats" type="number" min="1" max="50" value="4"></div>'+
  '<div class="field"><label>Expiry date (blank = no expiry)</label><input id="lgExp" type="date"></div>'+
  '<div class="field"><label>Holder type</label><select id="lhType" onchange="ctlHolderTypeChg()"><option value="organisation">Organisation</option><option value="user">User</option><option value="none" selected>Unassigned</option></select></div>'+
  '<div class="field"><label>Holder</label><select id="lhTarget" disabled>'+ctlHolderTargetOptions('none','')+'</select></div>'+
  '<div id="lgErr" class="small bad"></div>'+
  '<div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlLicenceGenerateSave()">Generate licence</button></div>');
}
function ctlLicenceGenerateSave(){
  var prod=document.getElementById('lgProd').value, seats=Math.max(1,Math.min(50,Math.round(Number(document.getElementById('lgSeats').value))||1));
  var expEl=document.getElementById('lgExp'); var expires=expEl&&expEl.value? ctlISOToDisp(expEl.value) : '—';
  var t=document.getElementById('lhType').value, tg=document.getElementById('lhTarget').value;
  var raw=ctlGenKeyRaw();
  var nl={id:'lic'+Date.now().toString(36), product:prod, holderType:(t==='none'?'none':t), holder:(t==='none'?null:tg), seats:seats, expires:expires, status:'Active', key:raw, history:[]};
  for(var i=0;i<seats;i++) CTL.seats.push({id:'s'+Date.now().toString(36)+i, lic:nl.id, user:null, since:''});
  CTL.licences.push(nl); CTL.sel.lic=nl.id; CTL.licFilter='All';
  ctlLicHist(nl,'Licence generated — '+seats+' seats, '+(expires==='—'?'no expiry':'expires '+expires)+', holder: '+ctlHolderName(nl));
  ctlAudit('Licence','Licence generated — '+prod+', '+seats+' seats, holder '+ctlHolderName(nl)+', key '+ctlMaskKey(nl.key));
  ctlSave(); logEvent('EntitlementChanged','Control: licence generated — '+prod);
  modal('<h2>Licence generated</h2><p class="small">Key <b class="mono">'+ctlMaskKey(raw)+'</b> — stored in full in this owner-only console. The full key is revealed only after a one-time code verifies — sent by text by default, or by email as a backup if the text does not arrive.</p><p class="small mut">Product: '+esc(prod)+' · '+seats+' seats · Holder: '+esc(ctlHolderName(nl))+' · Expires: '+esc(expires)+'</p><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal();render()">Done</button></div>');
}
function ctlNextTx(){ var n=1043; CTL.tokens.ledger.forEach(function(e){ var m=e.id.match(/TX-(\d+)/); if(m&&Number(m[1])>=n) n=Number(m[1])+1; }); return 'TX-'+n; }
function ctlAdjustForm(){
  modal('<h2>Adjust token balance</h2><div class="field"><label>Amount (negative removes tokens)</label><input id="taAmt" type="number" value="1000"></div><div class="field"><label>Reason (goes in the ledger)</label><input id="taWhy" placeholder="e.g. goodwill credit — failed generation batch"></div><div id="taErr" class="small bad"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlAdjustSave()">Apply adjustment</button></div>');
}
function ctlAdjustSave(){ var amt=Math.round(Number(document.getElementById('taAmt').value)), why=document.getElementById('taWhy').value.trim();
  if(!amt||!why){ document.getElementById('taErr').textContent='An amount and a reason are both required — adjustments are never anonymous.'; return; }
  if(CTL.tokens.balance+amt<0){ document.getElementById('taErr').textContent='That would take the balance below zero.'; return; }
  CTL.tokens.balance+=amt; if(amt<0) CTL.tokens.monthUsed+=-amt;
  CTL.tokens.ledger.unshift({id:ctlNextTx(), when:ctlNow(), user:'u1', app:'—', action:'Manual adjustment — '+why, amt:amt, flag:''});
  ctlAudit('Token','Token balance adjusted by '+(amt>0?'+':'')+amt.toLocaleString()+' — '+why+' (balance now '+CTL.tokens.balance.toLocaleString()+')');
  ctlSave(); closeModal(); logEvent('EntitlementChanged','Control: token balance adjusted'); toast('Balance adjusted.'); render(); }
function ctlConsumeForm(){
  modal('<h2>Record consumption</h2><p class="small mut">Meter work done outside the apps (a scripted batch, a partner integration) against the balance. If the work ran under an issued token, pick it — recording the consumption counts as a use on that token\u2019s counter.</p><div class="field"><label>Application</label><select id="tcApp">'+customerApps().map(function(a){ return '<option>'+a.name+'</option>'; }).join('')+'</select></div><div class="field"><label>Token used (optional)</label><select id="tcTok"><option value="">— none —</option>'+CTL.tokens.keys.filter(function(k){ return ctlTokStatus(k)==='Active'; }).map(function(k){ return '<option value="'+k.id+'">'+k.id+' — '+esc(k.purpose||k.name||'')+'</option>'; }).join('')+'</select></div><div class="field"><label>Tokens used</label><input id="tcAmt" type="number" value="120" min="1"></div><div class="field"><label>What for</label><input id="tcWhy" placeholder="e.g. overnight batch render"></div><div id="tcErr" class="small bad"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlConsumeSave()">Record</button></div>');
}
function ctlConsumeSave(){ var app=document.getElementById('tcApp').value, amt=Math.round(Number(document.getElementById('tcAmt').value)), why=document.getElementById('tcWhy').value.trim();
  if(!amt||amt<1||!why){ document.getElementById('tcErr').textContent='Tokens used and a description are required.'; return; }
  var tokSel=document.getElementById('tcTok');
  if(!ctlConsumeTokens(app, amt, why, tokSel?tokSel.value:null)){ document.getElementById('tcErr').textContent='That exceeds the current balance ('+CTL.tokens.balance.toLocaleString()+').'; return; }
  ctlSave(); closeModal(); toast('Consumption recorded.'); render(); }
function ctlFlagClear(i){ var e=CTL.tokens.ledger[i]; if(!e) return;
  ctlConfirm('Clear this flag?', 'Clear the abuse flag on <b>'+e.id+'</b> ('+esc(e.action)+')? The ledger entry stays; only the flag is removed, and clearing it is audited.', 'Clear flag', function(){
    var f=e.flag; e.flag=''; ctlAudit('Security','Abuse flag cleared — '+e.id+': '+f); ctlSave(); toast('Flag cleared.'); render(); });
}
function ctlKeyIssue(){
  modal('<h2>Issue token</h2><p class="small mut">The token is issued for a named purpose, with its own expiry and a usage counter that starts at zero. It is shown masked here — in a production service the full token would be displayed once, at issue, and never stored in plain text.</p>'+
  '<div class="field"><label>Purpose (required — what is this token for?)</label><input id="tkPurpose" placeholder="e.g. Nightly batch conversion on the workshop PC"></div>'+
  '<div class="field"><label>Scope</label><select id="tkScope"><option value="read">read</option><option value="write" selected>write</option><option value="release">release</option></select></div>'+
  '<div class="field"><label>Holder</label><select id="tkUser">'+CTL.users.filter(function(x){return x.status==='Active';}).map(function(x){ return '<option value="'+x.id+'">'+esc(x.name)+' — '+esc(x.email)+'</option>'; }).join('')+'</select></div>'+
  '<div class="field"><label>Expiry date (blank = no expiry)</label><input id="tkExp" type="date"></div>'+
  '<div id="tkErr" class="small bad"></div>'+
  '<div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlKeyIssueSave()">Issue token</button></div>');
}
function ctlKeyIssueSave(){
  var purpose=document.getElementById('tkPurpose').value.trim();
  if(!purpose){ document.getElementById('tkErr').textContent='A purpose is required — tokens are never issued anonymously.'; return; }
  var scope=document.getElementById('tkScope').value, uid=document.getElementById('tkUser').value;
  var expEl=document.getElementById('tkExp'); var expires=expEl&&expEl.value? ctlISOToDisp(expEl.value) : '—';
  var id='pf3d_key_'+Math.random().toString(16).slice(2,5)+'…'+Math.random().toString(16).slice(2,6);
  CTL.tokens.keys.unshift({id:id, name:purpose, purpose:purpose, scope:scope, when:ctlFmtD(new Date()), expires:expires, status:'Active', uses:0, lastUsed:'—', user:uid});
  ctlAudit('Token','Token issued — '+id+' for “'+purpose+'” ('+scope+' scope, holder '+(ctlUser(uid)||{}).name+', '+(expires==='—'?'no expiry':'expires '+expires)+')');
  ctlSave(); closeModal(); logEvent('EntitlementChanged','Control: token issued'); toast('Token issued (shown masked — the full token is never stored).'); render();
}
function ctlTokenUse(id){ var k=null; CTL.tokens.keys.forEach(function(x){ if(x.id===id) k=x; }); if(!k||ctlTokStatus(k)!=='Active') return;
  k.uses=(k.uses||0)+1; k.lastUsed=ctlNow();
  ctlAudit('Token','Token used in the suite — '+k.id+' (“'+(k.purpose||k.name)+'”), use #'+k.uses);
  ctlSave(); toast('Use recorded — '+k.id+' has now been used '+k.uses+' time'+(k.uses===1?'':'s')+'.'); render();
}
function ctlKeyRevoke(id){ var k=null; CTL.tokens.keys.forEach(function(x){ if(x.id===id) k=x; }); if(!k) return;
  ctlConfirm('Revoke this token?', 'Revoke <b class="mono">'+k.id+'</b> — “'+esc(k.purpose||k.name||'')+'” ('+k.scope+' scope)? Anything using it stops at the next check. This cannot be undone — a replacement token can be issued.', 'Revoke token', function(){
    k.status='Revoked'; ctlAudit('Token','Token REVOKED — '+k.id+' (“'+(k.purpose||k.name)+'”, '+k.scope+' scope, '+(k.uses||0)+' uses recorded)'); ctlSave(); logEvent('EntitlementChanged','Control: token revoked'); toast('Token revoked.'); render(); });
}
function ctlSeatAssignForm(seatId){
  var seat=null; CTL.seats.forEach(function(s){ if(s.id===seatId) seat=s; }); if(!seat) return;
  var l=ctlLic(seat.lic); var cur=seat.user?ctlUser(seat.user):null;
  if(l && ctlLicStatus(l)!=='Active'){ modal('<h2>Assign seat — '+esc(l.product)+'</h2><p class="small">Seats on this licence cannot be assigned until it is Active — it is currently '+ctlLicStatus(l)+'. Reinstate or activate the licence first.</p><div class="row" style="justify-content:flex-end"><button class="primary" onclick="closeModal()">Close</button></div>'); return; }
  var free=CTL.users.filter(function(x){ return x.status==='Active' && !CTL.seats.some(function(s){ return s.user===x.id && s.lic===seat.lic; }); });
  modal('<h2>'+(cur?'Reassign seat':'Assign seat')+' — '+esc(l?l.product:'')+'</h2>'+(cur?'<p class="small mut">Currently held by '+esc(cur.name)+'.</p>':'')+'<div class="field"><label>Assign to</label><select id="saUser">'+(free.length?free.map(function(x){ return '<option value="'+x.id+'">'+esc(x.name)+' — '+esc(x.email)+'</option>'; }).join(''):'<option value="">No eligible users (all active users already hold a seat on this licence)</option>')+'</select></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" '+(free.length?'':'disabled')+' onclick="ctlSeatAssignSave(\''+seatId+'\')">Assign seat</button></div>');
}
function ctlSeatAssignSave(seatId){ var seat=null; CTL.seats.forEach(function(s){ if(s.id===seatId) seat=s; }); var uid=document.getElementById('saUser').value; if(!seat||!uid) return;
  var l=ctlLic(seat.lic), nu=ctlUser(uid), old=seat.user?ctlUser(seat.user):null;
  if(!l || ctlLicStatus(l)!=='Active'){ toast('That licence is '+(l?ctlLicStatus(l):'missing')+' — seats cannot be assigned until it is Active.'); return; }
  if(!nu || nu.status!=='Active'){ toast('Only Active users can hold a seat.'); return; }
  seat.user=uid; seat.since=ctlNow().split(' ').slice(0,3).join(' ');
  seat.history=seat.history||[]; seat.history.unshift({t:ctlNow(), what:'Seat '+(old?'reassigned':'assigned')+' to '+nu.name+(old?' (was '+old.name+')':'')+' on '+(l?l.product:'licence')});
  ctlAudit('Seat','Seat '+(old?'reassigned':'assigned')+' — '+nu.name+' on '+(l?l.product:'licence')+(old?' (was '+old.name+')':''));
  ctlSave(); closeModal(); logEvent('EntitlementChanged','Control: seat '+(old?'reassigned':'assigned')+' — '+nu.name); toast('Seat assigned to '+nu.name+'.'); render(); }
function ctlSeatRevoke(seatId){ var seat=null; CTL.seats.forEach(function(s){ if(s.id===seatId) seat=s; }); if(!seat||!seat.user) return;
  var u=ctlUser(seat.user), l=ctlLic(seat.lic);
  ctlConfirm('Release this seat?', 'Release the seat held by <b>'+esc(u?u.name:'')+'</b> on '+esc(l?l.product:'')+' back to the pool? The seat is free to assign again immediately, and the user loses access under this licence.', 'Release seat', function(){
    seat.user=null; seat.since=''; ctlAudit('Seat','Seat RELEASED to pool — '+(u?u.name:'')+' on '+(l?l.product:'')); ctlSave(); logEvent('EntitlementChanged','Control: seat released — '+(u?u.name:'')); toast('Seat released back to the pool.'); render(); });
}
function ctlDeviceForm(){
  modal('<h2>Register a device</h2><p class="small mut">Registration creates the device as Pending — approval is a separate audited step under Security, and only an approved device can hold a seat.</p><div class="field"><label>Device name</label><input id="dvName" placeholder="e.g. Laptop — studio desk"></div><div class="field"><label>Type</label><select id="dvType"><option>Desktop</option><option>Laptop</option><option>Mobile</option><option>Tablet</option></select></div><div class="field"><label>User</label><select id="dvUser">'+CTL.users.filter(function(x){return x.status==='Active';}).map(function(x){ return '<option value="'+x.id+'">'+esc(x.name)+'</option>'; }).join('')+'</select></div><div id="dvErr" class="small bad"></div><div class="row" style="justify-content:flex-end"><button onclick="closeModal()">Cancel</button><button class="primary" onclick="ctlDeviceSave()">Activate device</button></div>');
}
function ctlDeviceSave(){ var name=document.getElementById('dvName').value.trim(), type=document.getElementById('dvType').value, uid=document.getElementById('dvUser').value;
  if(!name){ document.getElementById('dvErr').textContent='Give the device a name.'; return; }
  var n=CTL.devices.filter(function(d){ return d.user===uid&&d.status==='Active'; }).length;
  if(n>=CTL.policies.deviceLimit){ document.getElementById('dvErr').textContent='That user already has '+n+' active devices — the policy limit is '+CTL.policies.deviceLimit+'. Deactivate one first.'; return; }
  var nd={id:'d'+Date.now().toString(36), name:name, user:uid, type:type, act:'—', last:'—', status:'Pending', approval:'Pending'};
  CTL.devices.push(nd); CTL.sel.device=nd.id;
  ctlAudit('Device','Device registered — '+name+' ('+type+') for '+(ctlUser(uid)||{}).name+' (pending approval)'); ctlSave(); closeModal(); toast('Device registered — pending approval.'); render(); }
function ctlDeviceDeactivate(id){ var d=ctlDev(id); if(!d) return;
  ctlConfirm('Deactivate this device?', 'Deactivate <b>'+esc(d.name)+'</b>? It loses access at the next entitlement check. The record is kept and the device can be reactivated.', 'Deactivate device', function(){
    d.status='Deactivated'; ctlAudit('Device','Device deactivated — '+d.name+' ('+(ctlUser(d.user)||{}).name+')'); ctlSave(); logEvent('EntitlementChanged','Control: device deactivated — '+d.name); toast('Device deactivated.'); render(); });
}
function ctlDeviceActivate(id){ var d=ctlDev(id); if(!d) return; d.status='Active'; d.approval='Approved'; d.last='Today'; ctlAudit('Device','Device reactivated — '+d.name); ctlSave(); toast('Device reactivated.'); render(); }
function ctlAlertSet(i, st){ var a=CTL.alerts[i]; if(!a) return; a.status=st; ctlAudit('Security','Alert '+a.id+' marked '+st.toLowerCase()+' — '+a.text.slice(0,80)+'…'); ctlSave(); toast('Alert '+a.id+' '+st.toLowerCase()+'.'); render(); }
/* sessions are recorded by ctlRecordSession (F6) and evaluated by ctlEvalSessions */
function ctlSessionRevoke(id){ var s=null; CTL.sessions.forEach(function(x){ if(x.id===id) s=x; }); if(!s||s.status!=='Active') return;
  var su=ctlUser(s.user);
  ctlConfirm('Revoke this session?', 'Revoke session <b class="mono">'+s.id+'</b> — '+(su?esc(su.name):'')+' on '+esc(s.device)+'?'+(s.current?' <b>This is this browser\u2019s session</b> — revoking it signs you out and locks PF3DControl immediately.':''), 'Revoke session', function(){
    s.status='Revoked'; s.last=ctlNow();
    ctlAudit('Security','Session REVOKED — '+s.id+', '+(su?su.name:'')+' on '+s.device+(s.current?' (this browser — console locked)':''));
    ctlSave(); logEvent('EntitlementChanged','Control: session revoked — '+s.id);
    if(s.current){ ownerOut(); } else { toast('Session revoked.'); render(); } });
}
function ctlDeviceApprove(id){ var d=ctlDev(id); if(!d) return; d.approval='Approved'; if(d.status==='Pending'){ d.status='Active'; d.act=ctlFmtD(new Date()); d.last='Today'; }
  ctlAudit('Device','Device APPROVED — '+d.name+' ('+(ctlUser(d.user)||{}).name+')'); ctlSave(); logEvent('EntitlementChanged','Control: device approved — '+d.name); toast('Device approved and activated.'); render(); }
function ctlDeviceRevokeApproval(id){ var d=ctlDev(id); if(!d) return;
  ctlConfirm('Revoke this device\u2019s approval?', 'Revoke approval for <b>'+esc(d.name)+'</b>? The device is deactivated and loses access at the next entitlement check. The record is kept, and approval can be granted again from the Devices workflow.', 'Revoke approval', function(){
    d.approval='Revoked'; d.status='Deactivated'; ctlAudit('Device','Device approval REVOKED — '+d.name+' ('+(ctlUser(d.user)||{}).name+')'); ctlSave(); logEvent('EntitlementChanged','Control: device approval revoked — '+d.name); toast('Device approval revoked.'); render(); });
}
function ctlPoliciesSave(){
  var g=function(id, min, max, dflt){ var v=Math.round(Number(document.getElementById(id).value)); return isNaN(v)?dflt:Math.max(min,Math.min(max,v)); };
  var P=CTL.policies, before=JSON.stringify(P);
  P.concurrent=g('polConc',1,8,P.concurrent); P.offlineGraceDays=g('polGrace',0,30,P.offlineGraceDays); P.sessionHours=g('polSess',1,72,P.sessionHours); P.deviceLimit=g('polDev',1,10,P.deviceLimit); P.ratePerMin=g('polRate',1,600,P.ratePerMin); P.tokenMonthLimit=g('polTok',0,1000000,P.tokenMonthLimit);
  P.requireMfaAdmins=document.getElementById('polMfa').value==='1';
  CTL.tokens.monthLimit=P.tokenMonthLimit;
  if(JSON.stringify(P)!==before){ ctlAudit('Policy','Policies updated — concurrent '+P.concurrent+'/seat · offline grace '+P.offlineGraceDays+'d · session '+P.sessionHours+'h · devices '+P.deviceLimit+'/user · rate '+P.ratePerMin+'/min · token limit '+P.tokenMonthLimit.toLocaleString()+' · MFA admins '+(P.requireMfaAdmins?'required':'not required')); logEvent('EntitlementChanged','Control: policies updated'); }
  ctlSave(); toast('Policies saved.'); render();
}
function ctlSelfNameSave(){ var v=document.getElementById('selfName').value.trim(); var me=ctlUser('u1'); if(!v||!me||v===me.name) return;
  ctlAudit('User','Profile updated — display name "'+me.name+'" → "'+v+'" (self-service)'); me.name=v; ctlSave(); toast('Display name saved.'); render(); }
/* ---- what a non-entitled app shows: an explanation, never a dead end ---- */
var ctlDenyLog={};
function viewAppUnavailable(app){
  var key=app.id, now=Date.now();
  if(!ctlDenyLog[key] || now-ctlDenyLog[key]>60000){ ctlDenyLog[key]=now; ctlAudit('Entitlement','Entitlement decision — access to '+app.name+' DENIED for Paul Hesketh (not on licence)'); }
  var me=ctlUser('u1');
  var blk=ctlLicenceBlockReason();
  var reason=me&&me.status!=='Active' ? 'Your account is currently '+me.status.toLowerCase()+' in PF3DControl, so no applications are available until it is re-enabled.' : blk ? 'No licence covering your account is currently Active — your licence \u201c'+blk.product+'\u201d is '+blk.status+'. Reinstate or renew it in PF3DControl to restore access.' : 'Your current licence does not include this application. Entitlements are held centrally in PF3DControl and checked by every app when it opens.';
  var rail=[{title:'Licence',items:[{id:'why',label:'Why am I seeing this?'}]}];
  var center='<h2 style="font-size:19px;margin-bottom:6px">'+app.name+' is not on your licence</h2><p style="color:var(--ink2);max-width:640px">'+reason+'</p>'+
  '<div class="card" style="max-width:640px;margin-top:12px"><h3>Included in</h3><p class="small" style="color:var(--ink2)">PF3D Studio — Full Suite — the licence administered in PF3DControl → Products & entitlements. You currently have '+ctlEntitledCount('u1')+' of '+customerApps().length+' applications entitled.</p><div class="row" style="margin-top:10px"><button class="primary" onclick="openApp(\'studio\')">Back to suite home</button><button onclick="openAccount()">View my licences</button>'+(S.owner?'<button onclick="openApp(\'control\')">Open PF3DControl</button>':'')+'</div></div>'+
  '<p class="small mut" style="margin-top:12px;max-width:640px">This decision has been written to the PF3DControl audit trail. If you believe it is wrong, the licence holder can change it in the entitlement matrix — the change takes effect immediately, everywhere.</p>';
  var insp=inspSection('Entitlement state','<p class="small">This app: <b class="bad">not entitled</b><br>Checked against: PF3DControl (sole licensing authority)<br>Your entitled apps: '+ctlEntitledCount('u1')+' of '+customerApps().length+'</p>');
  return wsFrame(app, rail, center, insp);
}
