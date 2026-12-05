function designParams(){ if(S.design){ var d=S.design; return {w:d.w,d:d.d,t:(d.t==null?10:d.t),holeDia:d.holeDia,boreDia:d.boreDia,cboreDia:d.cboreDia,cboreDepth:d.cboreDepth,bossDia:d.bossDia,bossH:d.bossH,domeR:d.domeR,holeInset:d.holeInset}; }
  if(S.model && S.model.params) return S.model.params;
  if(S.model) return {w:S.model.dims[0], d:S.model.dims[1], t:S.model.dims[2], holeDia:0, boreDia:0, cboreDia:0, cboreDepth:0, bossDia:0, bossH:0, domeR:0, holeInset:0};
  return null; }
var DSN={ rtab:'features', sel:'F1', mode:'model', sketch:'SK-01', doc:'part', view:'iso', display:'edges', section:false, planes:true, rollback:6, suppr:{}, hl:null,
  cond:{F1:'Blind',F3:'Blind'}, padRev:false, padMid:false, padDraftOn:false, padDraft:2, bossMid:false, bossDraftOn:false, bossDraft:1.5, mergeF3:true,
  hw:{type:'Counterbore', std:'ISO Metric', size:'M8', fit:'Normal', end:'Through All', blind:8, angle:90, thread:false},
  added:[], xp:{}, surfs:[], surfN:0, skTool:'Select', sk03Fixed:false, cfg:'Standard', meas:{a:'BBox corner (NE top)', b:'Origin'}, imported:null, bodies:[], bodyN:0 };
DSN.cfg='As loaded';
/* Features the user creates from the ribbon (Fillet, Shell, patterns, Mirror,
   Sweep, Loft, Rib, Extruded Cut) — appended to the tree like any SolidWorks /
   Onshape feature, with their own parameters, rollback and suppression. */
