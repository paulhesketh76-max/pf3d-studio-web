/* ================= PF3DOptimise ================= */
var OPT={ran:false, pts:[]};
function stressModel(){ var m=S.model; if(!m||!m.dims) return null;
  if(m.section) return {span:m.section.span, b:m.section.b, h:m.section.h, overridden:true};
  return {span:m.dims[0], b:m.dims[1], h:m.dims[2], overridden:false}; }
function beamCheck(mat, load, sec){ if(!sec) sec=stressModel(); if(!sec) return null;
  var L=sec.span, b=sec.b, h=sec.h, F=load;
  var I=b*Math.pow(h,3)/12, M=F*L, sigma=M*(h/2)/I, E=mat.modulus*1000, defl=F*Math.pow(L,3)/(3*E*I), sf=mat.yield/sigma;
  return {L:L, b:b, h:h, I:I, sigma:sigma, defl:defl, sf:sf}; }
function optStudy(){ var m=S.model; if(!m||!m.tris||!m.dims) return [];
  var mat=matById(proj().material), sm=stressModel(); if(!sm) return [];
  var base=beamCheck(mat, STR.load, sm); if(!base) return [];
  var baseMass=m.vol/1000*mat.density;
  var hfs=[0.75,0.9,1.0,1.1,1.25,1.4], bfs=[0.85,1.0,1.15,1.3], pts=[];
  hfs.forEach(function(hf){ bfs.forEach(function(bf){
    var sec={span:sm.span, b:sm.b*bf, h:sm.h*hf};
    var r=beamCheck(mat, STR.load, sec); if(!r) return;
    var mass=baseMass*(r.b*r.h)/(sm.b*sm.h);
    pts.push({hf:hf, bf:bf, mass:mass, stiff:100*r.I/base.I, sf:r.sf, sigma:r.sigma, defl:r.defl});
  }); });
  pts.forEach(function(p){ p.pareto = !pts.some(function(q){ return q!==p && q.mass<=p.mass && q.stiff>=p.stiff && (q.mass<p.mass || q.stiff>p.stiff); }); });
  return pts; }
