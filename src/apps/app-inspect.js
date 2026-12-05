/* ================= PFInspect ================= */
var INS={tol:0.10};
VP_BUILD.inspect=function(vp){ if(S.model&&S.model.tris&&S.model.tris.length) vp.scene.add(modelGroup(0xb9bec6)); };
function inspNominalRows(){ var m=S.model; if(!m||!m.dims) return [];
  var rows=[['Overall length (X)', m.dims[0]],['Overall width (Y)', m.dims[1]],['Overall height (Z)', m.dims[2]]];
  if(m.params){ var p=m.params; rows.push(['Plate thickness', p.t],['Bore Ø', p.boreDia],['Counterbore Ø', p.cboreDia],['Boss Ø', p.bossDia],['Hole Ø', p.holeDia],['Hole pitch X', (p.w-2*(p.holeInset||14))],['Hole pitch Y', (p.d-2*(p.holeInset||14))],['Dome radius', p.domeR]); }
  return rows; }
function inspReportId(){ var d=new Date(); function z(n){ return String(n).padStart(2,'0'); } return 'IR-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes()); }
RENDER.inspect=function(app){
  var step=S.step.inspect, hasM=modelLoaded(), m=S.model;
  var rail=[{title:'PFInspect',items:[{id:'deviation',label:'Deviation map'},{id:'measure',label:'Measurements'},{id:'gdt',label:'GD&T'},{id:'report',label:'Report'}]}];
  var rows=inspNominalRows();
  var center='', insp='';
  var noMeas='<p class="small mut" style="margin-top:8px">No measured data — Inspect has no scan/measurement intake in this build, so measured values and verdicts are not computed. Nominals come from the loaded model.</p>';
  if(step==='deviation'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','inspect it against a scan or measurement set')+'</div>'; }
    else { center='<div class="vp" data-vp="inspect" style="height:340px"><div class="vphint">'+esc(m.name)+' — no deviation colouring: no scan/measurement set is loaded, and this build does not synthesise one</div></div><div class="field" style="max-width:300px;margin-top:12px"><label>Tolerance ± (mm)</label><input type="number" step="0.01" min="0.02" max="0.5" value="'+INS.tol+'" onchange="INS.tol=Number(this.value);render()"></div>'+kv([['Points compared','— no measured data'],['Mean deviation','—'],['RMS','—'],['Max','—'],['Within tolerance','— uncomputed']])+noMeas; }
    insp=inspSection('Alignment','<p class="small mut">Deviation needs two things this build does not yet have: a scan/measurement set for the loaded model and an alignment to it. Until that intake exists, Inspect reports nominals only — it does not borrow Reverse\'s (also unbuilt) deviation step.</p>')+inspSection('Upload','<p class="small mut">The model under inspection is the shared uploaded model.</p>'+modelUploadBtn()); }
  else if(step==='measure'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','inspect it')+'<p class="small mut" style="margin-top:6px">Upload a model and a scan/measurement set to inspect — the measurement intake is not built yet, so even with a model the measured column stays empty.</p></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Measurements — nominals from '+esc(m.name)+' (tolerance ±'+INS.tol+' mm)</h2><table><thead><tr><th>Feature</th><th>Nominal</th><th>Measured</th><th>Deviation</th><th>Verdict</th></tr></thead><tbody>'+rows.map(function(r){ return '<tr><td><b>'+r[0]+'</b></td><td class="mono">'+fmt(r[1])+'</td><td class="mono">—</td><td class="mono">—</td><td><span class="mut">Not computed</span></td></tr>'; }).join('')+'</tbody></table>'+noMeas; }
    insp=inspSection('Instruments','<p class="small mut">Nominals are measured from the loaded model (bounding box'+(m&&m.params?', plus the restored PF3D parameters':'')+'). Measured values arrive only with a scan/measurement intake, which is not built.</p>'); }
  else if(step==='gdt'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','run GD&T checks on it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">GD&T checks — '+esc(m.name)+'</h2><div class="card"><p class="small" style="color:var(--ink2)">No GD&T actuals can be computed: characteristics (flatness, position, concentricity…) are measured from a scan/measurement set against datums, and Inspect has no measurement intake in this build. Datum definitions return with the Reverse reconstruction; nothing is carried over from a sample part.</p></div>'; }
    insp=inspSection('Datums','<p class="small mut">No datum reference frame is defined for the loaded model yet — it comes from a reconstruction or a measurement set, neither of which exists in this build.</p>'); }
  else { var rid=inspReportId();
    if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','report on it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Inspection report</h2><div class="card"><h3>Report '+rid+' — '+esc(m.name)+'</h3><p class="small" style="color:var(--ink2)">A signable report needs measured data. This build can list the nominals (Measurements step) but has no measurements to sign off, so sign-off is disabled rather than attaching an empty report to a Vault release. The CSV export carries the real nominal table.</p><div class="row"><button class="primary" disabled title="Needs measured data — no measurement set is loaded">Sign off & attach to Vault release</button><button onclick="inspCSV()">Download measurements (CSV)</button></div><div id="insOut"></div></div>'; }
    insp=inspSection('Sign-off','<p class="small mut">Sign-off writes an <span class="mono">InspectionCompleted</span> event with author and timestamp — once a measurement set exists to sign.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function inspCSV(){ var rows=inspNominalRows(); if(!rows.length){ toast('No model loaded — nothing to export.'); return; }
  var out='feature,nominal,measured,deviation\n'+rows.map(function(r){ return '"'+r[0]+'",'+fmt(r[1])+',,'; }).join('\n')+'\n';
  download('inspection-measurements.csv', out, 'text/csv'); logEvent('InspectionCompleted','Measurement CSV exported — nominals from '+(S.model?S.model.name:'')+'; measured column empty (no measurement intake)'); }
function inspSign(){ toast('Sign-off needs measured data — Inspect has no scan/measurement intake in this build, so there is no report to sign.'); }