var DSN_XDEF={
 fillet:{name:'Fillet — Plate Edges', type:'Fillet', desc:'Constant-radius fillet on the plate edges.', def:{r:2}},
 shell:{name:'Shell — Hollow Plate', type:'Shell', desc:'Hollows the plate to a uniform wall, open at the top face.', def:{wall:2}},
 circpat:{name:'Circular Pattern — Bolt Circle', type:'Circular pattern', desc:'Holes patterned on a bolt circle about the bore axis.', def:{bcDia:92, n:6, dia:6}},
 mirror:{name:'Mirror — Dome', type:'Mirror', desc:'Mirrors the F5 dome across the Right (YZ) plane.', def:{}},
 sweep:{name:'Sweep — Edge Bead', type:'Sweep', desc:'The SK-02 circular profile swept along the front plate edge.', def:{dia:6}},
 loft:{name:'Loft — Tapered Stud', type:'Loft', desc:'Loft between two circles — a tapered stud on the plate.', def:{bd:18, td:10, h:16}},
 rib:{name:'Rib — Stiffening Web', type:'Rib', desc:'Thin stiffening web standing on the plate top face.', def:{th:3, h:12, len:80}},
 cut:{name:'Extruded Cut — Slot', type:'Extruded cut', desc:'Rectangular through cut (Through All) from a sketch profile on the top face.', def:{w:36, l:14, x:0, y:-20}}
};
function dsnAllFeats(){ return DSN_FEATS.concat(DSN.added); }
function dsnFeat(id){ var a=dsnAllFeats(); for(var i=0;i<a.length;i++) if(a[i].id===id) return a[i]; return null; }
function dsnOn(f){ return !!f && f.i<=DSN.rollback && !DSN.suppr[f.id]; }
function dsnActiveCount(){ return dsnAllFeats().filter(dsnOn).length; }
function dsnFeatCount(){ return dsnAllFeats().length; }
function dsnDof(sk){ var s=DSN_SK[sk]; if(!s) return '—'; if(sk==='SK-03' && DSN.sk03Fixed) return 'Fully constrained · 0 DoF'; return s.dof; }
function dsnCons(sk){ if(!DSN_SK[sk]) return []; var c=DSN_SK[sk].cons.slice(); if(sk==='SK-03' && DSN.sk03Fixed) c.push('Fix — arc centre fixed on the revolve axis (added by you)'); return c; }
var DSN_FEATS_TEMPLATE=[
 {i:1,id:'F1',name:'Pad — Base Plate',type:'Extrude',sketch:'SK-01',desc:'Base plate padded from SK-01 on the Top plane.'},
 {i:2,id:'F2',name:'Hole — Bore + Counterbore',type:'Hole',sketch:'SK-01',desc:'Through bore with a counterbore from the top face, Hole Wizard style.'},
 {i:3,id:'F3',name:'Boss — Extruded Boss/Base',type:'Extrude',sketch:'SK-02',desc:'Circular boss padded from SK-02, concentric with the bore.'},
 {i:4,id:'F4',name:'Pattern — Corner Holes ×4',type:'Linear pattern',sketch:'SK-01',desc:'Four corner holes patterned from the SK-01 positions, inset from both edges.'},
 {i:5,id:'F5',name:'Dome — Revolved Boss/Base',type:'Revolve',sketch:'SK-03',desc:'Spherical dome revolved from the SK-03 arc profile.'},
 {i:6,id:'F6',name:'Chamfer — Edge Break',type:'Chamfer',desc:'Equal-distance chamfer breaking the plate edges.'}
];
var DSN_FEATS=[];
var DSN_SK_TEMPLATE={
 'SK-01':{name:'SK-01 — Base Profile',plane:'Top (XY)',ents:'Rectangle · 5 circles · 2 centrelines',dof:'Fully constrained · 0 DoF',dofOk:true,cons:['Coincident — rectangle corners ×4','Horizontal / Vertical — rectangle edges','Equal — corner hole diameters ×4','Symmetric — holes about both centrelines','Concentric — bore and counterbore','Driving dimensions — W, D, hole Ø, bore Ø, cbore Ø, inset']},
 'SK-02':{name:'SK-02 — Boss Profile',plane:'Boss face',ents:'1 circle · centre point on the bore axis',dof:'Fully constrained · 0 DoF',dofOk:true,cons:['Concentric — circle to the bore axis','Driving dimension — boss Ø']},
 'SK-03':{name:'SK-03 — Dome Profile',plane:'Dome tangent',ents:'Arc · tangent line · revolve axis',dof:'Under-constrained · 1 DoF — flagged',dofOk:false,cons:['Tangent — arc to the plate top line','Coincident — arc end on the axis','Driving dimension — dome R']}
};
var DSN_SK={};
function designVol(){ if(!S.design) return S.model? S.model.vol : 0; var p=designParams(); var v=p.w*p.d*p.t;
  if(DSN.padDraftOn) v*=Math.max(.6,1-Math.tan(DSN.padDraft*Math.PI/180)*p.t*(1/p.w+1/p.d));
  if(dsnOn(DSN_FEATS[3])) v-=4*Math.PI*Math.pow(p.holeDia/2,2)*p.t;
  var bossOn=dsnOn(DSN_FEATS[2]), bAbove=bossOn? (DSN.bossMid? p.bossH/2 : p.bossH) : 0, hw=DSN.hw;
  if(dsnOn(DSN_FEATS[1])){ var borePlate=(hw.end==='Blind'? Math.max(0,Math.min(hw.blind-bAbove,p.t)) : p.t);
    v-=Math.PI*Math.pow(p.boreDia/2,2)*borePlate;
    if(hw.type==='Counterbore') v-=Math.PI*(Math.pow(p.cboreDia/2,2)-Math.pow(p.boreDia/2,2))*p.cboreDepth;
    else if(hw.type==='Countersink') v-=Math.PI*p.cboreDepth*(Math.pow(p.cboreDia/2,2)+p.cboreDia/2*p.boreDia/2-2*Math.pow(p.boreDia/2,2))/3; }
  if(bossOn){ v+=Math.PI*Math.pow(p.bossDia/2,2)*bAbove; if(DSN.bossDraftOn) v-=Math.PI*p.bossH*Math.pow(p.bossDia/2,2)*.18;
    if(dsnOn(DSN_FEATS[1])) v-=Math.PI*Math.pow(p.boreDia/2,2)*(hw.end==='Blind'? Math.min(hw.blind,bAbove) : bAbove); }
  if(dsnOn(DSN_FEATS[4])) v+=(2/3)*Math.PI*Math.pow(p.domeR,3)*0.35;
  DSN.added.forEach(function(f){ if(!dsnOn(f)) return; var x=DSN.xp[f.id]||{};
    if(f.kind==='fillet') v-=(2*(p.w+p.d)*p.t*.21*Math.pow(x.r,2))/Math.max(p.t,1)*1.0 + 0;
    else if(f.kind==='shell') v-=Math.max(0,(p.w-2*x.wall))*Math.max(0,(p.d-2*x.wall))*Math.max(0,(p.t-x.wall));
    else if(f.kind==='circpat') v-=x.n*Math.PI*Math.pow(x.dia/2,2)*p.t;
    else if(f.kind==='mirror' && dsnOn(DSN_FEATS[4])) v+=(2/3)*Math.PI*Math.pow(p.domeR,3)*0.35;
    else if(f.kind==='sweep') v+=0.5*Math.PI*Math.pow(x.dia/2,2)*p.w*.92;
    else if(f.kind==='loft') v+=Math.PI*x.h*(Math.pow(x.bd/2,2)+x.bd/2*x.td/2+Math.pow(x.td/2,2))/3;
    else if(f.kind==='rib') v+=x.len*x.th*x.h*.82;
    else if(f.kind==='cut') v-=x.w*x.l*p.t; });
  return Math.max(500,v); }