RENDER.optimise=function(app){
  var rail=[{title:'PF3DOptimise',items:[{id:'study',label:'Parameter study'},{id:'pareto',label:'Pareto front'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DOptimise','run a parameter study on it')+'</div>';
    insp=inspSection('Study','<p class="small mut">No model loaded — the study needs the shared model and Stress\'s beam check.</p>'+modelUploadBtn());
    return wsFrame(app, rail, center, insp); }
  var pts=optStudy(), mat=matById(proj().material), sm=stressModel();
  var par=pts.filter(function(p){return p.pareto;});
  var mMin=Math.min.apply(null,pts.map(function(p){return p.mass;})), mMax=Math.max.apply(null,pts.map(function(p){return p.mass;}));
  var sMin=Math.min.apply(null,pts.map(function(p){return p.stiff;})), sMax=Math.max.apply(null,pts.map(function(p){return p.stiff;}));
  var mPad=(mMax-mMin)*0.15||1, sPad=(sMax-sMin)*0.15||1;
  var chart='<svg viewBox="0 0 560 300" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Pareto scatter: mass versus stiffness">'
    +'<line x1="55" y1="255" x2="535" y2="255" stroke="#3a3f47"/><line x1="55" y1="255" x2="55" y2="25" stroke="#3a3f47"/>'
    +'<text x="295" y="285" fill="#8b929c" font-size="12" text-anchor="middle">Mass (g) →</text><text x="18" y="140" fill="#8b929c" font-size="12" transform="rotate(-90 18 140)" text-anchor="middle">Stiffness index →</text>'
    + pts.map(function(p){ var cx=55+(p.mass-(mMin-mPad))/((mMax+mPad)-(mMin-mPad))*460, cy=255-(p.stiff-(sMin-sPad))/((sMax+sPad)-(sMin-sPad))*215; return '<circle cx="'+fmt(cx,0)+'" cy="'+fmt(cy,0)+'" r="'+(p.pareto?6:4)+'" fill="'+(p.pareto?'#ff7a1a':'#5a6068')+'" '+(p.pareto?'stroke="#ffb03a" stroke-width="1.5"':'')+'><title>section h ×'+p.hf+' · b ×'+p.bf+' · '+fmt(p.mass,1)+' g · stiffness '+fmt(p.stiff,0)+' · SF '+fmt(p.sf,2)+'</title></circle>'; }).join('')+'</svg>';
  var bestSF=par.slice().sort(function(a,b){return b.sf-a.sf;})[0];
  if(S.step.optimise==='study'){ center='<h2 style="font-size:17px;margin-bottom:8px">Parameter study — '+esc(S.model.name)+'</h2><p class="small mut">Variables: the beam section Stress actually uses — section height ×0.75–1.4 and width ×0.85–1.3 on the measured section ('+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm, span '+fmt(sm.span,1)+' mm). Wall thickness is not a variable: an uploaded mesh has no measured wall feature, so the study varies the section instead of pretending otherwise. Every response is Stress\'s beamCheck at the current load ('+STR.load+' N, '+mat.name+'); mass scales the loaded model\'s measured mass by the section-area ratio — a study estimate, not a re-mesh. Change the load in PF3DStress and re-run: the safety factors move with it.</p>'+chart+'<div class="row" style="margin-top:10px"><button class="primary" onclick="OPT.ran=true;logEvent(\'AnalysisCompleted\',\'Optimise: parameter study re-run ('+pts.length+' points via beamCheck at '+STR.load+' N)\');render()">Re-run study</button><span class="small mut">Papaya points = Pareto-optimal (no lighter-and-stiffer rival).</span></div>';
    insp=inspSection('Sensitivity','<p class="small">Section height dominates stiffness (I ∝ b·h³): the tallest candidate is '+fmt(sMax/sMin,1)+'× stiffer than the shallowest. '+(bestSF? 'Strongest Pareto point: h ×'+bestSF.hf+', b ×'+bestSF.bf+' → SF '+fmt(bestSF.sf,2)+' at '+STR.load+' N, '+fmt(bestSF.mass,1)+' g. Applying it (Pareto step) writes a section override into the shared model — Stress reads it immediately.':'')+'</p>')+inspSection('Scope','<p class="small mut">Parameter studies + sensitivity are this build. Full topology optimisation is a later phase, labelled as such in the brief.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Pareto front — '+esc(S.model.name)+'</h2><table><thead><tr><th>Section h ×</th><th>Section b ×</th><th>Mass g (est.)</th><th>Stiffness</th><th>Safety factor</th><th></th></tr></thead><tbody>'+par.map(function(p,i){ return '<tr><td class="mono">'+p.hf+'</td><td class="mono">'+p.bf+'</td><td class="mono">'+fmt(p.mass,1)+'</td><td class="mono">'+fmt(p.stiff,0)+'</td><td class="mono">'+fmt(p.sf,2)+'</td><td><button class="small" onclick="optApply('+i+')">Apply section h ×'+p.hf+' · b ×'+p.bf+'</button></td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Applying a Pareto point writes a section override into the shared model (S.model.section) and emits a GeometryUpdated event — PF3DStress reads the new section at once, and downstream results go stale until re-run.</p>';
    insp=inspSection('Reading the front','<p class="small mut">Every point on the front is a legitimate trade-off; the app presents them, the engineer chooses. There is no single “optimum” without a stated objective weighting.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function optApply(i){ var par=optStudy().filter(function(p){return p.pareto;}); var p=par[i]; if(!p||!S.model) return; var sm=stressModel(); if(!sm) return;
  S.model.section={span:sm.span, b:sm.b*p.bf, h:sm.h*p.hf}; S.model.editRev=(S.model.editRev||0)+1;
  if(typeof STR!=='undefined') STR.stale=true;
  saveLocal(); logEvent('GeometryUpdated','Optimise: section override applied — b '+fmt(S.model.section.b,1)+' mm · h '+fmt(S.model.section.h,1)+' mm (Pareto point h ×'+p.hf+', b ×'+p.bf+', SF '+fmt(p.sf,2)+')');
  toast('Section override applied to the shared model — open PF3DStress and it uses the new section.'); openApp('stress'); }

