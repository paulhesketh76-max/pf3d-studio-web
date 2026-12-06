/* ================= PF3DReverse ================= */
var REV = { file:null, recognised:false, accepted:{}, tol:0.10, fixture:null, feature:{}, showTests:false, recognition:null, recSoupHash:null, reconstruction:null, kernel:null, prevDesign:null };
/* Repo test fixtures — tests/fixtures/geometry/ in paulhesketh76-max/PFStudio.
   Same designs, recreated as web qualification test cases (repo is private; files are not fetched). */
var FIXTURES = {
 'cube.stl':      { tris:12,   rows:[['File parses','Pass','Binary STL, 12 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted as Solid-profile input']] },
 'cube.3mf':      { tris:12,   rows:[['File parses','Pass','Valid 3MF package, units declared (mm)'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted as Solid-profile input']] },
 'torus.stl':     { tris:1536, rows:[['File parses','Pass','Binary STL, 1,536 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0 — closed solid (genus 1 is valid)'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent outward'],['Verdict','Pass','Accepted — a hole through a part is topology, not damage']] },
 'open_box.stl':  { tris:10,   rows:[['File parses','Pass','Binary STL, 10 triangles'],['Connected components','Pass','1 component'],['Boundary edges','Fail','4 open boundary edges — box has no lid'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent'],['Verdict','Fail','Rejected as closed-solid input under the Solid profile; permitted under Surface profile with this warning attached']] },
 'two_islands.obj':{ tris:24,  rows:[['File parses','Pass','OBJ, 2 shells'],['Connected components','Warn','2 disconnected components — qualify each separately'],['Boundary edges','Pass','0 per component'],['Non-manifold edges','Pass','0'],['Degenerate faces','Pass','0'],['Normals / winding','Pass','Consistent per component'],['Verdict','Warn','Accepted with warning — components listed individually, never silently merged']] },
 'degenerate.obj':{ tris:14,   rows:[['File parses','Pass','OBJ parsed'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0'],['Non-manifold edges','Pass','0'],['Degenerate faces','Fail','2 zero-area triangles (repeated vertices)'],['Normals / winding','Warn','2 faces have no computable normal'],['Verdict','Fail','Rejected as Solid-profile input; heals belong in PF3DRepair on a derivative, never on import']] },
 'non_manifold.obj':{ tris:16, rows:[['File parses','Pass','OBJ parsed'],['Connected components','Pass','1 component'],['Boundary edges','Pass','0'],['Non-manifold edges','Fail','1 edge shared by 3 faces'],['Degenerate faces','Pass','0'],['Normals / winding','Warn','Ambiguous at the shared edge'],['Verdict','Fail','Rejected as Solid-profile input with the offending edge identified']] },
 'not_a_model.3mf':{ tris:0,   rows:[['File parses','Fail','Not a valid 3MF package — no model part found'],['Verdict','Fail','Rejected at import with the reason stated; nothing is guessed or partially loaded']] }
};
function revFixture(name){ REV.fixture=name; render(); }
VP_BUILD.reverse=function(vp){ var g=(REV.recognition && S.model && REV.recognition.modelSum===S.model.checksum)? revSegmentedGroup() : modelGroup(0xd8b28a); if(g) vp.scene.add(g); };
/* FNV-1a over the soup bytes — proves the scan is byte-identical after
   recognition (the engine never writes into the input soup). */
function revSoupHash(tris){ var h=0x811c9dc5, b=new Uint8Array(tris.buffer, tris.byteOffset, tris.byteLength); for(var i=0;i<b.length;i++){ h^=b[i]; h=Math.imul(h,0x01000193)>>>0; } return ('0000000'+h.toString(16)).slice(-8); }
/* Segmented viewport: one colour per region (same palette as the legend). */
function revSegmentedGroup(){ if(!modelLoaded() || !window.THREE || !REV.recognition) return null; var m=S.model, rec=REV.recognition.result;
  var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(m.tris, 3));
  var cols=new Float32Array(m.tris.length), pal=REV_PALETTE;
  for(var t=0;t<rec.faceRegion.length;t++){ var ri=rec.faceRegion[t]; if(ri<0) continue; var c=pal[ri%pal.length];
    var r=((c>>16)&255)/255, g=((c>>8)&255)/255, bl=(c&255)/255;
    for(var v=0;v<3;v++){ cols[(t*3+v)*3]=r; cols[(t*3+v)*3+1]=g; cols[(t*3+v)*3+2]=bl; } }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
  var mesh=new THREE.Mesh(geo, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.5, metalness:.3}));
  var cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, sc=120/Math.max(m.dims[0], m.dims[1], m.dims[2], 1);
  mesh.scale.setScalar(sc); mesh.position.set(-cx*sc, -cy*sc, -m.mn[2]*sc);
  var g2=new THREE.Group(); g2.add(mesh); return g2; }
function revRunRecognition(){ if(!modelLoaded()){ toast('No model loaded — nothing to recognise.'); return; } var m=S.model;
  var before=revSoupHash(m.tris);
  var t0=(typeof performance!=='undefined'&&performance.now)? performance.now(): Date.now();
  var res=revRecognise(m.tris, {tol:REV.tol});
  var after=revSoupHash(m.tris);
  REV.recognition={result:res, modelSum:m.checksum, soupBefore:before, soupAfter:after, ms:Math.round(((typeof performance!=='undefined'&&performance.now)? performance.now(): Date.now())-t0)};
  REV.recognised=true; REV.accepted={};
  logEvent('AnalysisCompleted','Reverse recognition on '+m.name+': '+res.features.length+' features, '+res.nRegions+' regions, '+Math.round(res.deviation.coverage*100)+'% recognised coverage, '+res.ms+' ms');
  render(); }
function revAcceptFeature(id, ok){ if(!REV.recognition) return; REV.accepted[id]=ok? 'accepted':'rejected'; logEvent('GeometryUpdated','Reverse recognition: '+id+' '+(ok?'accepted':'rejected')+' by user'); render(); }
function revFeatRows(res){ return res.features.map(function(f){ var acc=REV.accepted[f.id];
    var st=acc==='rejected'? '<span class="bad">● Rejected</span>' : acc==='accepted'? '<span class="ok">● Accepted</span>' : f.status==='recognised'? '<span class="ok">● Recognised</span>' : f.status==='candidate'? '<span class="warn">● Candidate — needs decision</span>' : '<span class="bad">● Undecided</span>';
    var dec=(f.status!=='recognised' && !acc)? ' <button onclick="revAcceptFeature(\''+f.id+'\',true)">Accept</button> <button onclick="revAcceptFeature(\''+f.id+'\',false)">Reject</button>' : '';
    return '<tr'+(acc==='rejected'?' style="opacity:.45"':'')+'><td><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+(res.regions[f.regionIds[0]]? res.regions[f.regionIds[0]].colour : '#999')+';vertical-align:-1px"></span> '+f.id+'</td><td><b>'+f.label+'</b></td><td class="small">'+f.detail+'</td><td>'+(f.rms===null?'—':fmt(f.rms,3))+'</td><td>'+(f.max===null?'—':fmt(f.max,3))+'</td><td>'+f.nTris+'</td><td><b>'+f.confidence.toFixed(2)+'</b></td><td>'+st+dec+'<div class="small mut">'+f.evidence.join('<br>')+'</div></td></tr>'; }).join(''); }
/* ================= Reverse recognition engine — gap 5 first slice =================
 * Segmentation + primitive recognition. Approach, evaluation and limits:
 * harness-reverse/approach.md (working copy; the approach record ships
 * with the sprint, not the app). Own code, plain JS, no dependency on the
 * OCCT kernel (recognition is app work on top of the kernel — OCCT spike
 * report §5) and no MESH_ENGINE dependency for segmentation: segmentation
 * needs per-face adjacency + region growing, which no MESH_ENGINE
 * primitive provides. MESH_ENGINE.analyze() IS used where it fits —
 * boundary loops for hole detection (revGetLoops, with a local fallback
 * tracer) — and the harness cross-checks triangle counts against it.
 * The input soup is NEVER written: recognition returns new structures
 * only; the harness proves it with a SHA-256 before/after check and the
 * UI shows the soup hash unchanged after a run.
 * Pipeline: index -> region growing (25° dihedral, manifold edges only)
 * -> merge pass (agreeing fits) -> per-region least-squares fits
 * (plane / cylinder / sphere / cone, simplest within tolerance) ->
 * split pass (fillet blended tangentially into flat walls) + bevel peel
 * (tangentially-joined bevel bands inside regions that fit a primitive
 * only because the band biases the fit, and inside split cores the old
 * pass cannot break down: peel the band off its fitted core, re-segment
 * the pooled peel faces into arc chains) -> feature
 * merge -> holes (inward cylinder wall + circular boundary loops) ->
 * fillets (small radius, limited span, next to a plane) -> confidence
 * (never silently guessed: RMS > tol caps at 0.49, status candidate) ->
 * deviation (measured-vs-recognised per feature).
 * ------------------------------------------------------------------ */
var REV_SMOOTH_DEG = 25;   // region-growing dihedral threshold (deg)
var REV_FILLET_MAX_R = 8;  // mm — cylinder radius at/below this + limited span = fillet
var REV_PALETTE = [0xd8b28a, 0x7fb3d5, 0x82c99e, 0xe08a8a, 0xc9a7eb, 0xf2c14e, 0x8fd0c9, 0xe5a3c7, 0xa3b86b, 0x9aa7ff, 0xff9f6e, 0x6fb3a4];

function rvSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function rvDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function rvCross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function rvLen(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
function rvNorm(a) { var l = rvLen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

/* Jacobi eigen-decomposition of a symmetric 3x3 (cyclic sweeps).
   Returns {values:[l0,l1,l2], vectors:V} where eigenvector for values[i]
   is column i of V: [V[0][i], V[1][i], V[2][i]]. */
function rvJacobiEigen(a) {
  var A = [[a[0][0], a[0][1], a[0][2]], [a[1][0], a[1][1], a[1][2]], [a[2][0], a[2][1], a[2][2]]];
  var V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (var sweep = 0; sweep < 50; sweep++) {
    var off = Math.sqrt(A[0][1] * A[0][1] + A[0][2] * A[0][2] + A[1][2] * A[1][2]);
    if (off < 1e-12) break;
    for (var p = 0; p < 3; p++) for (var q = p + 1; q < 3; q++) {
      var apq = A[p][q];
      if (Math.abs(apq) < 1e-15) continue;
      var tau = (A[q][q] - A[p][p]) / (2 * apq);
      var t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
      var c = 1 / Math.sqrt(1 + t * t), s = t * c;
      var k, akp, akq, apk, aqk, vkp, vkq;
      for (k = 0; k < 3; k++) { akp = A[k][p]; akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (k = 0; k < 3; k++) { apk = A[p][k]; aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (k = 0; k < 3; k++) { vkp = V[k][p]; vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  return { values: [A[0][0], A[1][1], A[2][2]], vectors: V };
}
function rvEigenMin(ev) {
  var mi = 0;
  if (ev.values[1] < ev.values[mi]) mi = 1;
  if (ev.values[2] < ev.values[mi]) mi = 2;
  return [ev.vectors[0][mi], ev.vectors[1][mi], ev.vectors[2][mi]];
}

/* Gaussian elimination with partial pivoting. A: n×n arrays, b: length n. */
function rvSolve(A, b) {
  var n = b.length, M = [], i, c, r, k;
  for (i = 0; i < n; i++) M.push(A[i].slice().concat([b[i]]));
  for (c = 0; c < n; c++) {
    var piv = c;
    for (r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-14) return null;
    var tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
    for (r = c + 1; r < n; r++) { var f = M[r][c] / M[c][c]; for (k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  var x = new Array(n);
  for (i = n - 1; i >= 0; i--) { var s = M[i][n]; for (var j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
/* Least squares via normal equations. A: m×n arrays, b: length m. */
function rvLeastSquares(A, b) {
  var m = A.length, n = A[0].length, i, j, k;
  var AtA = [], Atb = [];
  for (i = 0; i < n; i++) { AtA.push(new Array(n).fill(0)); Atb.push(0); }
  for (k = 0; k < m; k++) for (i = 0; i < n; i++) {
    Atb[i] += A[k][i] * b[k];
    for (j = 0; j < n; j++) AtA[i][j] += A[k][i] * A[k][j];
  }
  return rvSolve(AtA, Atb);
}

function rvResidStats(res, pts) {
  var n = res.length, s = 0, mx = 0, mean = 0, i, worst = 0;
  var sorted = res.slice().sort(function (a, b) { return a - b; });
  for (i = 0; i < n; i++) { s += res[i] * res[i]; mean += res[i]; if (res[i] > mx) { mx = res[i]; worst = i; } }
  return {
    rms: Math.sqrt(s / n), mean: mean / n,
    p95: sorted[Math.min(n - 1, Math.floor(0.95 * n))], max: mx, n: n,
    worstAt: pts ? pts[worst] : null
  };
}

/* ------------------------------------------------------------------ */
/* soup -> indexed + per-face data + manifold-edge adjacency           */
/* ------------------------------------------------------------------ */
function revIndex(tris) {
  var tol = 0.001, map = new Map(), pos = [], idx = new Uint32Array(tris.length / 3);
  var nT = tris.length / 9, t, v;
  for (t = 0; t < nT; t++) for (v = 0; v < 3; v++) {
    var x = tris[t * 9 + v * 3], y = tris[t * 9 + v * 3 + 1], z = tris[t * 9 + v * 3 + 2];
    var k = Math.round(x / tol) + ',' + Math.round(y / tol) + ',' + Math.round(z / tol);
    var id = map.get(k);
    if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(x, y, z); }
    idx[t * 3 + v] = id;
  }
  return { positions: new Float32Array(pos), indices: idx, nTris: nT, nVerts: pos.length / 3 };
}

function revFaces(ix) {
  var nT = ix.nTris, p = ix.positions;
  var normals = new Float32Array(nT * 3), cents = new Float32Array(nT * 3), areas = new Float64Array(nT);
  var edgeMap = new Map(), t, e;
  for (t = 0; t < nT; t++) {
    var a = ix.indices[t * 3] * 3, b = ix.indices[t * 3 + 1] * 3, c = ix.indices[t * 3 + 2] * 3;
    var ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    var vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    areas[t] = 0.5 * len;
    if (len > 0) { nx /= len; ny /= len; nz /= len; }
    normals[t * 3] = nx; normals[t * 3 + 1] = ny; normals[t * 3 + 2] = nz;
    cents[t * 3] = (p[a] + p[b] + p[c]) / 3; cents[t * 3 + 1] = (p[a + 1] + p[b + 1] + p[c + 1]) / 3; cents[t * 3 + 2] = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
    for (e = 0; e < 3; e++) {
      var va = ix.indices[t * 3 + e], vb = ix.indices[t * 3 + (e + 1) % 3];
      var k = va < vb ? va + '_' + vb : vb + '_' + va;
      var arr = edgeMap.get(k); if (!arr) { arr = []; edgeMap.set(k, arr); } arr.push(t);
    }
  }
  // neighbours: only across MANIFOLD edges (exactly 2 incident faces).
  // A non-manifold edge (3+ faces, e.g. coincident contact faces in a
  // multi-solid soup) cannot disambiguate which faces belong together.
  var nbrs = [], i;
  for (i = 0; i < nT; i++) nbrs.push([]);
  edgeMap.forEach(function (ts) {
    if (ts.length !== 2) return;
    if (nbrs[ts[0]].indexOf(ts[1]) < 0) nbrs[ts[0]].push(ts[1]);
    if (nbrs[ts[1]].indexOf(ts[0]) < 0) nbrs[ts[1]].push(ts[0]);
  });
  return { normals: normals, cents: cents, areas: areas, edgeMap: edgeMap, nbrs: nbrs };
}

/* ------------------------------------------------------------------ */
/* region growing on the dual graph                                     */
/* ------------------------------------------------------------------ */
function revGrowRegions(F, nT) {
  var cosT = Math.cos(REV_SMOOTH_DEG * Math.PI / 180);
  var region = new Int32Array(nT).fill(-1), regions = [], seed;
  for (seed = 0; seed < nT; seed++) {
    if (region[seed] >= 0) continue;
    var id = regions.length, stack = [seed], faces = [];
    region[seed] = id;
    while (stack.length) {
      var t = stack.pop(); faces.push(t);
      var nb = F.nbrs[t];
      for (var i = 0; i < nb.length; i++) {
        var u = nb[i];
        if (region[u] >= 0) continue;
        var d = F.normals[t * 3] * F.normals[u * 3] + F.normals[t * 3 + 1] * F.normals[u * 3 + 1] + F.normals[t * 3 + 2] * F.normals[u * 3 + 2];
        if (d >= cosT) { region[u] = id; stack.push(u); }
      }
    }
    regions.push({ id: id, faces: faces });
  }
  return { region: region, regions: regions };
}

function revRegionPoints(ix, region) {
  var seen = new Set(), pts = [];
  region.faces.forEach(function (t) {
    for (var v = 0; v < 3; v++) {
      var id = ix.indices[t * 3 + v];
      if (!seen.has(id)) { seen.add(id); pts.push([ix.positions[id * 3], ix.positions[id * 3 + 1], ix.positions[id * 3 + 2]]); }
    }
  });
  return pts;
}
function revRegionArea(F, region) {
  var a = 0; region.faces.forEach(function (t) { a += F.areas[t]; }); return a;
}

/* ------------------------------------------------------------------ */
/* primitive fits (least squares; exact on faceted CAD)                */
/* ------------------------------------------------------------------ */
function revFitPlane(pts) {
  var n = pts.length, c = [0, 0, 0], i, a, b;
  for (i = 0; i < n; i++) { c[0] += pts[i][0]; c[1] += pts[i][1]; c[2] += pts[i][2]; }
  c = [c[0] / n, c[1] / n, c[2] / n];
  var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (i = 0; i < n; i++) {
    var d = [pts[i][0] - c[0], pts[i][1] - c[1], pts[i][2] - c[2]];
    for (a = 0; a < 3; a++) for (b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  var normal = rvNorm(rvEigenMin(rvJacobiEigen(C)));
  var res = [];
  for (i = 0; i < n; i++) res.push(Math.abs((pts[i][0] - c[0]) * normal[0] + (pts[i][1] - c[1]) * normal[1] + (pts[i][2] - c[2]) * normal[2]));
  return { type: 'plane', centre: c, normal: normal, offset: c[0] * normal[0] + c[1] * normal[1] + c[2] * normal[2], residuals: res };
}

function revFitCylinder(pts, F, faces) {
  var M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], i;
  for (i = 0; i < faces.length; i++) {
    var t = faces[i], w = F.areas[t];
    var nx = F.normals[t * 3], ny = F.normals[t * 3 + 1], nz = F.normals[t * 3 + 2];
    M[0][0] += w * nx * nx; M[0][1] += w * nx * ny; M[0][2] += w * nx * nz;
    M[1][0] += w * ny * nx; M[1][1] += w * ny * ny; M[1][2] += w * ny * nz;
    M[2][0] += w * nz * nx; M[2][1] += w * nz * ny; M[2][2] += w * nz * nz;
  }
  var axis = rvNorm(rvEigenMin(rvJacobiEigen(M)));
  var n = pts.length, c = [0, 0, 0];
  for (i = 0; i < n; i++) { c[0] += pts[i][0]; c[1] += pts[i][1]; c[2] += pts[i][2]; }
  c = [c[0] / n, c[1] / n, c[2] / n];
  var tmp = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  var u = rvNorm(rvCross(axis, tmp)), v = rvCross(axis, u);
  var A = [], b = [], k;
  for (k = 0; k < n; k++) {
    var d = [pts[k][0] - c[0], pts[k][1] - c[1], pts[k][2] - c[2]];
    var x = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], y = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    A.push([2 * x, 2 * y, 1]); b.push(x * x + y * y);
  }
  var sol = rvLeastSquares(A, b);
  if (!sol) return null;
  var cx = sol[0], cy = sol[1];
  var R = Math.sqrt(Math.max(0, sol[2] + cx * cx + cy * cy));
  if (!(R > 0)) return null;
  var centre = [c[0] + u[0] * cx + v[0] * cy, c[1] + u[1] * cx + v[1] * cy, c[2] + u[2] * cx + v[2] * cy];
  var res = [];
  for (k = 0; k < n; k++) {
    var dm = [pts[k][0] - centre[0], pts[k][1] - centre[1], pts[k][2] - centre[2]];
    var ax = dm[0] * axis[0] + dm[1] * axis[1] + dm[2] * axis[2];
    var rad = Math.sqrt(Math.max(0, dm[0] * dm[0] + dm[1] * dm[1] + dm[2] * dm[2] - ax * ax));
    res.push(Math.abs(rad - R));
  }
  // angular span + inward/outward (hole wall vs boss/shaft)
  var angs = [], inward = 0, wsum = 0;
  for (k = 0; k < n; k++) {
    var dp = [pts[k][0] - centre[0], pts[k][1] - centre[1], pts[k][2] - centre[2]];
    var ap = dp[0] * axis[0] + dp[1] * axis[1] + dp[2] * axis[2];
    var rp = [dp[0] - axis[0] * ap, dp[1] - axis[1] * ap, dp[2] - axis[2] * ap];
    var rl = rvLen(rp);
    if (rl < 1e-9) continue;
    angs.push(Math.atan2(rp[0] * v[0] + rp[1] * v[1] + rp[2] * v[2], rp[0] * u[0] + rp[1] * u[1] + rp[2] * u[2]));
  }
  for (i = 0; i < faces.length; i++) {
    var t2 = faces[i], w2 = F.areas[t2];
    var cc = [F.cents[t2 * 3], F.cents[t2 * 3 + 1], F.cents[t2 * 3 + 2]];
    var dc = [cc[0] - centre[0], cc[1] - centre[1], cc[2] - centre[2]];
    var ac = dc[0] * axis[0] + dc[1] * axis[1] + dc[2] * axis[2];
    var rc = [dc[0] - axis[0] * ac, dc[1] - axis[1] * ac, dc[2] - axis[2] * ac];
    var rcl = rvLen(rc);
    if (rcl < 1e-9) continue;
    var dot = (rc[0] * F.normals[t2 * 3] + rc[1] * F.normals[t2 * 3 + 1] + rc[2] * F.normals[t2 * 3 + 2]) / rcl;
    inward += w2 * dot; wsum += w2;
  }
  angs.sort(function (a, b) { return a - b; });
  var maxGap = 0;
  if (angs.length > 1) {
    for (var g = 0; g < angs.length; g++) {
      var nxt = angs[(g + 1) % angs.length], gap = (g === angs.length - 1) ? (angs[0] + 2 * Math.PI - angs[g]) : (nxt - angs[g]);
      if (gap > maxGap) maxGap = gap;
    }
  }
  var spanDeg = angs.length > 1 ? (360 - maxGap * 180 / Math.PI) : 0;
  return {
    type: 'cylinder', axis: axis, centre: centre, radius: R, residuals: res,
    spanDeg: spanDeg, radialDot: wsum > 0 ? inward / wsum : 0
  };
}

function revFitSphere(pts) {
  var A = [], b = [], i;
  for (i = 0; i < pts.length; i++) {
    var p = pts[i];
    A.push([2 * p[0], 2 * p[1], 2 * p[2], 1]); b.push(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
  }
  var sol = rvLeastSquares(A, b);
  if (!sol) return null;
  var c = [sol[0], sol[1], sol[2]];
  var R = Math.sqrt(Math.max(0, sol[3] + c[0] * c[0] + c[1] * c[1] + c[2] * c[2]));
  if (!(R > 0)) return null;
  var res = [];
  for (i = 0; i < pts.length; i++) res.push(Math.abs(rvLen(rvSub(pts[i], c)) - R));
  return { type: 'sphere', centre: c, radius: R, residuals: res };
}

function revFitCone(pts, cyl) {
  var axis = cyl.axis, c0 = cyl.centre, n = pts.length, i;
  var ts = [], rs = [];
  for (i = 0; i < n; i++) {
    var d = rvSub(pts[i], c0);
    var t = rvDot(d, axis);
    ts.push(t); rs.push(Math.sqrt(Math.max(0, rvDot(d, d) - t * t)));
  }
  var st = 0, sr = 0, stt = 0, str = 0;
  for (i = 0; i < n; i++) { st += ts[i]; sr += rs[i]; stt += ts[i] * ts[i]; str += ts[i] * rs[i]; }
  var den = n * stt - st * st;
  if (Math.abs(den) < 1e-12) return null;
  var s = (n * str - st * sr) / den, R0 = (sr - s * st) / n;
  if (Math.abs(s) < 1e-4 || R0 <= 0.2) return null; // not a cone (cylinder) or apex inside the region
  var half = Math.abs(Math.atan(s));
  var tA = -R0 / s;
  var apex = [c0[0] + axis[0] * tA, c0[1] + axis[1] * tA, c0[2] + axis[2] * tA];
  var res = [];
  for (i = 0; i < n; i++) res.push(Math.abs(rs[i] - (R0 + s * ts[i])) * Math.cos(half));
  return { type: 'cone', axis: axis, apex: apex, halfAngle: half, radiusAtCentre: R0, residuals: res };
}

/* Classify one region: simplest primitive whose RMS is within tolerance.
   Order plane < cylinder < sphere < cone; nothing fitting -> freeform. */
function revClassifyRegion(ix, F, region, tol) {
  var pts = revRegionPoints(ix, region);
  var area = revRegionArea(F, region);
  var base = { regionId: region.id, faces: region.faces, pts: pts, area: area, nTris: region.faces.length };
  // A plane needs 4 non-collinear points — a 2-triangle rectangular wall
  // has exactly 4 and fits fine. Only degenerate / point-like regions are
  // undecidable. (A zero-area triangle is degenerate, not a surface.)
  if (pts.length < 4 || area < 1e-9) {
    return Object.assign(base, { kind: 'sliver', fit: null, stats: null, note: area < 1e-9 ? 'degenerate triangle (zero area) — the Mesh engine flags it too' : 'too few points to fit reliably (' + pts.length + ' points)' });
  }
  var plane = revFitPlane(pts);
  var ps = rvResidStats(plane.residuals, pts);
  // A chain-validated band carries its cylinder fit (region.band) — check
  // it BEFORE the plane, because a shallow band also fits a plane within
  // tolerance (its rows form a shallow tent) and the plane-first order
  // would hide it. The band is only trusted because the chain validated
  // it as a cylinder (near-exact fit, face centroids on the surface) —
  // see revSegmentPool. A band's plane fit is inexact (RMS > 0), so an
  // exact flat face can never be mistaken for one.
  if (region.band && ps.rms > 0.001) {
    var bs = rvResidStats(region.band.residuals, pts);
    return Object.assign(base, { kind: 'cylinder', fit: region.band, stats: bs });
  }
  if (ps.rms <= tol) return Object.assign(base, { kind: 'plane', fit: plane, stats: ps });
  var cyl = revFitCylinder(pts, F, region.faces);
  var cs = cyl ? rvResidStats(cyl.residuals, pts) : null;
  if (cs && cs.rms <= tol) return Object.assign(base, { kind: 'cylinder', fit: cyl, stats: cs });
  var sph = revFitSphere(pts);
  var ss = sph ? rvResidStats(sph.residuals, pts) : null;
  if (ss && ss.rms <= tol) return Object.assign(base, { kind: 'sphere', fit: sph, stats: ss });
  if (cyl) {
    var cone = revFitCone(pts, cyl);
    if (cone) {
      var ns = rvResidStats(cone.residuals, pts);
      // a cone must beat the cylinder clearly, or it is a cylinder with noise
      if (ns.rms <= tol && ns.rms < 0.5 * (cs ? cs.rms : Infinity)) return Object.assign(base, { kind: 'cone', fit: cone, stats: ns });
    }
  }
  // nothing fits: keep the best failed fit as evidence for the candidate
  var best = null, bestStats = null, bestName = 'plane';
  [[plane, ps, 'plane'], [cyl, cs, 'cylinder'], [sph, ss, 'sphere']].forEach(function (cand) {
    if (cand[0] && cand[1] && (!bestStats || cand[1].rms < bestStats.rms)) { best = cand[0]; bestStats = cand[1]; bestName = cand[2]; }
  });
  return Object.assign(base, { kind: 'freeform', fit: best, stats: bestStats, bestFailed: bestName });
}

/* Split a region that fits no primitive: a fillet blends tangentially
   into its neighbouring flat walls, so region growing (correctly) merges
   fillet + walls into one smooth patch and no single primitive fits it.
   Extract the largest genuinely-flat clusters (seed-normal within 3° +
   plane-fit RMS within tolerance) one at a time; what is left is the
   curved core. Returns sub-regions, or null when no useful split exists. */
function revSplitRegion(ix, F, region, tol) {
  var faces = region.faces.slice();
  var regionArea = revRegionArea(F, region);
  var inRegion = new Set(faces);
  var assigned = new Set();
  var subs = [];
  var cosFlat = Math.cos(1.5 * Math.PI / 180);
  while (true) {
    var best = null, bestRms = Infinity;
    for (var s = 0; s < faces.length; s++) {
      var seed = faces[s];
      if (assigned.has(seed)) continue;
      var sn = [F.normals[seed * 3], F.normals[seed * 3 + 1], F.normals[seed * 3 + 2]];
      var cluster = [], stack = [seed], seen = new Set([seed]);
      while (stack.length) {
        var t = stack.pop(); cluster.push(t);
        F.nbrs[t].forEach(function (u) {
          if (!inRegion.has(u) || assigned.has(u) || seen.has(u)) return;
          var d = sn[0] * F.normals[u * 3] + sn[1] * F.normals[u * 3 + 1] + sn[2] * F.normals[u * 3 + 2];
          if (d >= cosFlat) { seen.add(u); stack.push(u); }
        });
      }
      if (cluster.length < 2) continue;
      var cpts = [];
      var clusterArea = 0;
      cluster.forEach(function (t) {
        clusterArea += F.areas[t];
        for (var v = 0; v < 3; v++) {
          var id = ix.indices[t * 3 + v];
          cpts.push([ix.positions[id * 3], ix.positions[id * 3 + 1], ix.positions[id * 3 + 2]]);
        }
      });
      var cplane = revFitPlane(cpts);
      var crms = rvResidStats(cplane.residuals, cpts).rms;
      // A single quad of a cylinder wall IS planar, so planarity alone
      // cannot tell a wall from one arc segment: the cluster must also be
      // a substantial share of the region (a wall is; one arc quad is not).
      if (crms <= tol && clusterArea >= 0.10 * regionArea && cluster.length > (best ? best.length : 0)) { best = cluster; bestRms = crms; }
    }
    if (!best) break;
    var remaining = faces.filter(function (t) { return !assigned.has(t); }).length;
    if (best.length >= remaining) break; // the whole remainder is flat — no split
    best.forEach(function (t) { assigned.add(t); });
    subs.push({ id: -1, faces: best });
  }
  var rest = faces.filter(function (t) { return !assigned.has(t); });
  if (rest.length >= 3) subs.push({ id: -1, faces: rest });
  if (subs.length < 2) return null;
  return subs;
}

/* Bevel peel (gap 5 fix) — tangentially-joined bevel bands.
   A bevel band joins the faces it blends into with a dihedral below the
   25 deg region-growing threshold, so region growing (correctly) merges
   face + band + wall into one smooth patch — and the old split pass only
   runs on regions that fit NO primitive, and only extracts flat clusters
   that are a large share of the region. Two failure modes follow:
   (a) the merged patch still fits a plane / cylinder within tolerance,
       so the split pass never runs and the fit is BIASED by the band
       (a THREE extrude bevel row sits 22.5 deg off the face normal and
       up to the bevel size off the fitted plane, pulling a plate-face
       offset by ~0.43 mm and a hole radius by ~0.43 mm);
   (b) the patch fits nothing, the split pass extracts the large flat
       faces, but the side walls and the bevel rows are too small a share
       of the region to be extracted, so the curved core stays freeform.
   The peel handles both. It never changes a fit: it only re-segments
   faces, and every sub-region is refitted and re-classified afterwards.
   Contamination test: a plane / cylinder region is contaminated when
   faces whose normals are far off the fitted primitive's expected
   direction (5 deg) make up a real share of it. The core is then the
   faces that agree with a refit of the primitive (normal within 3 deg
   AND every vertex within tolerance of the refitted surface); the rest
   is the peel. Peeled faces from every region are pooled and
   re-segmented together (a band's rows live in two different regions —
   one row rides with the face, the next with the wall — so no single
   region's peel contains a whole band): normal-coherent clusters,
   then arc chains — adjacent clusters whose points fit ONE cylinder
   within tolerance, whose normals are all perpendicular to that
   cylinder's axis, and whose normals turn by >= 20 deg about it.
   A chain is a cylindrical band (a fillet when small and next to a
   plane); a substantial flat cluster stands alone as a plane; anything
   left is grouped by connectedness (a torus rim band around a hole, a
   spherical corner patch) and classified as it is — freeform, never
   forced into a cylinder it is not. */
var REV_PEEL_NORMAL_DEG = 3;    // normal agreement for a core face / a flat cluster
var REV_PEEL_CONTAM_DEG = 5;    // a face this far off the fitted primitive is contamination
var REV_ARC_MIN_SPAN_DEG = 30;  // a cylindrical band must turn its normals by at least this much (a torus patch only fits a cylinder over a short arc — ~28° at this tessellation — so the span is the backstop that keeps short torus arcs from chaining; true bands turn 90°)
var REV_ARC_MIN_PTS = 6;        // ... and carry at least this many distinct points
var REV_ALONE_MIN_AREA = 1.0;   // a flat cluster smaller than this never stands alone (bevel / corner fragment)

/* Faces of one region, split into connected components (dual graph). */
function revConnectedComponents(ix, F, faces) {
  var inSet = new Set(faces), seen = new Set(), comps = [];
  faces.forEach(function (s) {
    if (seen.has(s)) return;
    var comp = [], stack = [s]; seen.add(s);
    while (stack.length) {
      var t = stack.pop(); comp.push(t);
      F.nbrs[t].forEach(function (u) { if (inSet.has(u) && !seen.has(u)) { seen.add(u); stack.push(u); } });
    }
    comps.push(comp);
  });
  return comps;
}

/* How many faces of a plane / cylinder region disagree with the fitted
   primitive's expected normal direction — 0 when the region is clean
   (an exact CAD region has none). Returns the count when it is a real
   share (>= 3 faces and >= 1% of the region), else 0. */
function revRegionContaminated(ix, F, region, fit, tol) {
  if (!fit || (fit.kind !== 'plane' && fit.kind !== 'cylinder') || !fit.fit) return 0;
  var n = region.faces.length, bad = 0, i, t;
  if (fit.kind === 'plane') {
    var nn = fit.fit.normal, cosC = Math.cos(REV_PEEL_CONTAM_DEG * Math.PI / 180);
    for (i = 0; i < n; i++) {
      t = region.faces[i];
      var d = Math.abs(F.normals[t * 3] * nn[0] + F.normals[t * 3 + 1] * nn[1] + F.normals[t * 3 + 2] * nn[2]);
      if (d < cosC) bad++;
    }
  } else {
    var ax = fit.fit.axis, sinC = Math.sin(REV_PEEL_CONTAM_DEG * Math.PI / 180);
    for (i = 0; i < n; i++) {
      t = region.faces[i];
      var da = Math.abs(F.normals[t * 3] * ax[0] + F.normals[t * 3 + 1] * ax[1] + F.normals[t * 3 + 2] * ax[2]);
      if (da > sinC) bad++;
    }
  }
  return (bad >= 3 && bad >= 0.01 * n) ? bad : 0;
}

/* Split a contaminated plane / cylinder region into its flat or
   cylindrical core and the bevel peel. The core is refitted from its
   own faces only, so the refit is unbiased by the band. Returns
   { core, peel } or null when no clean split exists (the region is
   left exactly as it was — the peel never degrades a region). */
function revPeelCore(ix, F, region, fit, tol) {
  var cosN = Math.cos(REV_PEEL_NORMAL_DEG * Math.PI / 180);
  var sinN = Math.sin(REV_PEEL_NORMAL_DEG * Math.PI / 180);
  var seed = [], core = [], peel = [], i, t, v;
  function faceOnPlane(tt, pl) {
    for (var q = 0; q < 3; q++) {
      var id = ix.indices[tt * 3 + q];
      var dist = Math.abs((ix.positions[id * 3] - pl.centre[0]) * pl.normal[0] + (ix.positions[id * 3 + 1] - pl.centre[1]) * pl.normal[1] + (ix.positions[id * 3 + 2] - pl.centre[2]) * pl.normal[2]);
      if (dist > tol) return false;
    }
    return true;
  }
  function faceOnCylinder(tt, cy) {
    for (var q = 0; q < 3; q++) {
      var id = ix.indices[tt * 3 + q];
      var dp = [ix.positions[id * 3] - cy.centre[0], ix.positions[id * 3 + 1] - cy.centre[1], ix.positions[id * 3 + 2] - cy.centre[2]];
      var axd = dp[0] * cy.axis[0] + dp[1] * cy.axis[1] + dp[2] * cy.axis[2];
      var rad = Math.sqrt(Math.max(0, dp[0] * dp[0] + dp[1] * dp[1] + dp[2] * dp[2] - axd * axd));
      if (Math.abs(rad - cy.radius) > tol) return false;
    }
    return true;
  }
  if (fit.kind === 'plane') {
    var n0 = fit.fit.normal;
    region.faces.forEach(function (tt) {
      var d = Math.abs(F.normals[tt * 3] * n0[0] + F.normals[tt * 3 + 1] * n0[1] + F.normals[tt * 3 + 2] * n0[2]);
      if (d >= cosN) seed.push(tt);
    });
    if (!seed.length || seed.length >= region.faces.length) return null;
    var p1 = revFitPlane(revRegionPoints(ix, { faces: seed }));
    if (!p1) return null;
    region.faces.forEach(function (tt) {
      var d = Math.abs(F.normals[tt * 3] * p1.normal[0] + F.normals[tt * 3 + 1] * p1.normal[1] + F.normals[tt * 3 + 2] * p1.normal[2]);
      if (d >= cosN && faceOnPlane(tt, p1)) core.push(tt);
    });
    if (!core.length || core.length >= region.faces.length) return null;
    var p2 = revFitPlane(revRegionPoints(ix, { faces: core }));
    if (!p2 || rvResidStats(p2.residuals, null).rms > tol) return null;
  } else {
    var a0 = fit.fit.axis;
    region.faces.forEach(function (tt) {
      var d = Math.abs(F.normals[tt * 3] * a0[0] + F.normals[tt * 3 + 1] * a0[1] + F.normals[tt * 3 + 2] * a0[2]);
      if (d <= sinN) seed.push(tt);
    });
    if (!seed.length || seed.length >= region.faces.length) return null;
    var c1 = revFitCylinder(revRegionPoints(ix, { faces: seed }), F, seed);
    if (!c1) return null;
    region.faces.forEach(function (tt) {
      var d = Math.abs(F.normals[tt * 3] * c1.axis[0] + F.normals[tt * 3 + 1] * c1.axis[1] + F.normals[tt * 3 + 2] * c1.axis[2]);
      if (d <= sinN && faceOnCylinder(tt, c1)) core.push(tt);
    });
    if (!core.length || core.length >= region.faces.length) return null;
    var c2 = revFitCylinder(revRegionPoints(ix, { faces: core }), F, core);
    if (!c2 || rvResidStats(c2.residuals, null).rms > tol) return null;
  }
  peel = region.faces.filter(function (tt) { return core.indexOf(tt) < 0; });
  if (!peel.length) return null;
  return { core: core, peel: peel };
}

/* Re-segment pooled peel faces into sub-regions: normal-coherent
   clusters, then arc chains (cylindrical bands), then connected
   residual components. Returns sub-regions ({ id: -1, faces }). */
function revSegmentPool(ix, F, poolFaces, tol) {
  if (!poolFaces.length) return [];
  var inPool = new Set(poolFaces);
  var cosN = Math.cos(REV_PEEL_NORMAL_DEG * Math.PI / 180);
  var sinA = Math.sin(5 * Math.PI / 180);
  // 1. normal-coherent clusters (flood fill from a seed normal)
  var assigned = new Set(), clusters = [];
  poolFaces.forEach(function (s) {
    if (assigned.has(s)) return;
    var sn = [F.normals[s * 3], F.normals[s * 3 + 1], F.normals[s * 3 + 2]];
    var cl = [], stack = [s]; assigned.add(s);
    while (stack.length) {
      var t = stack.pop(); cl.push(t);
      F.nbrs[t].forEach(function (u) {
        if (!inPool.has(u) || assigned.has(u)) return;
        var d = sn[0] * F.normals[u * 3] + sn[1] * F.normals[u * 3 + 1] + sn[2] * F.normals[u * 3 + 2];
        if (d >= cosN) { assigned.add(u); stack.push(u); }
      });
    }
    clusters.push({ faces: cl, normal: sn });
  });
  // cluster adjacency (clusters sharing a mesh edge)
  var cId = new Map();
  clusters.forEach(function (c, i) { c.faces.forEach(function (t) { cId.set(t, i); }); });
  var adj = clusters.map(function () { return []; });
  poolFaces.forEach(function (t) {
    F.nbrs[t].forEach(function (u) {
      if (!inPool.has(u)) return;
      var a = cId.get(t), b = cId.get(u);
      if (a !== b && adj[a].indexOf(b) < 0) { adj[a].push(b); adj[b].push(a); }
    });
  });
  function clusterArea(c) { var a = 0; c.faces.forEach(function (t) { a += F.areas[t]; }); return a; }
  function clusterPoints(c) { return revRegionPoints(ix, { faces: c.faces }); }
  // Cylinder fit of a set of clusters. A band is a cylinder: its
  // vertices must lie ON a cylinder, not merely near one. A torus patch
  // (a hole-rim bevel) also admits a good tilted-cylinder fit over a
  // limited arc — a 28° arc fits at RMS 0.00096 / max 0.00171, a 57°
  // arc at RMS 0.002, a 94° arc at RMS 0.009 — so the fit must be
  // near-exact (RMS ≤ 0.0005, max ≤ 0.001 mm; true bands fit at
  // 0.000000). And the fit must hold across the face interiors, not
  // just at the vertices: four flat walls of a rectangular tube have
  // corner vertices exactly on the circumscribed circle (RMS 0.000)
  // while their face centroids sit millimetres inside it, so each face
  // centroid must lie within tol of the cylinder too. The span check
  // is deliberately NOT applied here — an intermediate chain of two
  // rows of a fine band spans little; the span is validated only once
  // the chain is complete.
  function chainFitRaw(cs) {
    var faces = [], pts = [];
    cs.forEach(function (c) { faces = faces.concat(c.faces); pts = pts.concat(clusterPoints(c)); });
    if (pts.length < REV_ARC_MIN_PTS) return null;
    var fit = revFitCylinder(pts, F, faces);
    if (!fit) return null;
    var st = rvResidStats(fit.residuals, pts);
    if (st.rms > 0.0005 || st.max > 0.001) return null;
    for (var i = 0; i < cs.length; i++) {
      var d = Math.abs(cs[i].normal[0] * fit.axis[0] + cs[i].normal[1] * fit.axis[1] + cs[i].normal[2] * fit.axis[2]);
      if (d > sinA) return null;
    }
    var maxC = 0;
    for (var ci = 0; ci < cs.length; ci++) {
      for (var fi = 0; fi < cs[ci].faces.length; fi++) {
        var t = cs[ci].faces[fi];
        var cc = [F.cents[t * 3], F.cents[t * 3 + 1], F.cents[t * 3 + 2]];
        var dc = [cc[0] - fit.centre[0], cc[1] - fit.centre[1], cc[2] - fit.centre[2]];
        var ax = dc[0] * fit.axis[0] + dc[1] * fit.axis[1] + dc[2] * fit.axis[2];
        var rad = Math.sqrt(Math.max(0, dc[0] * dc[0] + dc[1] * dc[1] + dc[2] * dc[2] - ax * ax));
        maxC = Math.max(maxC, Math.abs(rad - fit.radius));
      }
    }
    if (maxC > tol) return null;
    return { fit: fit, rms: st.rms };
  }
  function chainSpanDeg(cs, axis) {
    var angs = cs.map(function (c) {
      var n = c.normal;
      var along = n[0] * axis[0] + n[1] * axis[1] + n[2] * axis[2];
      var px = n[0] - along * axis[0], py = n[1] - along * axis[1], pz = n[2] - along * axis[2];
      var l = Math.sqrt(px * px + py * py + pz * pz);
      if (l < 1e-9) return 0;
      px /= l; py /= l; pz /= l;
      var tmp = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      var u = rvNorm(rvCross(axis, tmp)), v = rvCross(axis, u);
      return Math.atan2(px * v[0] + py * v[1] + pz * v[2], px * u[0] + py * u[1] + pz * u[2]);
    });
    angs.sort(function (a, b) { return a - b; });
    var maxGap = 0, g;
    for (g = 0; g < angs.length; g++) {
      var gap = (g === angs.length - 1) ? (angs[0] + 2 * Math.PI - angs[g]) : (angs[g + 1] - angs[g]);
      if (gap > maxGap) maxGap = gap;
    }
    return 360 - maxGap * 180 / Math.PI;
  }
  // 2. greedy arc chains: grow from each unclaimed cluster, adding the
  // adjacent cluster that keeps the tightest cylinder fit. Only planar
  // strips (a cluster of 2+ faces, i.e. one triangulated quad of a
  // developable band) may seed or join a chain: a torus patch's quads
  // are non-planar, so they shatter into single triangles, and single
  // triangles of a torus patch admit good tilted-cylinder fits over
  // limited arcs — chaining them invents fillets (R2.76) and cylinders
  // (Ø20.52) that do not exist.
  var claimed = new Array(clusters.length).fill(false);
  var subs = [];
  for (var ci = 0; ci < clusters.length; ci++) {
    if (claimed[ci] || clusters[ci].faces.length < 2) continue;
    var chain = [clusters[ci]], chainIds = [ci];
    var grown = true;
    while (grown) {
      grown = false;
      var cands = new Set();
      chainIds.forEach(function (id) { adj[id].forEach(function (j) { if (!claimed[j] && chainIds.indexOf(j) < 0 && clusters[j].faces.length >= 2) cands.add(j); }); });
      var bestJ = -1, best = null;
      cands.forEach(function (j) {
        var f = chainFitRaw(chain.concat([clusters[j]]));
        if (f && (!best || f.rms < best.rms)) { best = f; bestJ = j; }
      });
      if (bestJ >= 0) { chain.push(clusters[bestJ]); chainIds.push(bestJ); grown = true; }
    }
    if (chain.length >= 2) {
      var vf = chainFitRaw(chain);
      if (vf && chainSpanDeg(chain, vf.fit.axis) >= REV_ARC_MIN_SPAN_DEG) {
        chainIds.forEach(function (id) { claimed[id] = true; });
        var allFaces = [];
        chain.forEach(function (c) { allFaces = allFaces.concat(c.faces); });
        // Carry the validated cylinder fit: a shallow band also fits a
        // plane within tolerance, so revClassifyRegion must not re-derive
        // the primitive for it — the chain already proved it is a band.
        subs.push({ id: -1, faces: allFaces, band: vf.fit });
        continue;
      }
    }
    // Not a chain: a substantial flat cluster stands alone as a plane;
    // anything smaller stays unclaimed for the residual grouping below
    // (a single quad of a torus rim band is planar too, but it is not
    // a surface — its area gives it away).
    if (clusters[ci].faces.length >= 2 && clusterArea(clusters[ci]) >= REV_ALONE_MIN_AREA) {
      var cpts = clusterPoints(clusters[ci]);
      var pl = revFitPlane(cpts);
      if (pl && rvResidStats(pl.residuals, cpts).rms <= tol) {
        claimed[ci] = true;
        subs.push({ id: -1, faces: clusters[ci].faces.slice() });
      }
    }
  }
  // 3. residual grouping: unclaimed clusters, connected components
  var restSet = new Set(), seenR = new Set();
  clusters.forEach(function (c, i) { if (!claimed[i]) restSet.add(i); });
  restSet.forEach(function (i) {
    if (seenR.has(i)) return;
    var comp = [], stack = [i]; seenR.add(i);
    while (stack.length) {
      var x = stack.pop(); comp.push(x);
      adj[x].forEach(function (j) { if (restSet.has(j) && !seenR.has(j)) { seenR.add(j); stack.push(j); } });
    }
    var faces = [];
    comp.forEach(function (k) { faces = faces.concat(clusters[k].faces); });
    subs.push({ id: -1, faces: faces });
  });
  return subs;
}

/* Merge adjacent regions whose fits agree (repairs regions split by coarse
   triangulation). Returns a new region list; refit afterwards. */
function revMergeRegions(ix, F, regions, fits, faceRegion, tol) {
  var adj = regions.map(function () { return []; });
  F.edgeMap.forEach(function (ts) {
    if (ts.length !== 2) return;
    var r1 = faceRegion[ts[0]], r2 = faceRegion[ts[1]];
    if (r1 === undefined || r2 === undefined || r1 === r2) return;
    if (adj[r1].indexOf(r2) < 0) adj[r1].push(r2);
    if (adj[r2].indexOf(r1) < 0) adj[r2].push(r1);
  });
  function agree(f1, f2) {
    if (!f1 || !f2 || f1.kind !== f2.kind) return false;
    if (f1.kind === 'plane') {
      var d = Math.abs(rvDot(f1.fit.normal, f2.fit.normal));
      return d > 0.999 && Math.abs(f1.fit.offset - f2.fit.offset) <= tol;
    }
    if (f1.kind === 'cylinder') {
      var da = Math.abs(rvDot(f1.fit.axis, f2.fit.axis));
      if (da < 0.999 || Math.abs(f1.fit.radius - f2.fit.radius) > tol) return false;
      var dc = rvSub(f2.fit.centre, f1.fit.centre);
      var ax = rvDot(dc, f1.fit.axis);
      var perp = Math.sqrt(Math.max(0, rvDot(dc, dc) - ax * ax));
      return perp <= tol;
    }
    if (f1.kind === 'sphere') {
      return rvLen(rvSub(f1.fit.centre, f2.fit.centre)) <= tol && Math.abs(f1.fit.radius - f2.fit.radius) <= tol;
    }
    return false;
  }
  var parent = regions.map(function (r, i) { return i; });
  function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  var changed = true, guard = 0;
  while (changed && guard++ < 20) {
    changed = false;
    for (var i = 0; i < regions.length; i++) for (var j = 0; j < adj[i].length; j++) {
      var a = find(i), b = find(adj[i][j]);
      if (a === b) continue;
      if (agree(fits[i], fits[adj[i][j]])) { parent[b] = a; changed = true; }
    }
  }
  var groups = new Map();
  regions.forEach(function (r, i) {
    var root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(r);
  });
  var out = [];
  groups.forEach(function (rs) {
    var faces = [];
    rs.forEach(function (r) { faces = faces.concat(r.faces); });
    out.push({ id: out.length, faces: faces, mergedFrom: rs.map(function (r) { return r.id; }) });
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* boundary loops -> holes                                             */
/* Uses MESH_ENGINE.analyze() (_loops) where it exists — the same      */
/* loop tracer the Mesh engine proves — with a local fallback that      */
/* traces directed boundary edges from this engine's own edge map.     */
/* ------------------------------------------------------------------ */
function revLocalLoops(F, ix) {
  var next = new Map(), used = new Set(), loops = [];
  F.edgeMap.forEach(function (ts, k) {
    if (ts.length !== 1) return;
    var t = ts[0];
    // directed edge as the owning triangle traverses it: find which of
    // the triangle's 3 directed edges this key is
    for (var e = 0; e < 3; e++) {
      var a = ix.indices[t * 3 + e], b = ix.indices[t * 3 + (e + 1) % 3];
      var kk = a < b ? a + '_' + b : b + '_' + a;
      if (kk !== k) continue;
      if (!next.has(a)) next.set(a, []);
      next.get(a).push(b);
    }
  });
  next.forEach(function (outs, a) {
    outs.forEach(function (b) {
      var key0 = a + '>' + b;
      if (used.has(key0)) return;
      var loop = [a, b], visited = new Set([a, b]), cur = b, guard = 0;
      used.add(key0);
      while (guard++ < 100000) {
        var os = next.get(cur) || [], nxt = null, o;
        for (o = 0; o < os.length; o++) if (!used.has(cur + '>' + os[o]) && !visited.has(os[o])) { nxt = os[o]; break; }
        if (nxt === null) for (o = 0; o < os.length; o++) if (!used.has(cur + '>' + os[o])) { nxt = os[o]; break; }
        if (nxt === null) break;
        used.add(cur + '>' + nxt);
        if (nxt === a) break;
        loop.push(nxt); visited.add(nxt); cur = nxt;
      }
      if (loop.length >= 3) loops.push(loop);
    });
  });
  return loops;
}

function revGetLoops(tris, ix, F) {
  try {
    if (typeof MESH_ENGINE !== 'undefined' && MESH_ENGINE && MESH_ENGINE.analyze) {
      var an = MESH_ENGINE.analyze(tris);
      if (an && an._loops && an._positions) return { loops: an._loops, positions: an._positions, fromMeshEngine: true };
    }
  } catch (e) { /* fall through to the local tracer */ }
  return { loops: revLocalLoops(F, ix), positions: ix.positions, fromMeshEngine: false };
}

/* Fit a circle to a loop (3D points): best-fit plane + Kasa circle fit.
   Returns null when the loop is not circular within tolerance. */
function revFitLoopCircle(loopPts, tol) {
  if (loopPts.length < 8) return null;
  var n = loopPts.length, c = [0, 0, 0], i;
  for (i = 0; i < n; i++) { c[0] += loopPts[i][0]; c[1] += loopPts[i][1]; c[2] += loopPts[i][2]; }
  c = [c[0] / n, c[1] / n, c[2] / n];
  var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], a, b;
  for (i = 0; i < n; i++) {
    var d = [loopPts[i][0] - c[0], loopPts[i][1] - c[1], loopPts[i][2] - c[2]];
    for (a = 0; a < 3; a++) for (b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  var ev = rvJacobiEigen(C);
  var vals = ev.values.slice().sort(function (x, y) { return x - y; });
  if (vals[0] > 1e-9 * Math.max(1, vals[2])) return null; // not planar
  var normal = rvNorm(rvEigenMin(ev));
  var tmp = Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  var u = rvNorm(rvCross(normal, tmp)), v = rvCross(normal, u);
  var A = [], bb = [];
  for (i = 0; i < n; i++) {
    var dd = [loopPts[i][0] - c[0], loopPts[i][1] - c[1], loopPts[i][2] - c[2]];
    var x = dd[0] * u[0] + dd[1] * u[1] + dd[2] * u[2], y = dd[0] * v[0] + dd[1] * v[1] + dd[2] * v[2];
    A.push([2 * x, 2 * y, 1]); bb.push(x * x + y * y);
  }
  var sol = rvLeastSquares(A, bb);
  if (!sol) return null;
  var cx = sol[0], cy = sol[1];
  var R = Math.sqrt(Math.max(0, sol[2] + cx * cx + cy * cy));
  if (!(R >= 0.5)) return null;
  var centre = [c[0] + u[0] * cx + v[0] * cy, c[1] + u[1] * cx + v[1] * cy, c[2] + u[2] * cx + v[2] * cy];
  var res = [];
  for (i = 0; i < n; i++) {
    var dp = [loopPts[i][0] - centre[0], loopPts[i][1] - centre[1], loopPts[i][2] - centre[2]];
    var ax = dp[0] * normal[0] + dp[1] * normal[1] + dp[2] * normal[2];
    res.push(Math.abs(Math.sqrt(Math.max(0, rvDot(dp, dp) - ax * ax)) - R));
  }
  var st = rvResidStats(res, loopPts);
  if (st.rms > tol) return null;
  return { centre: centre, normal: normal, radius: R, rms: st.rms, max: st.max, nVerts: n };
}

/* ------------------------------------------------------------------ */
/* confidence + feature building                                       */
/* ------------------------------------------------------------------ */
function revConfidence(stats, tol, nTris) {
  if (!stats) return 0.10;
  var inliers = 0, i;
  // recompute inlier fraction from stored residuals via stats.n only if
  // residuals are unavailable; callers pass stats with inlierFrac when known
  var fitQ = Math.max(0, 1 - stats.rms / tol);
  var inFrac = (stats.inlierFrac !== undefined) ? stats.inlierFrac : 1;
  var countQ = Math.min(1, nTris / 24);
  var c = 0.5 * fitQ + 0.3 * inFrac + 0.2 * countQ;
  if (stats.rms > tol) c = Math.min(c, 0.49);
  return Math.min(0.99, Math.round(c * 100) / 100);
}
function revInlierFrac(residuals, tol) {
  if (!residuals || !residuals.length) return 0;
  var n = 0, i;
  for (i = 0; i < residuals.length; i++) if (residuals[i] <= tol) n++;
  return n / residuals.length;
}
function revStatus(conf) {
  if (conf >= 0.70) return 'recognised';
  if (conf >= 0.40) return 'candidate';
  return 'undecided';
}

function revFmtVec(v, d) {
  d = (d === undefined) ? 2 : d;
  return '(' + v[0].toFixed(d) + ', ' + v[1].toFixed(d) + ', ' + v[2].toFixed(d) + ')';
}
function revFmtNum(x, d) { return Number(x).toFixed(d === undefined ? 2 : d); }

/* Build the feature list from classified regions + loop holes.
   - same-type regions with agreeing parameters merge into one feature
   - inward cylinder (normals toward axis, ~360° span) -> hole
   - small-radius, limited-span cylinder next to a plane -> fillet
   - circular boundary loops on a plane -> hole (deduped against wall holes)
   - nothing fitting -> freeform region feature; <3-tri region -> sliver candidate */
function revBuildFeatures(ix, F, regions, fits, tol) {
  var features = [], fid = 0;
  var regionFeature = new Array(regions.length).fill(-1);
  var i, j;

  // region adjacency (for fillet detection)
  var adj = regions.map(function () { return []; });
  var faceRegion = new Int32Array(ix.nTris).fill(-1);
  regions.forEach(function (r, ri) { r.faces.forEach(function (t) { faceRegion[t] = ri; }); });
  F.edgeMap.forEach(function (ts) {
    if (ts.length !== 2) return;
    var r1 = faceRegion[ts[0]], r2 = faceRegion[ts[1]];
    if (r1 < 0 || r2 < 0 || r1 === r2) return;
    if (adj[r1].indexOf(r2) < 0) adj[r1].push(r2);
    if (adj[r2].indexOf(r1) < 0) adj[r2].push(r1);
  });

  function paramsAgree(f1, f2) {
    if (f1.kind !== f2.kind) return false;
    if (f1.kind === 'plane') {
      return Math.abs(rvDot(f1.fit.normal, f2.fit.normal)) > 0.999 && Math.abs(f1.fit.offset - f2.fit.offset) <= tol;
    }
    if (f1.kind === 'cylinder') {
      if (Math.abs(rvDot(f1.fit.axis, f2.fit.axis)) < 0.999) return false;
      if (Math.abs(f1.fit.radius - f2.fit.radius) > tol) return false;
      var dc = rvSub(f2.fit.centre, f1.fit.centre);
      var ax = rvDot(dc, f1.fit.axis);
      return Math.sqrt(Math.max(0, rvDot(dc, dc) - ax * ax)) <= tol;
    }
    if (f1.kind === 'sphere') {
      return rvLen(rvSub(f1.fit.centre, f2.fit.centre)) <= tol && Math.abs(f1.fit.radius - f2.fit.radius) <= tol;
    }
    if (f1.kind === 'cone') {
      if (Math.abs(rvDot(f1.fit.axis, f2.fit.axis)) < 0.999) return false;
      if (Math.abs(f1.fit.halfAngle - f2.fit.halfAngle) > 0.01) return false;
      return rvLen(rvSub(f1.fit.apex, f2.fit.apex)) <= tol;
    }
    return false;
  }

  // classify each region into a feature kind first
  var regionKind = fits.map(function (f, ri) {
    if (f.kind === 'sliver') return 'sliver';
    if (f.kind === 'freeform') return 'freeform';
    if (f.kind === 'cylinder') {
      var cyl = f.fit;
      var isHole = cyl.radialDot < -0.5 && cyl.spanDeg > 300;
      if (isHole) return 'hole';
      var nextToPlane = adj[ri].some(function (rj) { return fits[rj] && fits[rj].kind === 'plane'; });
      if (cyl.radius <= REV_FILLET_MAX_R && cyl.spanDeg < 270 && nextToPlane) return 'fillet';
      return 'cylinder';
    }
    return f.kind; // plane / sphere / cone
  });

  // group regions into features (same kind + agreeing params; fillets,
  // freeform and slivers are never merged — each is its own feature)
  var groups = [];
  for (i = 0; i < regions.length; i++) {
    var kind = regionKind[i];
    if (kind === 'fillet' || kind === 'freeform' || kind === 'sliver') { groups.push([i]); continue; }
    var placed = false;
    for (j = 0; j < groups.length; j++) {
      var g0 = groups[j][0];
      if (regionKind[g0] === kind && paramsAgree(fits[g0], fits[i])) { groups[j].push(i); placed = true; break; }
    }
    if (!placed) groups.push([i]);
  }

  groups.forEach(function (g) {
    var f0 = fits[g[0]], kind = regionKind[g[0]];
    var nTris = 0, area = 0, allRes = [], allPts = [];
    g.forEach(function (ri) {
      nTris += fits[ri].nTris; area += fits[ri].area;
      if (fits[ri].fit) { allRes = allRes.concat(fits[ri].fit.residuals); allPts = allPts.concat(fits[ri].pts); }
    });
    var st = allRes.length ? rvResidStats(allRes, allPts) : null;
    if (st) st.inlierFrac = revInlierFrac(allRes, tol);
    var conf = kind === 'sliver' ? 0.10 : (kind === 'freeform' ? revFreeformConf(f0, tol) : revConfidence(st, tol, nTris));
    var feat = {
      id: 'F' + (++fid), type: kind, regionIds: g.slice(),
      nTris: nTris, area: area, faces: g.length,
      rms: st ? st.rms : null, mean: st ? st.mean : null, p95: st ? st.p95 : null,
      max: st ? st.max : null, worstAt: st ? st.worstAt : null,
      confidence: conf, status: revStatus(conf), evidence: [], params: null
    };
    if (kind === 'plane') {
      var n = f0.fit.normal;
      feat.params = { normal: n, offset: f0.fit.offset, centre: f0.fit.centre };
      feat.label = 'Plane';
      feat.detail = 'normal ' + revFmtVec(n) + ' · offset ' + revFmtNum(f0.fit.offset) + ' mm';
    } else if (kind === 'cylinder' || kind === 'hole' || kind === 'fillet') {
      var cy = f0.fit;
      feat.params = { axis: cy.axis, centre: cy.centre, radius: cy.radius, spanDeg: cy.spanDeg, radialDot: cy.radialDot };
      if (kind === 'hole') {
        feat.label = 'Hole';
        feat.detail = 'Ø' + revFmtNum(2 * cy.radius) + ' mm · axis ' + revFmtVec(cy.axis) + ' · centre ' + revFmtVec(cy.centre);
      } else if (kind === 'fillet') {
        feat.label = 'Fillet';
        feat.detail = 'R' + revFmtNum(cy.radius) + ' mm · axis ' + revFmtVec(cy.axis) + ' · span ' + revFmtNum(cy.spanDeg, 0) + '°';
      } else {
        feat.label = 'Cylinder';
        feat.detail = 'Ø' + revFmtNum(2 * cy.radius) + ' mm · axis ' + revFmtVec(cy.axis) + ' · centre ' + revFmtVec(cy.centre) + ' · span ' + revFmtNum(cy.spanDeg, 0) + '°';
      }
    } else if (kind === 'sphere') {
      feat.params = { centre: f0.fit.centre, radius: f0.fit.radius };
      feat.label = 'Sphere';
      feat.detail = 'R' + revFmtNum(f0.fit.radius) + ' mm · centre ' + revFmtVec(f0.fit.centre);
    } else if (kind === 'cone') {
      feat.params = { axis: f0.fit.axis, apex: f0.fit.apex, halfAngle: f0.fit.halfAngle };
      feat.label = 'Cone';
      feat.detail = 'half-angle ' + revFmtNum(f0.fit.halfAngle * 180 / Math.PI) + '° · axis ' + revFmtVec(f0.fit.axis) + ' · apex ' + revFmtVec(f0.fit.apex);
    } else if (kind === 'freeform') {
      feat.label = 'Freeform surface';
      feat.detail = 'no plane / cylinder / sphere / cone fits within ' + revFmtNum(tol) + ' mm' + (f0.bestFailed ? ' (best: ' + f0.bestFailed + ', RMS ' + revFmtNum(f0.stats ? f0.stats.rms : 0) + ' mm)' : '');
    } else { // sliver
      feat.label = 'Undecided region';
      feat.detail = f0.note || 'too small to fit';
    }
    feat.evidence.push(nTris + ' tris · ' + revFmtNum(area, 0) + ' mm²' + (g.length > 1 ? ' · ' + g.length + ' faces' : ''));
    if (st) feat.evidence.push('fit RMS ' + revFmtNum(st.rms, 3) + ' mm · max ' + revFmtNum(st.max, 3) + ' mm · ' + Math.round((st.inlierFrac || 0) * 100) + '% inliers ≤ ' + revFmtNum(tol) + ' mm');
    if (kind === 'hole') feat.evidence.push('wall normals point to axis (radial dot ' + revFmtNum(f0.fit.radialDot, 2) + ') · angular span ' + revFmtNum(f0.fit.spanDeg, 0) + '°');
    if (kind === 'fillet') feat.evidence.push('small radius + limited span next to a plane — cylindrical blend, not a shaft');
    g.forEach(function (ri) { regionFeature[ri] = feat.id; });
    features.push(feat);
  });

  return { features: features, regionFeature: regionFeature, faceRegion: faceRegion, adj: adj };
}

function revFreeformConf(f, tol) {
  // a freeform region is a real finding (segmented coherently, no primitive
  // fits): moderate confidence, never presented as a recognised primitive
  if (!f || !f.stats) return 0.35;
  var c = 0.35 + 0.25 * Math.min(1, f.nTris / 24);
  return Math.min(0.60, Math.round(c * 100) / 100);
}

/* ------------------------------------------------------------------ */
/* main entry                                                          */
/* ------------------------------------------------------------------ */
function revRecognise(tris, opts) {
  opts = opts || {};
  var tol = opts.tol || 0.10;
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var ix = revIndex(tris);
  var F = revFaces(ix);
  var grow = revGrowRegions(F, ix.nTris);
  var faceRegion0 = new Int32Array(ix.nTris).fill(-1);
  grow.regions.forEach(function (r, ri) { r.faces.forEach(function (t) { faceRegion0[t] = ri; }); });
  var fits0 = grow.regions.map(function (r) { return revClassifyRegion(ix, F, r, tol); });
  var merged = revMergeRegions(ix, F, grow.regions, fits0, faceRegion0, tol);
  var fits1 = merged.map(function (r) { return revClassifyRegion(ix, F, r, tol); });
  // split pass: a region that fits no primitive may be a fillet blended
  // tangentially into flat walls (one smooth patch, two shapes). Split the
  // flat clusters off and refit the curved core. A split core that still
  // fits nothing goes to the bevel peel below, as do the bevel rows
  // peeled off plane / cylinder regions whose fit was biased by them.
  var regions = [];
  var peelPool = [];
  merged.forEach(function (r, i) {
    if (fits1[i].kind === 'freeform' && r.faces.length >= 6) {
      var subs = revSplitRegion(ix, F, r, tol);
      if (subs) {
        subs.forEach(function (s) {
          var sf = revClassifyRegion(ix, F, s, tol);
          if (sf.kind === 'freeform' && s.faces.length >= 6) peelPool = peelPool.concat(s.faces);
          else regions.push(s);
        });
        return;
      }
      peelPool = peelPool.concat(r.faces);
      return;
    }
    if ((fits1[i].kind === 'plane' || fits1[i].kind === 'cylinder') && revRegionContaminated(ix, F, r, fits1[i], tol)) {
      var peeled = revPeelCore(ix, F, r, fits1[i], tol);
      if (peeled) {
        revConnectedComponents(ix, F, peeled.core).forEach(function (comp) { regions.push({ id: -1, faces: comp }); });
        peelPool = peelPool.concat(peeled.peel);
        return;
      }
    }
    regions.push(r);
  });
  // bevel peel: re-segment every peeled face together — a band's rows
  // live in two different regions, so no single region's peel contains
  // a whole band. Normal-coherent clusters, then arc chains (cylindrical
  // bands), then connected residual components.
  if (peelPool.length) {
    revSegmentPool(ix, F, peelPool, tol).forEach(function (s) { regions.push(s); });
  }
  regions.forEach(function (r, i) { r.id = i; });
  var fits = regions.map(function (r) { return revClassifyRegion(ix, F, r, tol); });
  var built = revBuildFeatures(ix, F, regions, fits, tol);
  var features = built.features;

  // --- holes from circular boundary loops (second evidence) ---
  var loopInfo = revGetLoops(tris, ix, F);
  var loopHoles = [];
  var posKeyToRegion = new Map();
  regions.forEach(function (r, ri) {
    r.faces.forEach(function (t) {
      for (var v = 0; v < 3; v++) {
        var id = ix.indices[t * 3 + v];
        var k = Math.round(ix.positions[id * 3] / 0.001) + ',' + Math.round(ix.positions[id * 3 + 1] / 0.001) + ',' + Math.round(ix.positions[id * 3 + 2] / 0.001);
        posKeyToRegion.set(k, ri);
      }
    });
  });
  // largest loop per planar region = outer boundary; smaller circular
  // loops on the same region are holes
  var regionLoopAreas = new Map();
  loopInfo.loops.forEach(function (loop) {
    var pts = loop.map(function (id) { return [loopInfo.positions[id * 3], loopInfo.positions[id * 3 + 1], loopInfo.positions[id * 3 + 2]]; });
    var circ = revFitLoopCircle(pts, tol);
    if (!circ) return;
    // which region do the loop vertices belong to? (majority vote)
    var votes = new Map();
    loop.forEach(function (id) {
      var k = Math.round(loopInfo.positions[id * 3] / 0.001) + ',' + Math.round(loopInfo.positions[id * 3 + 1] / 0.001) + ',' + Math.round(loopInfo.positions[id * 3 + 2] / 0.001);
      var ri = posKeyToRegion.get(k);
      if (ri !== undefined) votes.set(ri, (votes.get(ri) || 0) + 1);
    });
    var bestRi = -1, bestVotes = 0;
    votes.forEach(function (n, ri) { if (n > bestVotes) { bestVotes = n; bestRi = ri; } });
    if (bestRi < 0 || bestVotes < loop.length * 0.5) return;
    if (!fits[bestRi] || fits[bestRi].kind !== 'plane') return;
    var area = Math.PI * circ.radius * circ.radius;
    if (!regionLoopAreas.has(bestRi)) regionLoopAreas.set(bestRi, []);
    regionLoopAreas.get(bestRi).push({ circ: circ, area: area, loop: loop });
  });
  regionLoopAreas.forEach(function (list, ri) {
    list.sort(function (a, b) { return b.area - a.area; });
    list.forEach(function (item, idx) {
      if (idx === 0) return; // largest loop = outer boundary of the planar region
      var circ = item.circ;
      // dedupe against a wall-detected hole with the same axis/centre/size
      var dup = null;
      features.forEach(function (ft) {
        if (ft.type !== 'hole') return;
        var pa = Math.abs(rvDot(ft.params.axis, circ.normal));
        var dc = rvSub(ft.params.centre, circ.centre);
        if (pa > 0.99 && rvLen(dc) <= Math.max(tol, 0.5) && Math.abs(2 * ft.params.radius - 2 * circ.radius) <= 2 * tol) dup = ft;
      });
      if (dup) {
        dup.evidence.push('circular boundary loop confirms it (' + item.loop.length + ' vertices, circle RMS ' + revFmtNum(circ.rms, 3) + ' mm)');
        return;
      }
      var conf = revConfidence({ rms: circ.rms, inlierFrac: 1 }, tol, item.loop.length);
      var feat = {
        id: 'F' + (features.length + 1), type: 'hole', regionIds: [ri],
        nTris: 0, area: item.area, faces: 1,
        rms: circ.rms, mean: circ.rms, p95: circ.rms, max: circ.max, worstAt: null,
        confidence: conf, status: revStatus(conf),
        params: { axis: circ.normal, centre: circ.centre, radius: circ.radius, spanDeg: 360, radialDot: -1 },
        label: 'Hole',
        detail: 'Ø' + revFmtNum(2 * circ.radius) + ' mm · axis ' + revFmtVec(circ.normal) + ' · centre ' + revFmtVec(circ.centre),
        evidence: ['circular boundary loop on a plane (' + item.loop.length + ' vertices, circle RMS ' + revFmtNum(circ.rms, 3) + ' mm)', 'no cylindrical wall region segmented — hole known from its rim only']
      };
      features.push(feat);
    });
  });

  // re-number feature ids in order
  features.forEach(function (ft, i) { ft.id = 'F' + (i + 1); });

  // --- deviation: measured-vs-recognised, per feature + overall ---
  var totalArea = 0, recogArea = 0, candArea = 0, wsum = 0, warea = 0;
  features.forEach(function (ft) {
    totalArea += ft.area;
    if (ft.status === 'recognised') { recogArea += ft.area; if (ft.rms !== null) { wsum += ft.rms * ft.rms * ft.area; warea += ft.area; } }
    else if (ft.status === 'candidate') candArea += ft.area;
  });
  var worst = features.filter(function (ft) { return ft.max !== null; })
    .sort(function (a, b) { return b.max - a.max; }).slice(0, 3);
  var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  return {
    tol: tol, nTris: ix.nTris, nVerts: ix.nVerts, nRegions: regions.length,
    regions: regions.map(function (r, i) {
      return {
        id: i, nTris: r.faces.length, area: revRegionArea(F, r), kind: fits[i].kind,
        featureId: built.regionFeature[i] || null, colour: '#' + REV_PALETTE[i % REV_PALETTE.length].toString(16).padStart(6, '0'),
        mergedFrom: r.mergedFrom || null
      };
    }),
    faceRegion: (function () { var fr = new Int32Array(ix.nTris).fill(-1); regions.forEach(function (r, ri) { r.faces.forEach(function (t) { fr[t] = ri; }); }); return fr; })(),
    features: features,
    loopSource: loopInfo.fromMeshEngine ? 'MESH_ENGINE.analyze()' : 'local loop tracer',
    deviation: {
      overallRms: warea > 0 ? Math.sqrt(wsum / warea) : null,
      totalArea: totalArea, recogArea: recogArea, candArea: candArea,
      coverage: totalArea > 0 ? recogArea / totalArea : 0,
      worst: worst.map(function (ft) {
        return { id: ft.id, type: ft.type, label: ft.label, max: ft.max, rms: ft.rms, worstAt: ft.worstAt };
      })
    },
    ms: Math.round(t1 - t0)
  };
}

RENDER.reverse=function(app){
  var step=S.step.reverse||'import';
  var has=modelLoaded(), m=S.model;
  var steps=[['import','1 · Import'],['qualify','2 · Qualification'],['recognise','3 · Recognition'],['rebuild','4 · Planes, sketches, features'],['deviation','5 · Deviation'],['export','6 · Export']];
  var rail='<h4>PF3DReverse workflow</h4>'+steps.map(function(s){ var dis=(s[0]!=='import' && !has); return '<button class="'+(step===s[0]?'on':'')+'"'+(dis?' disabled':' onclick="setStep(\'reverse\',\''+s[0]+'\')"')+'>'+s[1]+'</button>'; }).join('');
  var center='', insp='';
  var head='<div class="note blue" style="margin-bottom:12px"><b>Pipeline:</b> upload a model → the app qualifies it (measured, read-only) → the recogniser segments it into planes / cylinders / cones / spheres / holes / fillets, each with fitted parameters, confidence and evidence → step 4 rebuilds the recognised features as an <b>editable parametric CAD model</b> (datum planes, sketches, features) that opens in PF3DDesign → deviation reports measured-vs-rebuilt error → the fitted solid exports as exact STEP through the OCCT kernel. The source file is immutable and is never modified. The fitted features and the parametric reconstruction stay separate, linked representations.</div>';
  var gate=head+'<div class="card"><h3 style="margin-top:0">Load a model in step 1 first</h3><p class="small mut">This step works on the uploaded model. Until one is loaded there is nothing to measure, fit or export — and nothing is shown in its place.</p><div class="row">'+modelUploadBtn()+'</div></div>';
  var dims=m? fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' × '+fmt(m.dims[2],1)+' mm' : '—';
  if(step==='import'){ center=head+'<div class="card"><h3>Import scan, mesh or CAD</h3><p class="small mut">Every CAD and 3D format the suite works with imports here: meshes <b>STL</b> (ASCII/binary), <b>OBJ</b>, <b>PLY</b>, <b>3MF</b>; CAD <b>STEP</b> (.step/.stp), <b>IGES</b> (.iges/.igs), <b>DXF</b>; and the <b>PF3D parametric document</b> (.pf3d.json) — a PF3D document restores its dimensions straight into the reconstruction. Files are parsed locally by the suite\'s shared loader — nothing is uploaded, and the parsed triangles become the shared model every app reads. Meshes are parsed in full. STEP files are tessellated by the built-in parser: faceted B-reps from their own facets, planar faces exactly (holes included), cylindrical faces on a grid — any face it cannot tessellate is counted and reported, never silently dropped. IGES B-spline surfaces are evaluated on a grid and closed profile loops are built into solids; DXF profiles are extruded.</p><div class="row" style="margin-top:10px"><label class="primary" style="display:inline-flex;align-items:center;padding:6px 14px;border-radius:6px;background:var(--pap);color:#16100a;font-weight:700;cursor:pointer;min-height:2rem">Choose file<input id="revFile" type="file" accept=".stl,.obj,.ply,.3mf,.step,.stp,.iges,.igs,.dxf,.json" style="display:none" onchange="revImport(this)"></label></div><div style="margin-top:12px">'+(m? '<dl class="kv"><dt>File</dt><dd style="font-family:var(--sans)">'+esc(m.name)+'</dd><dt>Format</dt><dd>'+m.fmt+' — '+esc(m.kind||'')+'</dd><dt>Triangles</dt><dd>'+m.nTris.toLocaleString()+'</dd><dt>Bounding box</dt><dd>'+dims+'</dd><dt>Volume</dt><dd>'+fmt(m.vol/1000,2)+' cm³</dd><dt>Checksum (SHA-256)</dt><dd>'+(m.checksum? m.checksum.slice(0,16)+'…' : '—')+'</dd><dt>Source modified</dt><dd>Never — read-only</dd></dl>' : '<p class="small mut">No file loaded yet. Upload one of your own models — it becomes the shared model for the whole suite.</p>')+'</div></div>';
    insp=inspSection('Reconstruction profile', kv([['Profile','Solid (closed-solid input)'],['Units','mm (declared at import)'],['Frame','Z-up, right-handed'],['Source handling','Immutable, checksum shown']])); }
  else if(!has){ center=gate; insp=inspSection('Status','<p class="small mut">No model loaded. Steps 2–6 enable once a model is imported in step 1.</p>'); }
  else if(step==='qualify'){ var q=revQual(); center=head+'<h2 style="font-size:17px;margin-bottom:8px">Read-only qualification — Solid profile</h2><table><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>'+q.map(function(r){ return '<tr><td>'+r[0]+'</td><td>'+(r[1]==='Pass'?'<span class="ok">● Pass</span>':r[1]==='Warn'?'<span class="warn">● Warning</span>':'<span class="bad">● Fail</span>')+'</td><td class="small">'+r[2]+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:10px">Measured from <b>'+esc(m.name)+'</b> with the shared geometry engine. Qualification never repairs: no welding, smoothing, decimating, filling or rescaling is applied to the source. Repair — if wanted — happens in PF3DRepair on a derivative.</p><div class="row"><button class="primary" onclick="setStep(\'reverse\',\'recognise\')">Continue to recognition →</button><button onclick="REV.showTests=!REV.showTests;render()">'+(REV.showTests?'Hide qualification tests':'Run qualification tests')+'</button></div>'
    +(REV.showTests? '<div class="card" style="margin-top:12px"><h3>Qualification test set — expected verdicts</h3><p class="small mut">Developer test harness: the eight fixture designs from tests/fixtures/geometry/ in the PFStudio repo, with their <b>expected</b> verdicts. These are test expectations, not loaded models — the harness does not generate the fixtures\' triangles.</p><div class="field" style="max-width:430px"><label>Fixture</label><select onchange="revFixture(this.value)"><option value="">Choose a fixture…</option>'+Object.keys(FIXTURES).map(function(k){ return '<option value="'+k+'"'+(REV.fixture===k?' selected':'')+'>'+k+'</option>'; }).join('')+'</select></div>'+(REV.fixture && FIXTURES[REV.fixture]? '<table style="margin-top:10px"><thead><tr><th>Check</th><th>Expected</th><th>Detail</th></tr></thead><tbody>'+FIXTURES[REV.fixture].rows.map(function(r){ return '<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td class="small">'+r[2]+'</td></tr>'; }).join('')+'</tbody></table>' : '<p class="small mut">Choose a fixture to see its expected verdicts.</p>')+'</div>' : '');
    insp=inspSection('Mesh facts', kv([['Triangles',m.nTris.toLocaleString()],['Vertices (welded)',m.verts? m.verts.toLocaleString():'—'],['Bounding box',dims],['Closed solid',m.closed===null?'Not assessed (over 300k triangles)':m.closed?'Yes':'No — '+m.openEdges.toLocaleString()+' open edges'],['Profile','Solid']])); }
  else if(step==='recognise'){ var rec=REV.recognition, recOk=rec && rec.modelSum===m.checksum;
    if(!recOk){ center=head+'<div class="card"><h3>Recognition — segmentation + primitive fitting</h3><p class="small" style="color:var(--ink2)">The recogniser segments <b>'+esc(m.name)+'</b> into smooth regions (region growing over shared edges, 25° dihedral), fits a plane / cylinder / sphere / cone to each region by least squares, and reports a confidence score with its evidence for every feature. Holes are found two ways — an inward cylindrical wall, and a circular boundary loop on a plane. Fillets are small-radius, limited-span cylinders next to a plane. A feature the recogniser cannot decide is shown as a low-confidence candidate for your decision — never silently guessed. The scan itself is never modified: its soup hash is shown unchanged after the run.</p><div class="row" style="margin-top:10px"><button class="primary" onclick="revRunRecognition()">Run recognition</button><label class="small mut" style="align-self:center">Fit tolerance <input type="number" step="0.01" min="0.02" max="0.5" value="'+REV.tol+'" style="width:80px" onchange="REV.tol=Number(this.value);REV.recognition=null"> mm</label></div></div>';
      insp=inspSection('Status','<p class="small mut">Qualification (step 2) is real and measured. Recognition has not run on this model yet.</p>'); }
    else { var r=rec.result, nRec=r.features.filter(function(f){ return f.status==='recognised'; }).length, nCand=r.features.filter(function(f){ return f.status==='candidate'; }).length, nUnd=r.features.filter(function(f){ return f.status==='undecided'; }).length;
      var legend=r.regions.map(function(rg){ return '<span style="display:inline-block;margin:0 10px 4px 0"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+rg.colour+';vertical-align:-1px"></span> <span class="small">#'+rg.id+' '+rg.kind+' ('+rg.nTris+' tris)</span></span>'; }).join('');
      center=head+'<h2 style="font-size:17px;margin-bottom:8px">Recognition — '+r.features.length+' features from '+r.nRegions+' regions</h2><div class="vp" data-vp="reverse" style="height:330px"><div class="vphint">Segmentation over the scan — one colour per region · '+esc(m.name)+'</div></div>'
      +'<div class="card" style="margin-top:12px"><div class="small" style="margin-bottom:8px">'+legend+'</div>'
      +'<p class="small" style="color:var(--ink2)">'+nRec+' recognised · '+nCand+' candidate'+(nCand===1?'':'s')+' · '+nUnd+' undecided · '+Math.round(r.deviation.coverage*100)+'% of the surface area recognised · overall fit RMS '+(r.deviation.overallRms===null?'—':fmt(r.deviation.overallRms,3)+' mm')+' · '+r.ms+' ms · loop evidence: '+r.loopSource+' · fit tolerance '+fmt(r.tol,2)+' mm. Scan soup hash before '+rec.soupBefore+' / after '+rec.soupAfter+' — '+(rec.soupBefore===rec.soupAfter? '<b>identical, scan untouched</b>' : '<b class="bad">CHANGED — report this</b>')+'.</p>'
      +'<table><thead><tr><th></th><th>Feature</th><th>Fitted parameters</th><th>RMS mm</th><th>Max mm</th><th>Tris</th><th>Conf.</th><th>Status / evidence</th></tr></thead><tbody>'+revFeatRows(r)+'</tbody></table>'
      +'<p class="small mut" style="margin-top:10px">Step 4 rebuilds these features into an editable Design feature tree (sketches + dimensions + features). '+(nCand||nUnd? 'Candidates and undecided regions need your Accept / Reject above before they count as recognised.' : '')+'</p><div class="row"><button class="primary" onclick="setStep(\'reverse\',\'rebuild\')">Rebuild as editable CAD →</button><button onclick="setStep(\'reverse\',\'deviation\')">Continue to deviation →</button><button onclick="REV.recognition=null;revRunRecognition()">Re-run recognition</button></div></div>';
      insp=inspSection('Recognition', kv([['Regions',r.nRegions],['Features',r.features.length],['Recognised',nRec],['Candidates',nCand],['Undecided',nUnd],['Coverage',Math.round(r.deviation.coverage*100)+'%'],['Overall RMS',r.deviation.overallRms===null?'—':fmt(r.deviation.overallRms,3)+' mm'],['Run time',r.ms+' ms'],['Scan unchanged',rec.soupBefore===rec.soupAfter?'Yes — hash '+rec.soupAfter:'NO']]))+inspSection('How to read confidence','<p class="small mut">0.70+ recognised · 0.40–0.70 candidate, needs your decision · below 0.40 undecided. Confidence blends fit RMS against tolerance, inlier share and triangle count; a fit worse than tolerance can never score above 0.49.</p>'); } }
  else if(step==='rebuild'){
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Rebuild — planes → sketches → features → editable CAD</h2><div class="vp" data-vp="reverse" style="height:330px"><div class="vphint">Loaded model — '+esc(m.name)+'</div></div>'+revRebuildHtml(m);
    insp=inspSection('Two outputs, kept separate', kv([['Fitted solid','Measured shape — built in the OCCT kernel from the reconstruction tree'],['Parametric CAD','Sketches + features + dimensions — from recognition, or restored from a PF3D document'],['Link','Shared source checksum'],['Solver','Shared constraint solver (planegcs — pending gap 2); sketches dimension-evaluated + verified until then'],['Scan unchanged', REV.reconstruction? (REV.reconstruction.scanUnchanged? 'Yes — soup hash '+REV.reconstruction.soupAfter : 'NO') : '—']])); }
  else if(step==='deviation'){ var rec2=REV.recognition, recOk2=rec2 && rec2.modelSum===m.checksum;
    if(!recOk2){ center=head+'<div class="card"><h3>Deviation — needs recognition first</h3><p class="small" style="color:var(--ink2)">Deviation compares the fitted surfaces against the uploaded mesh — it needs the recogniser\'s fitted surfaces, which only exist once recognition has run on <b>'+esc(m.name)+'</b>.</p><div class="row" style="margin-top:10px"><button class="primary" onclick="setStep(\'reverse\',\'recognise\')">Go to recognition →</button></div></div>';
      insp=inspSection('Status','<p class="small mut">Deviation is evidence, not a verdict — and until it can be measured, this step shows nothing rather than invented numbers.</p>'); }
    else { var r2=rec2.result, d=r2.deviation, rej=r2.features.filter(function(f){ return REV.accepted[f.id]==='rejected'; }).length;
      var rows=r2.features.filter(function(f){ return f.max!==null && REV.accepted[f.id]!=='rejected'; }).map(function(f){ var flag=f.max>r2.tol? ' <span class="bad">● worst area</span>' : '';
        return '<tr><td>'+f.id+'</td><td><b>'+f.label+'</b></td><td>'+fmt(f.rms,3)+'</td><td>'+fmt(f.mean,3)+'</td><td>'+fmt(f.p95,3)+'</td><td>'+fmt(f.max,3)+'</td><td class="small">'+(f.worstAt? 'near ('+f.worstAt.map(function(v){ return fmt(v,1); }).join(', ')+')' : '—')+flag+'</td></tr>'; }).join('');
      center=head+'<h2 style="font-size:17px;margin-bottom:8px">Deviation — measured vs recognised</h2>'
      +'<div class="card"><p class="small" style="color:var(--ink2)">Point-to-fitted-surface error for every recognised feature of <b>'+esc(m.name)+'</b>, at fit tolerance '+fmt(r2.tol,2)+' mm. Overall (area-weighted) RMS <b>'+(d.overallRms===null?'—':fmt(d.overallRms,3)+' mm')+'</b> · '+Math.round(d.coverage*100)+'% of the surface recognised ('+fmt(d.recogArea,0)+' / '+fmt(d.totalArea,0)+' mm²) · candidate area '+fmt(d.candArea,0)+' mm²'+(rej? ' · '+rej+' feature'+(rej===1?'':'s')+' rejected by you, excluded' : '')+'. A feature whose max error exceeds tolerance is flagged as a worst area below.</p>'
      +'<table><thead><tr><th></th><th>Feature</th><th>RMS mm</th><th>Mean mm</th><th>p95 mm</th><th>Max mm</th><th>Worst area</th></tr></thead><tbody>'+rows+'</tbody></table>'
      +'<p class="small mut" style="margin-top:10px">Worst areas: '+(d.worst.length? d.worst.map(function(w){ return w.id+' '+w.label+' (max '+fmt(w.max,3)+' mm'+(w.worstAt? ' near ('+w.worstAt.map(function(v){ return fmt(v,1); }).join(', ')+')' : '')+')'; }).join(' · ') : 'none — every feature is within tolerance.')+'</p>'
      +'<p class="small mut">Scan immutability: source checksum '+(m.checksum? m.checksum.slice(0,16)+'…' : '—')+' unchanged; soup hash before '+rec2.soupBefore+' / after '+rec2.soupAfter+' — '+(rec2.soupBefore===rec2.soupAfter? 'identical.' : 'CHANGED.')+' This report measures fitted surfaces against the scan; the measured-vs-rebuilt comparison (rebuilt solid vs scan) is in the card below once a reconstruction exists.</p>'
      +'<div class="row"><button class="primary" onclick="setStep(\'reverse\',\'export\')">Continue to export →</button><button onclick="setStep(\'reverse\',\'recognise\')">Back to recognition</button></div></div>'+revRebuiltDeviationHtml();
      insp=inspSection('Deviation summary', kv([['Overall RMS',d.overallRms===null?'—':fmt(d.overallRms,3)+' mm'],['Coverage',Math.round(d.coverage*100)+'%'],['Recognised area',fmt(d.recogArea,0)+' mm²'],['Candidate area',fmt(d.candArea,0)+' mm²'],['Tolerance',fmt(r2.tol,2)+' mm'],['Scan unchanged',rec2.soupBefore===rec2.soupAfter?'Yes':'NO']])); } }
  else { var hasRec2=!!(m && (m.params || (REV.reconstruction && !REV.reconstruction.error))), base=m.name.replace(/\.[^.]+$/,'');
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Export &amp; CAD hand-off</h2>'
    +'<p class="small" style="color:var(--ink2);max-width:820px">The <b>parametric reconstruction</b> is the editable CAD deliverable — it exists when the loaded model carries dimensions (a PF3D document, or a reconstruction built from recognition in step 4). The <b>fitted solid</b> exports as exact STEP through the OCCT kernel — that STEP is the fitted solid\'s B-rep, not the feature tree (STEP never carries native feature history). The <b>loaded model itself</b> converts to any mesh/CAD format in PF3DConvert, with a measured round-trip report. The <b>original file</b> is never re-exported as if it were CAD — it stays preserved as the measurement reference.</p>'
    +'<div class="grid g2">'
    +'<div class="card"><h3>Parametric CAD reconstruction (editable)</h3>'+(hasRec2? '<p class="small mut">Dimensions from '+esc(m.name)+' — exports are generated from those live dimensions. Exact STEP needs the fitted solid built first (step 4, “Build fitted solid”).</p><div class="row" style="margin-top:8px"><button class="primary" onclick="revOpenInDesign()">Send to PF3DDesign</button><button onclick="cadExport(\'PF3D\',cadParams(),\''+base+'-reconstruction\')">PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button onclick="revKernelStepExport()">Exact STEP — fitted solid (OCCT B-rep) (.step)</button><button onclick="cadExport(\'IGES\',cadParams(),\''+base+'-reconstruction\')">IGES (.igs)</button><button onclick="cadExport(\'DXF\',cadParams(),\''+base+'-reconstruction\')">DXF (.dxf)</button></div>'
      : '<p class="small mut">No reconstruction exists for this model yet — build one from recognition in step 4, so these exports are not filled with another part\'s dimensions.</p><div class="row" style="margin-top:8px"><button class="primary" disabled>Send to PF3DDesign</button><button disabled>PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button disabled>Exact STEP — fitted solid (OCCT B-rep) (.step)</button><button disabled>IGES (.igs)</button><button disabled>DXF (.dxf)</button></div>')+'</div>'
    +'<div class="card"><h3>The loaded model — convert it</h3><p class="small mut">Mesh and CAD conversions of <b>'+esc(m.name)+'</b> itself (STL, OBJ, PLY, 3MF, STEP, IGES, DXF) run in PF3DConvert, the suite\'s single conversion service, each with a measured round-trip report.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="openApp(\'convert\')">Open in PF3DConvert</button></div></div>'
    +'<div class="card"><h3>Companion report (JSON)</h3><p class="small mut">Qualification results measured from this model, its provenance and checksums — the companion document the brief requires wherever a CAD format cannot carry the full history. Recognition and deviation sections are included with their measured numbers once recognition has run on this model; until then they say so plainly.</p><button onclick="revExportJSON()">Download JSON report</button></div>'
    +'<div class="card"><h3>Round-trip verification</h3><p class="small mut">STEP round-trip verification runs in PF3DConvert on every conversion — the written file is re-parsed and its facets and bounding box measured against the source.</p><div class="row"><button onclick="openApp(\'convert\')">Verify in PF3DConvert</button><button onclick="setStep(\'reverse\',\'import\')">Re-import a file…</button></div></div>'
    +'</div>';
    insp=inspSection('Export rule','<p class="small mut">Exports record source checksum, parameters, author and timestamp. Neutral files are written by the built-in writers to the AP214 / IGES 5.3 / R12 DXF / 3MF specifications so any conforming CAD package can open them. The exact STEP is the fitted solid\'s B-rep from the OCCT kernel — STEP never carries native feature history; the tree travels as the PF3D document.</p>')+inspSection('The two outputs', kv([['Output A','Fitted solid — measured shape (recognition, step 3) → exact STEP via the OCCT kernel'],['Output B','Parametric CAD — nominal, editable (reconstruction, step 4) → PF3D document + Design'],['Original file','Preserved, never substituted'],['Link','Source checksum on every export']])); }
  return wsFrame(app, rail, center, insp);
};

function revQual(){ var m=S.model; if(!m) return [];
  var rows=[];
  rows.push(['File parses','Pass', m.fmt+' — parsed in full by the shared parsers']);
  rows.push(['Vertex / face counts','Pass', m.nTris.toLocaleString()+' triangles'+(m.verts? ' · '+m.verts.toLocaleString()+' welded vertices (0.001 mm)' : '')]);
  rows.push(['Bounding dimensions', (m.dims[0]>0 && m.dims[1]>0 && m.dims[2]>0)?'Pass':'Warn', fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' × '+fmt(m.dims[2],1)+' mm — measured from the uploaded geometry']);
  if(m.closed===null){ rows.push(['Boundary edges','Warn','Closure not assessed — over 300k triangles']); rows.push(['Non-manifold edges','Warn','Not assessed — over 300k triangles']); }
  else { rows.push(['Boundary edges', m.openEdges? 'Fail':'Pass', m.openEdges? m.openEdges.toLocaleString()+' open boundary edges — not a closed solid under the Solid profile' : '0 open boundaries (Solid profile requirement)']);
    rows.push(['Non-manifold edges', m.nonManifold? 'Fail':'Pass', m.nonManifold? m.nonManifold.toLocaleString()+' edges shared by more than 2 faces' : '0 edges shared by ≠ 2 faces']); }
  rows.push(['Volume', m.vol>0?'Pass':'Warn', fmt(m.vol/1000,2)+' cm³ — signed-volume sum over the uploaded triangles']);
  rows.push(['Source integrity','Pass','Source bytes untouched; SHA-256 recorded at import']);
  return rows; }
function revImport(input){ var f=input.files && input.files[0]; if(!f) return;
  loadModelFile(f).then(function(rec){ if(!rec) return; REV.file={name:rec.name, size:(f.size/1024).toFixed(0)+' KB', sum:rec.checksum? rec.checksum.slice(0,8)+'…' : ''}; REV.recognised=false; REV.accepted={}; REV.recognition=null; REV.recSoupHash=null;
    S.step.reverse=(rec.fmt==='PF3D')? 'rebuild' : 'qualify'; render(); }); }
function revFeature(k,v){ if(!(S.model && S.model.params)){ toast('No reconstruction exists yet — feature editing enables once a reconstruction exists.'); return; } REV.feature[k]=Number(v); logEvent('GeometryUpdated','Reverse reconstruction: '+k+' → '+v+' mm — parametric model regenerated'); render(); }
function revSendVault(){ if(!modelLoaded()){ toast('No model loaded — nothing to send to Vault.'); return; }
  if(!S.model.params){ toast('No reconstruction exists yet — there is nothing to register. Recognition finds the features; turning them into a reconstruction is the follow-on slice.'); return; }
  var b=vaultRegisterAsset(S.model.name+' — parametric reconstruction', 'PF3DReverse output', {note:'Parametric CAD restored from '+S.model.name+' (PF3D document)', st:'In review', fileSum:S.model.checksum||''});
  logEvent('AssetRevisionCreated','Reverse reconstruction sent to PFVault ('+b.asset.id+' Rev '+b.rev.letter+')'); toast('Reconstruction registered in PFVault.'); }
function revExportJSON(){ if(!S.model){ toast('No model loaded — nothing to report.'); return; } var m=S.model;
  var rec=REV.recognition && REV.recognition.modelSum===m.checksum? REV.recognition : null;
  download('reverse-report.json', JSON.stringify({project:proj().id, source:{name:m.name, format:m.fmt, sizeBytes:m.size, sha256:m.checksum||''}, triangles:m.nTris, boundingBox_mm:m.dims, volume_cm3:m.vol/1000, closed:m.closed, openEdges:m.openEdges, nonManifold:m.nonManifold, tolerance_mm:REV.tol, fits:(m.fits||[]), qualification:revQual().map(function(r){ return {check:r[0], result:r[1], detail:r[2]}; }), recognition: rec? {method:'region-growing segmentation + least-squares plane/cylinder/sphere/cone fits (gap 5 first slice)', regions:rec.result.nRegions, runMs:rec.result.ms, loopSource:rec.result.loopSource, soupHashBefore:rec.soupBefore, soupHashAfter:rec.soupAfter, scanUnchanged:rec.soupBefore===rec.soupAfter, features:rec.result.features.map(function(f){ return {id:f.id, type:f.type, status:f.status, userDecision:REV.accepted[f.id]||null, confidence:f.confidence, detail:f.detail, rms_mm:f.rms, mean_mm:f.mean, p95_mm:f.p95, max_mm:f.max, worstAt:f.worstAt, tris:f.nTris, area_mm2:f.area, params:f.params, evidence:f.evidence}; })} : 'not run on this model yet', deviation: rec? {overallRms_mm:rec.result.deviation.overallRms, coverage:rec.result.deviation.coverage, recognisedArea_mm2:rec.result.deviation.recogArea, candidateArea_mm2:rec.result.deviation.candArea, worstAreas:rec.result.deviation.worst} : 'not run on this model yet — needs recognition', reconstruction: REV.reconstruction? {features:REV.reconstruction.tree.map(function (f){ return {id:f.id, name:f.name, type:f.type, sketch:f.sketch, source:f.source}; }), sketches:Object.keys(REV.reconstruction.sketches), params:REV.reconstruction.params, candidates:REV.reconstruction.candidates, assumptions:REV.reconstruction.assumptions, volume_mm3:REV.reconstruction.volume, massKg:REV.reconstruction.massKg, scanUnchanged:REV.reconstruction.scanUnchanged, deviation:REV.reconstruction.deviation} : 'not built yet — build one from recognition in step 4', exportedAt:new Date().toISOString()},null,2),'application/json'); logEvent('AnalysisCompleted','Reverse JSON report exported — measured qualification for '+m.name); }


/* ================= Reverse reconstruction — gap 5 follow-on slice ================
 * Turns the v5.2 recognised features (fitted parameters + fit errors per
 * feature) into an editable Design feature tree: datum planes, sketches
 * with dimensions + constraints, and features (extrude / hole / revolve /
 * pattern / fillet) in the DSN shape Design already renders, rolls back
 * and suppresses. The reconstruction opens in Design via
 * revOpenInDesign(); the fitted solid is built from the same tree as an
 * OCCT op list (revKernelOps) and exported as exact STEP through the
 * Design kernel worker (the additive `build-solid` op in
 * src/vendor/occt/occt-worker.js — see that file's header note).
 *
 * SOLVER — sketches are driven by Design's SHARED constraint solver path.
 * That solver (planegcs, gap 2) is not embedded yet in this build, so
 * revSolveSketch() dispatches to it when present (window.DSN_SOLVER) and
 * otherwise evaluates the sketch directly from its driving dimensions:
 * every entity coordinate is placed from a driving dimension, so no
 * iterative solving is needed or performed here. This is NOT a second
 * solver: no constraint satisfaction is implemented; constraints are
 * stored as data, their degrees of freedom are counted (revSketchDof),
 * and every constraint is verified geometrically (revVerifySketch).
 * The hand-rolled in-file solver is never extended.
 *
 * NEVER SILENTLY GUESSED — a feature the recogniser could not decide
 * (candidate / undecided / rejected by you / orientation this slice does
 * not support) is recorded in the tree's `candidates` list with its
 * confidence and evidence, and is NOT built into the solid. The solid
 * build reports exactly which recognised features it contains.
 *
 * The original scan is never written: reconstruction reads the soup and
 * the recognition result only. revRunReconstruction records the soup
 * hash before/after; the harness proves SHA-256 identity of the scan file.
 * Never claim STEP carries original native feature history (brief §3):
 * the exact STEP is the fitted solid's B-rep, not the feature tree —
 * the tree travels as the PF3D document.
 * ------------------------------------------------------------------ */
function revR2(x){ return Math.round(Number(x) * 100) / 100; }
function revRegionVerts(rec, tris, regionId){
  var pts = [], t, v;
  for (t = 0; t < rec.faceRegion.length; t++){
    if (rec.faceRegion[t] !== regionId) continue;
    for (v = 0; v < 3; v++) pts.push([tris[t * 9 + v * 3], tris[t * 9 + v * 3 + 1], tris[t * 9 + v * 3 + 2]]);
  }
  return pts;
}
function revFeatureVerts(rec, tris, feat){
  var pts = [], i;
  (feat.regionIds || []).forEach(function (ri){ pts = pts.concat(revRegionVerts(rec, tris, ri)); });
  return pts;
}
function revBBox(pts){
  var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], i;
  for (i = 0; i < pts.length; i++){
    var p = pts[i];
    if (p[0] < mn[0]) mn[0] = p[0]; if (p[1] < mn[1]) mn[1] = p[1]; if (p[2] < mn[2]) mn[2] = p[2];
    if (p[0] > mx[0]) mx[0] = p[0]; if (p[1] > mx[1]) mx[1] = p[1]; if (p[2] > mx[2]) mx[2] = p[2];
  }
  return { mn: mn, mx: mx };
}
/* Degrees of freedom, counted with standard weights (entity DoF minus
   constraint DoF). Entities: line 4, circle 3, arc 5, point 2, construction
   (centrelines, revolve axis) 0 — construction geometry is reference, not
   solved. Constraints: coincident 2, horizontal/vertical/parallel/
   perpendicular/tangent/equal/distance/radius/diameter/angle 1, concentric
   2, symmetric 2, fix = the entity's DoF. The reconstruction only emits
   non-redundant constraint sets (the harness asserts the count closes to
   exactly 0 for the bracket sketches); a negative count is reported as
   over-constrained, never silently claimed as 0. */
var REV_DOF_ENT = { line: 4, circle: 3, arc: 5, point: 2, cpoint: 0, centreline: 0, axis: 0 };
var REV_DOF_CON = { coincident: 2, horizontal: 1, vertical: 1, parallel: 1, perpendicular: 1, tangent: 1, concentric: 2, equal: 1, symmetric: 2, distance: 1, radius: 1, diameter: 1, angle: 1 };
function revSketchDof(sk){
  var total = 0, i;
  (sk.entities || []).forEach(function (e){ total += (REV_DOF_ENT[e.type] == null ? 0 : REV_DOF_ENT[e.type]); });
  var used = 0;
  (sk.constraints || []).forEach(function (c){
    if (c.type === 'fix'){ var e2 = null; (sk.entities || []).forEach(function (e){ if (e.id === c.entity) e2 = e; }); used += e2 ? (REV_DOF_ENT[e2.type] || 0) : 0; }
    else used += (REV_DOF_CON[c.type] == null ? 0 : REV_DOF_CON[c.type]);
  });
  var remaining = total - used;
  return { total: total, constrained: used, remaining: remaining,
    status: remaining === 0 ? 'Fully constrained · 0 DoF' : (remaining > 0 ? 'Under-constrained · ' + remaining + ' DoF — flagged' : 'Over-constrained by ' + (-remaining) + ' — review before use') };
}
/* Verify every recorded constraint geometrically at the current entity
   coordinates. This is verification, not solving: it proves the
   dimension-evaluated sketch satisfies its constraint set. */
function revEntPoint(sk, ref){
  if (String(ref) === 'origin') return [0, 0];
  var parts = String(ref).split('.'), id = parts[0], role = parts[1], e = null, i;
  for (i = 0; i < sk.entities.length; i++) if (sk.entities[i].id === id) e = sk.entities[i];
  if (!e) return null;
  if (e.type === 'circle' || e.type === 'arc') return e.c;
  if (e.type === 'point' || e.type === 'cpoint') return e.p;
  if (e.type === 'line' || e.type === 'centreline' || e.type === 'axis'){
    if (role === 'p1') return e.p1; if (role === 'p2') return e.p2;
    return [(e.p1[0] + e.p2[0]) / 2, (e.p1[1] + e.p2[1]) / 2];
  }
  if (e.type === 'point') return e.p;
  return null;
}
function revEntById(sk, id){ var e = null; (sk.entities || []).forEach(function (x){ if (x.id === id) e = x; }); return e; }
function revVerifySketch(sk){
  var bad = [], eps = 1e-6, i;
  function dist(a, b){ return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  (sk.constraints || []).forEach(function (c){
    if (c.type === 'coincident'){ var a = revEntPoint(sk, c.a), b = revEntPoint(sk, c.b); if (!a || !b || dist(a, b) > eps) bad.push('coincident ' + c.a + ' / ' + c.b); }
    else if (c.type === 'horizontal'){ var e = revEntById(sk, c.entity); if (!e || Math.abs(e.p1[1] - e.p2[1]) > eps) bad.push('horizontal ' + c.entity); }
    else if (c.type === 'vertical'){ var e2 = revEntById(sk, c.entity); if (!e2 || Math.abs(e2.p1[0] - e2.p2[0]) > eps) bad.push('vertical ' + c.entity); }
    else if (c.type === 'concentric'){ var c1 = revEntPoint(sk, c.a), c2 = revEntPoint(sk, c.b); if (!c1 || !c2 || dist(c1, c2) > eps) bad.push('concentric ' + c.a + ' / ' + c.b); }
    else if (c.type === 'equal'){ var q1 = revEntById(sk, c.a), q2 = revEntById(sk, c.b); if (!q1 || !q2 || Math.abs(q1.r - q2.r) > eps) bad.push('equal ' + c.a + ' / ' + c.b); }
    else if (c.type === 'symmetric'){
      var s1 = revEntPoint(sk, c.a), s2 = revEntPoint(sk, c.b);
      if (!s1 || !s2) { bad.push('symmetric ' + c.a + ' / ' + c.b); return; }
      if (c.about === 'y') { if (Math.abs(s1[0] + s2[0]) > eps || Math.abs(s1[1] - s2[1]) > eps) bad.push('symmetric about Y ' + c.a + ' / ' + c.b); }
      else { if (Math.abs(s1[1] + s2[1]) > eps || Math.abs(s1[0] - s2[0]) > eps) bad.push('symmetric about X ' + c.a + ' / ' + c.b); }
    }
    else if (c.type === 'diameter'){ var d = revEntById(sk, c.entity); if (!d || Math.abs(2 * d.r - c.value) > eps) bad.push('diameter ' + c.entity + ' ≠ ' + c.value); }
    else if (c.type === 'radius'){ var r = revEntById(sk, c.entity); if (!r || Math.abs(r.r - c.value) > eps) bad.push('radius ' + c.entity + ' ≠ ' + c.value); }
    else if (c.type === 'distance'){
      var da = revEntPoint(sk, c.a), db = revEntPoint(sk, c.b);
      if (c.axis === 'x'){ if (!da || !db || Math.abs(Math.abs(da[0] - db[0]) - c.value) > eps) bad.push('distance-x ' + c.a + ' / ' + c.b); }
      else if (c.axis === 'y'){ if (!da || !db || Math.abs(Math.abs(da[1] - db[1]) - c.value) > eps) bad.push('distance-y ' + c.a + ' / ' + c.b); }
      else if (!da || !db || Math.abs(dist(da, db) - c.value) > eps) bad.push('distance ' + c.a + ' / ' + c.b);
    }
    else if (c.type === 'tangent'){
      var arc = revEntById(sk, c.arc), ln = revEntById(sk, c.line);
      if (!arc || !ln) { bad.push('tangent ' + c.arc + ' / ' + c.line); return; }
      var dx = ln.p2[0] - ln.p1[0], dy = ln.p2[1] - ln.p1[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
      var dd = Math.abs((arc.c[0] - ln.p1[0]) * dy - (arc.c[1] - ln.p1[1]) * dx) / L;
      if (Math.abs(dd - arc.r) > 1e-4) bad.push('tangent ' + c.arc + ' / ' + c.line);
    }
    else if (c.type === 'angle'){
      var ar = revEntById(sk, c.entity);
      if (!ar || Math.abs(((c.which === 'start' ? ar.a1 : ar.a2) - c.value + 540) % 360 - 180) > 1e-6) bad.push('angle ' + c.entity + '.' + c.which);
    }
  });
  return bad;
}
/* Shared-solver dispatch (gap 2). If the shared solver is embedded it
   solves the sketch and its report is recorded; otherwise the sketch is
   evaluated directly from its driving dimensions (all entities are placed
   from fitted values at construction) and every constraint is verified
   geometrically. solverPending:true until gap 2 lands planegcs. */
function revSolveSketch(sk){
  if (typeof DSN_SOLVER !== 'undefined' && DSN_SOLVER && typeof DSN_SOLVER.solve === 'function'){
    var r = DSN_SOLVER.solve(sk);
    sk.solvedBy = 'shared-solver'; sk.solverPending = false; sk.solverReport = r;
    return r;
  }
  var violations = revVerifySketch(sk);
  var dof = revSketchDof(sk);
  sk.solvedBy = 'dimension-evaluation'; sk.solverPending = true;
  sk.dof = dof.status; sk.dofOk = dof.remaining === 0;
  return { ok: violations.length === 0, method: 'dimension-evaluation', dofRemaining: dof.remaining, violations: violations,
    note: 'Shared constraint solver (planegcs) not embedded yet — gap 2. Sketch placed from driving dimensions; constraints verified, not solved.' };
}

/* Feature-tree inference from recognised features.
   Input: the v5.2 recognition result (fitted parameters + fit errors per
   feature) and the input triangle soup (only read, for region extents).
   Rules, in order — each rule records its source feature id, confidence
   and fit error on the feature it builds, so the tree is traceable to the
   measurement:
   · base plate — the two largest parallel planes with normal ≈ Z; the
     upper one is the top face, the lower the bottom; thickness is their
     separation, W × D from the top face's region vertices. Side-wall
     planes are consumed by the plate, not separate features.
   · holes — `hole` features with axis ≈ Z. Coaxial holes group: the
     smallest diameter is the through bore, a larger coaxial diameter
     with a wall ending inside the plate is a counterbore (depth from the
     wall's axial extent). The group at the plate centre is the bore;
     four equal-diameter holes symmetric about both centrelines become a
     linear pattern; other holes become individual hole features.
   · boss — an outward cylinder (radialDot > 0, span > 300°) with axis
     ≈ Z; height from the plate top to its top-cap plane.
   · dome — a sphere whose centre sits on the plate top; revolved dome.
   · fillet — a `fillet` feature (small radius, limited span, next to a
     plane); recorded with its fitted radius and the planes next to it.
   · cone coaxial with a hole — a countersink on that hole.
   Anything usable that no rule covers, and every candidate / undecided /
   rejected feature, lands in `candidates` with its reason — never built,
   never silently guessed. */
function revReconstruct(rec, tris, opts){
  opts = opts || {};
  var tol = rec.tol || 0.10;
  var accepted = opts.accepted || {};
  var usable = [], candidates = [], excluded = [];
  rec.features.forEach(function (f){
    if (accepted[f.id] === 'rejected'){ excluded.push({ id: f.id, type: f.type, label: f.label, confidence: f.confidence, status: f.status, reason: 'Rejected by you — excluded from the reconstruction', evidence: f.evidence }); return; }
    if (f.status === 'recognised' || accepted[f.id] === 'accepted') usable.push(f);
    else candidates.push({ id: f.id, type: f.type, label: f.label, confidence: f.confidence, status: f.status,
      reason: f.status === 'candidate' ? 'Candidate — the recogniser could not decide (confidence ' + f.confidence.toFixed(2) + '). Accept it in step 3 to include it, or reject it.' : 'Undecided — no primitive fits within tolerance. Needs your decision.',
      evidence: f.evidence, params: f.params });
  });
  var assumptions = [];
  function isZ(v){ return Math.abs(Math.abs(v[2]) - 1) < 0.005; }
  function srcOf(f){ return { featureId: f.id, confidence: f.confidence, rms: f.rms, max: f.max }; }
  // --- base plate ---
  var zPlanes = usable.filter(function (f){ return f.type === 'plane' && isZ(f.params.normal); });
  zPlanes.sort(function (a, b){ return b.area - a.area; });
  if (!zPlanes.length) return { error: 'No base plane found — the scan has no dominant plane normal to Z, so no plate can be inferred. All features are listed as candidates.', tree: [], sketches: {}, params: null, candidates: candidates.concat(usable.map(function (f){ return { id: f.id, type: f.type, label: f.label, confidence: f.confidence, status: f.status, reason: 'No base plane — nothing was built', evidence: f.evidence, params: f.params }; })), excluded: excluded, assumptions: assumptions };
  // The plate faces are the two LARGEST-area Z planes — never the highest /
  // lowest centroid: a soup can carry small caps above the plate (e.g. a
  // bore tube sticking 0.1 mm proud of a boss), which would otherwise be
  // mistaken for the top face.
  zPlanes.sort(function (a, b){ return b.area - a.area; });
  var faceA = zPlanes[0], faceB = null, k;
  for (k = 1; k < zPlanes.length; k++){
    if (Math.abs(zPlanes[k].params.centre[2] - faceA.params.centre[2]) > tol){ faceB = zPlanes[k]; break; }
  }
  var topPlane = faceA, botPlane = faceB;
  if (faceB){
    if (faceB.params.centre[2] > faceA.params.centre[2]){ topPlane = faceB; botPlane = faceA; }
    else { topPlane = faceA; botPlane = faceB; }
  }
  var topZ = topPlane.params.centre[2], botZ = botPlane ? botPlane.params.centre[2] : topZ;
  var t;
  if (!botPlane){
    var bb = revBBox(revFeatureVerts(rec, tris, topPlane));
    t = Math.abs(bb.mx[2] - bb.mn[2]);
    assumptions.push('Only one Z plane found — plate thickness taken from the scan bounding box (' + revR2(t) + ' mm), not from a fitted bottom plane.');
    topZ = bb.mx[2]; botZ = bb.mn[2];
  } else t = Math.abs(topZ - botZ);
  // Plate extents from ALL its planes (top + bottom + side walls): the top
  // face alone is smaller than the plate when the scan carries an edge
  // break / bevel, while the side walls reach the true outline.
  var sidePlanes = usable.filter(function (f){ return f.type === 'plane' && !isZ(f.params.normal); });
  var plateVerts = [];
  [topPlane, botPlane].concat(sidePlanes).forEach(function (f){ if (f) plateVerts = plateVerts.concat(revFeatureVerts(rec, tris, f)); });
  var tb = revBBox(plateVerts);
  var w = tb.mx[0] - tb.mn[0], d = tb.mx[1] - tb.mn[1];
  var cx = (tb.mn[0] + tb.mx[0]) / 2, cy = (tb.mn[1] + tb.mx[1]) / 2;
  if (Math.abs(cx) > 0.5 || Math.abs(cy) > 0.5) assumptions.push('Plate centre is at (' + revR2(cx) + ', ' + revR2(cy) + ') in scan coordinates — the reconstruction recentres it on the origin; the offset is recorded, not silently dropped.');
  // Guard: the fitted plate must cover a plausible share of the scan
  // outline. If the real plate faces were left as low-confidence
  // candidates (e.g. bevel bands merged into them, biasing the fit), the
  // two largest recognised Z planes can be small caps on a boss instead
  // of the plate — building from them would silently produce a wrong,
  // shrunken plate. Refuse and say so rather than build it.
  if (tris && tris.length >= 9){
    var smn = [Infinity, Infinity, Infinity], smx = [-Infinity, -Infinity, -Infinity];
    for (var si = 0; si < tris.length; si += 3){
      for (var ax = 0; ax < 3; ax++){ if (tris[si + ax] < smn[ax]) smn[ax] = tris[si + ax]; if (tris[si + ax] > smx[ax]) smx[ax] = tris[si + ax]; }
    }
    var scanArea = (smx[0] - smn[0]) * (smx[1] - smn[1]);
    if (scanArea > 0 && w * d < 0.5 * scanArea){
      return { error: 'Base plate (' + revR2(w) + ' × ' + revR2(d) + ' mm, ' + revR2(w * d) + ' mm²) covers less than half the scan outline (' + revR2(smx[0] - smn[0]) + ' × ' + revR2(smx[1] - smn[1]) + ' mm, ' + revR2(scanArea) + ' mm²) — the fitted plate faces are probably not the plate (bevel bands merged into them leave them as low-confidence candidates). Nothing was built; accept the plate faces in step 3 to retry, or re-scan without the edge break.', tree: [], sketches: {}, params: null, candidates: candidates.concat(usable.map(function (f){ return { id: f.id, type: f.type, label: f.label, confidence: f.confidence, status: f.status, reason: 'Base plate rejected by the outline guard — nothing was built', evidence: f.evidence, params: f.params }; })), excluded: excluded, assumptions: assumptions };
    }
  }
  // --- holes (axis ~ Z), grouped coaxially ---
  var zHoles = usable.filter(function (f){ return f.type === 'hole' && isZ(f.params.axis); });
  var groups = [];
  zHoles.forEach(function (h){
    var p = [h.params.centre[0] - cx, h.params.centre[1] - cy];
    var g = null;
    groups.forEach(function (gg){ if (Math.hypot(gg.x - p[0], gg.y - p[1]) <= Math.max(tol, 0.5)) g = gg; });
    if (!g){ g = { x: p[0], y: p[1], items: [] }; groups.push(g); }
    g.items.push(h);
  });
  groups.forEach(function (g){ g.items.sort(function (a, b){ return a.params.radius - b.params.radius; }); });
  var boreGroup = null, bore = null, cbore = null;
  groups.forEach(function (g){ if (Math.hypot(g.x, g.y) <= 1.0 && (!boreGroup || g.items[0].params.radius > boreGroup.items[0].params.radius)) boreGroup = g; });
  if (boreGroup){
    bore = boreGroup.items[0];
    if (boreGroup.items.length > 1){
      cbore = boreGroup.items[boreGroup.items.length - 1];
      var cv = revFeatureVerts(rec, tris, cbore);
      if (cv.length){ var cb = revBBox(cv); cbore._depth = Math.max(0, topZ - cb.mn[2]); }
      else { cbore._depth = null; assumptions.push('Counterbore Ø' + revR2(2 * cbore.params.radius) + ' is rim-only (no wall region) — depth unknown; the counterbore is built at the fitted depth only if a wall is present, otherwise it is listed as a candidate.'); }
    }
    groups.splice(groups.indexOf(boreGroup), 1);
  }
  var cornerHoles = [];
  groups.forEach(function (g){
    g.items.forEach(function (h){
      if (g.items.length > 1) candidates.push({ id: h.id, type: h.type, label: h.label, confidence: h.confidence, status: h.status, reason: 'Coaxial hole group with ' + g.items.length + ' diameters at (' + revR2(g.x) + ', ' + revR2(g.y) + ') that is not the central bore — ambiguous; needs your decision.', evidence: h.evidence, params: h.params });
      else cornerHoles.push({ f: h, x: g.x, y: g.y, r: h.params.radius });
    });
  });
  var pattern = null, singleHoles = [];
  if (cornerHoles.length === 4){
    var r0 = cornerHoles[0].r, allEq = cornerHoles.every(function (h){ return Math.abs(h.r - r0) <= tol; });
    var xs = cornerHoles.map(function (h){ return Math.abs(h.x); }), ys = cornerHoles.map(function (h){ return Math.abs(h.y); });
    var sym = xs.every(function (x){ return Math.abs(x - xs[0]) <= tol; }) && ys.every(function (y){ return Math.abs(y - ys[0]) <= tol; });
    if (allEq && sym) pattern = { holes: cornerHoles, r: r0, insetX: w / 2 - xs[0], insetY: d / 2 - ys[0] };
    else singleHoles = cornerHoles;
  } else singleHoles = cornerHoles;
  var holeDia = pattern ? 2 * pattern.r : (singleHoles.length ? 2 * singleHoles[0].r : 0);
  var holeInset = pattern ? pattern.insetX : (singleHoles.length ? Math.min(w / 2 - Math.abs(singleHoles[0].x), d / 2 - Math.abs(singleHoles[0].y)) : 14);
  if (pattern && Math.abs(pattern.insetX - pattern.insetY) > tol) assumptions.push('Corner-hole insets differ in X (' + revR2(pattern.insetX) + ' mm) and Y (' + revR2(pattern.insetY) + ' mm) — the pattern keeps both; the single holeInset parameter reports the X value.');
  // --- boss (outward cylinder, axis ~ Z) ---
  var bossCyl = null;
  usable.forEach(function (f){
    if (f.type !== 'cylinder' || f.params.radialDot <= 0 || f.params.spanDeg <= 300 || !isZ(f.params.axis)) return;
    if (!bossCyl || f.area > bossCyl.area) bossCyl = f;
  });
  var boss = null;
  if (bossCyl){
    var bc = [bossCyl.params.centre[0] - cx, bossCyl.params.centre[1] - cy];
    var bossH = null, bossTop = null;
    // Candidate top-cap planes: Z planes above the plate top whose outline
    // contains the boss centre.
    var capCands = [];
    zPlanes.forEach(function (f){
      var fz = f.params.centre[2];
      if (fz <= topZ + 0.5 || f === topPlane || f === botPlane) return;
      var fb = revBBox(revFeatureVerts(rec, tris, f));
      if (bc[0] >= fb.mn[0] - cx - tol && bc[0] <= fb.mx[0] - cx + tol && bc[1] >= fb.mn[1] - cy - tol && bc[1] <= fb.mx[1] - cy + tol) capCands.push(f);
    });
    // Primary measurement: the boss wall's own axial extent (its vertices
    // run exactly from the plate top to the boss top). The top-cap plane
    // is only a fallback — a soup may carry a second cap (e.g. a bore
    // tube sticking 0.1 mm proud) that would bias the plane reading.
    var bv = revFeatureVerts(rec, tris, bossCyl);
    if (bv.length){
      var bb2 = revBBox(bv); bossH = Math.max(0, bb2.mx[2] - topZ);
      // The true top cap is the one whose z matches the wall top — not
      // the highest candidate, which may be the proud tube cap.
      var wallTop = bb2.mx[2], bestD = Infinity;
      capCands.forEach(function (f){ var dd = Math.abs(f.params.centre[2] - wallTop); if (dd < bestD){ bestD = dd; bossTop = f; } });
    } else if (capCands.length){
      capCands.forEach(function (f){ if (!bossTop || f.params.centre[2] > bossTop.params.centre[2]) bossTop = f; });
      bossH = bossTop.params.centre[2] - topZ;
    }
    if (bossH == null || bossH <= 0){ candidates.push({ id: bossCyl.id, type: 'cylinder', label: bossCyl.label, confidence: bossCyl.confidence, status: bossCyl.status, reason: 'Boss cylinder found but its height cannot be measured (no top-cap plane, no axial extent) — needs your decision.', evidence: bossCyl.evidence, params: bossCyl.params }); }
    else boss = { f: bossCyl, x: bc[0], y: bc[1], r: bossCyl.params.radius, h: bossH, topPlane: bossTop };
  }
  // --- soup-duplicate walls: outward cylinders coaxial with the bore ---
  // A soup of overlapping solids shows the same physical wall twice (the
  // extrusion wall + a tube). A tube with the bore radius is the bore wall
  // through the boss; a larger tube whose axial extent lies inside the
  // plate is the counterbore wall. Both are consumed, not built twice.
  var boreWallDupes = [];
  usable.forEach(function (f){
    if (f.type !== 'cylinder' || (boss && f === boss.f) || f.params.radialDot <= 0 || !isZ(f.params.axis)) return;
    if (!bore) return;
    var dx = (f.params.centre[0] - cx) - (bore.params.centre[0] - cx);
    var dy = (f.params.centre[1] - cy) - (bore.params.centre[1] - cy);
    if (Math.hypot(dx, dy) > Math.max(tol, 0.5)) return;
    if (Math.abs(f.params.radius - bore.params.radius) <= tol){
      boreWallDupes.push(f);
      assumptions.push('Bore wall also appears as a separate outward cylinder (' + f.id + ', Ø' + revR2(2 * f.params.radius) + ') through the boss — the same wall, not a second bore.');
    } else if (f.params.radius > bore.params.radius){
      var tv = revFeatureVerts(rec, tris, f);
      if (!tv.length) return;
      var tb2 = revBBox(tv);
      if (tb2.mn[2] >= botZ - tol && tb2.mx[2] <= topZ + tol){
        if (!cbore){ cbore = f; cbore._depth = Math.max(0, topZ - tb2.mn[2]); }
        else if (Math.abs(2 * f.params.radius - 2 * cbore.params.radius) > tol){
          candidates.push({ id: f.id, type: 'cylinder', label: f.label, confidence: f.confidence, status: f.status, reason: 'Second counterbore-diameter wall (Ø' + revR2(2 * f.params.radius) + ') disagrees with the fitted counterbore Ø' + revR2(2 * cbore.params.radius) + ' — needs your decision.', evidence: f.evidence, params: f.params });
        } else {
          boreWallDupes.push(f);
          assumptions.push('Counterbore wall also appears as a separate outward cylinder (' + f.id + ', Ø' + revR2(2 * f.params.radius) + ') — the same wall, not a second counterbore.');
        }
      }
    }
  });
  // --- dome (sphere on the plate top) ---
  // A dome must be big enough and sit on the plate with its base circle
  // inside the outline. A small sphere at a plate corner is a corner
  // round from an edge break, not a dome — it goes to candidates.
  var dome = null, domeRejected = [];
  usable.forEach(function (f){
    if (f.type !== 'sphere') return;
    var dc = [f.params.centre[0] - cx, f.params.centre[1] - cy, f.params.centre[2]];
    var plausible = f.params.radius >= 5 && Math.abs(dc[2] - topZ) <= f.params.radius * 0.25 + tol
      && Math.abs(dc[0]) + f.params.radius <= w / 2 + tol && Math.abs(dc[1]) + f.params.radius <= d / 2 + tol;
    if (!plausible){
      domeRejected.push(f);
      candidates.push({ id: f.id, type: 'sphere', label: f.label, confidence: f.confidence, status: f.status,
        reason: 'Sphere R' + revR2(f.params.radius) + ' at (' + revR2(dc[0]) + ', ' + revR2(dc[1]) + ') is not a plausible dome (too small, off the plate top, or its base circle does not fit the plate) — most likely a corner round. Needs your decision.',
        evidence: f.evidence, params: f.params });
      return;
    }
    if (!dome || f.area > dome.f.area) dome = { f: f, x: dc[0], y: dc[1], zc: dc[2], r: f.params.radius };
  });
  if (dome && Math.abs(dome.zc - topZ) > dome.r * 0.25 + tol) assumptions.push('Dome sphere centre is ' + revR2(dome.zc - topZ) + ' mm above the plate top (a full hemisphere would sit on it) — the dome is built as a hemisphere on the top face with the fitted radius; the offset is recorded.');
  // --- fillets ---
  // Frame remap (kernel fillet fix): the fitted band lives in scan
  // coordinates — bottom face at botZ, top face at topZ — but the rebuilt
  // solid is z 0..t, so the fillet op must carry rebuilt-frame values.
  // The axis centre shifts by -botZ; nearZ becomes the rebuilt-frame z of
  // the EDGE being filleted — the plate face the band rounds (0 for a
  // bottom band, t for a top band) — not the band's max z in scan frame:
  // a bottom band's max z is botZ+R (where it meets the wall) and a top
  // band's is topZ, so a plain -botZ shift of nearZ lands the bottom op
  // at z=R (bracket: 0.5, plate: 3), where the rebuilt box has no edge —
  // the naive shift was tried and still throws 'fillet: no edges found
  // at z=0.5' / 'z=3'. Which face the band rounds is read off the band's
  // own extent: a bottom band touches the bottom face (min z = botZ), a
  // top band touches the top face (max z = topZ); the fitted axis centre,
  // remapped, is the fallback (it sits R from the face it rounds, so the
  // plate half it falls in names the face).
  var fillets = [];
  usable.forEach(function (f){
    if (f.type !== 'fillet') return;
    var fv = revFeatureVerts(rec, tris, f);
    var fbb = fv.length ? revBBox(fv) : null;
    var nearZ = null, centre = f.params.centre;
    if (fbb && centre){
      var czReb = centre[2] - botZ;
      centre = [centre[0], centre[1], czReb];
      if (Math.abs(fbb.mn[2] - botZ) <= tol) nearZ = 0;
      else if (Math.abs(fbb.mx[2] - topZ) <= tol) nearZ = t;
      else nearZ = czReb <= t / 2 ? 0 : t;
    }
    var adj = [];
    usable.forEach(function (g){ if (g.type !== 'plane' || g === f) return; var dist = Math.abs(rvDot(g.params.normal, [f.params.centre[0] - g.params.centre[0], f.params.centre[1] - g.params.centre[1], f.params.centre[2] - g.params.centre[2]])); if (dist <= f.params.radius + tol) adj.push(g.id); });
    // Edge length: the band's extent along its fitted axis, and the axis
    // line itself — the kernel fillet op needs both to fillet only the
    // recognised edge (not every top edge at that height).
    var edgeLen = null;
    if (fv.length && f.params.axis && f.params.centre){
      var t0 = Infinity, t1 = -Infinity;
      fv.forEach(function (v){ var tt = (v[0] - f.params.centre[0]) * f.params.axis[0] + (v[1] - f.params.centre[1]) * f.params.axis[1] + (v[2] - f.params.centre[2]) * f.params.axis[2]; if (tt < t0) t0 = tt; if (tt > t1) t1 = tt; });
      edgeLen = t1 - t0;
    }
    fillets.push({ f: f, r: f.params.radius, nearZ: nearZ, adjacentPlanes: adj, edgeLen: edgeLen, axis: f.params.axis, centre: centre });
  });
  // --- cones coaxial with the bore -> countersink; other cones -> candidate ---
  var countersink = null;
  usable.forEach(function (f){
    if (f.type !== 'cone') return;
    if (bore && isZ(f.params.axis) && Math.hypot(f.params.apex[0] - cx - (bore.params.centre[0] - cx), f.params.apex[1] - cy - (bore.params.centre[1] - cy)) <= Math.max(tol, 0.5)){
      countersink = { f: f, halfAngle: f.params.halfAngle, includedAngle: 2 * f.params.halfAngle * 180 / Math.PI };
    } else candidates.push({ id: f.id, type: 'cone', label: f.label, confidence: f.confidence, status: f.status, reason: 'Cone with no bore to countersink — a revolved cone feature is not built in this slice; needs your decision.', evidence: f.evidence, params: f.params });
  });
  // --- soup-duplicate faces: a tube cap coplanar with a plate face ---
  // A soup of overlapping solids carries the same face twice: a bore tube
  // sticking 0.1 mm proud of the boss leaves a cap at z = bossTop + 0.1,
  // and its bottom cap sits 0.1 mm under the plate top. Those caps are
  // the same face, not separate features — consume them when they are
  // near-coincident in Z with a plate / boss-top face AND their outline
  // lies inside that face's outline.
  var dupTol = Math.max(tol, 0.15);
  var faceRefs = [];
  if (topPlane) faceRefs.push({ f: topPlane, z: topZ });
  if (botPlane) faceRefs.push({ f: botPlane, z: botZ });
  if (boss && boss.topPlane) faceRefs.push({ f: boss.topPlane, z: boss.topPlane.params.centre[2] });
  var dupFaces = [];
  usable.forEach(function (f){
    if (f.type !== 'plane' || !isZ(f.params.normal)) return;
    if (f === topPlane || f === botPlane || (boss && f === boss.topPlane)) return;
    var fz = f.params.centre[2];
    var ref = null;
    faceRefs.forEach(function (r){ if (!ref && Math.abs(fz - r.z) <= dupTol) ref = r; });
    if (!ref) return;
    var fv2 = revFeatureVerts(rec, tris, f), rv2 = revFeatureVerts(rec, tris, ref.f);
    if (!fv2.length || !rv2.length) return;
    var fb = revBBox(fv2), rb = revBBox(rv2);
    if (fb.mn[0] >= rb.mn[0] - tol && fb.mx[0] <= rb.mx[0] + tol && fb.mn[1] >= rb.mn[1] - tol && fb.mx[1] <= rb.mx[1] + tol){
      dupFaces.push(f);
      assumptions.push('Plane ' + f.id + ' at z = ' + revR2(fz) + ' mm is the same face as ' + ref.f.id + ' (z = ' + revR2(ref.z) + ' mm) seen twice in the soup — consumed as a duplicate, not a separate feature.');
    }
  });
  // --- anything usable that no rule consumed ---
  var consumed = {};
  dupFaces.forEach(function (f){ consumed[f.id] = 1; });
  [topPlane, botPlane].forEach(function (f){ if (f) consumed[f.id] = 1; });
  sidePlanes.forEach(function (f){ consumed[f.id] = 1; });
  if (bore) boreGroup.items.forEach(function (h){ consumed[h.id] = 1; });
  if (cbore) consumed[cbore.id] = 1; // hole-group or tube counterbore wall
  boreWallDupes.forEach(function (f){ consumed[f.id] = 1; });
  cornerHoles.forEach(function (h){ consumed[h.f.id] = 1; });
  if (boss) consumed[boss.f.id] = 1; if (boss && boss.topPlane) consumed[boss.topPlane.id] = 1;
  if (dome) consumed[dome.f.id] = 1;
  domeRejected.forEach(function (f){ consumed[f.id] = 1; });
  fillets.forEach(function (fl){ consumed[fl.f.id] = 1; });
  if (countersink) consumed[countersink.f.id] = 1;
  usable.forEach(function (f){
    if (consumed[f.id]) return;
    candidates.push({ id: f.id, type: f.type, label: f.label, confidence: f.confidence, status: f.status,
      reason: 'Recognised but not reconstructed in this slice — ' + (f.type === 'plane' ? 'a plane that is neither the base, a side wall nor a boss top cap' : f.type === 'cylinder' ? 'a cylinder that is neither a boss nor a hole wall (axis or span outside the plate rules)' : f.type === 'hole' ? 'a hole whose axis is not normal to the base plane' : 'no inference rule covers this feature type yet') + '. Needs your decision.',
      evidence: f.evidence, params: f.params });
  });
  // --- parameters (S.design-compatible) ---
  var params = { w: revR2(w), d: revR2(d), t: revR2(t),
    holeDia: revR2(holeDia), boreDia: bore ? revR2(2 * bore.params.radius) : 0,
    cboreDia: (cbore && cbore._depth != null) ? revR2(2 * cbore.params.radius) : 0,
    cboreDepth: (cbore && cbore._depth != null) ? revR2(cbore._depth) : 0,
    bossDia: boss ? revR2(2 * boss.r) : 0, bossH: boss ? revR2(boss.h) : 0,
    domeR: dome ? revR2(dome.r) : 0, holeInset: revR2(holeInset),
    domeX: dome ? revR2(dome.x) : 0, domeY: dome ? revR2(dome.y) : 0,
    bossX: boss ? revR2(boss.x) : 0, bossY: boss ? revR2(boss.y) : 0,
    edgeBreak: 0.5, plane: 'Top (XY)', sketch: 'SK-01 Base profile' };
  if (countersink && cbore) assumptions.push('Both a counterbore and a countersink cone were fitted on the bore — the counterbore wins in this slice; the cone is listed as a candidate.');
  if (cbore && cbore._depth == null){
    candidates.push({ id: cbore.id, type: cbore.type, label: cbore.label, confidence: cbore.confidence, status: cbore.status, reason: 'Counterbore diameter fitted but depth not measurable (rim-only) — excluded from the tree until its depth is decided.', evidence: cbore.evidence, params: cbore.params });
    params.cboreDia = 0; params.cboreDepth = 0;
  }
  // --- sketches ---
  var hw = params.w / 2, hd = params.d / 2, ins = params.holeInset;
  var holePts = pattern ? pattern.holes.map(function (h){ return [revR2(h.x), revR2(h.y)]; }) : singleHoles.map(function (h){ return [revR2(h.x), revR2(h.y)]; });
  holePts.sort(function (a, b){ return (a[1] - b[1]) || (a[0] - b[0]); }); // canonical order: bottom row L→R, then top row — the symmetric pairs below assume h1=(−a,−b), h2=(+a,−b), h3=(−a,+b), h4=(+a,+b)
  var sk01 = { id: 'SK-01', name: 'SK-01 — Base Profile', plane: 'Top (XY)',
    ents: 'Rectangle · ' + (1 + holePts.length) + ' circles · 2 centrelines',
    entities: [
      { id: 'L1', type: 'line', p1: [-hw, -hd], p2: [hw, -hd] },
      { id: 'L2', type: 'line', p1: [hw, -hd], p2: [hw, hd] },
      { id: 'L3', type: 'line', p1: [hw, hd], p2: [-hw, hd] },
      { id: 'L4', type: 'line', p1: [-hw, hd], p2: [-hw, -hd] },
      { id: 'C-bore', type: 'circle', c: [0, 0], r: params.boreDia / 2 }
    ].concat(holePts.map(function (p, i){ return { id: 'C-h' + (i + 1), type: 'circle', c: p, r: params.holeDia / 2 }; })).concat([
      { id: 'P0', type: 'cpoint', p: [0, 0] },
      { id: 'CL-X', type: 'centreline', p1: [-hw, 0], p2: [hw, 0] },
      { id: 'CL-Y', type: 'centreline', p1: [0, -hd], p2: [0, hd] }
    ]),
    dimensions: [
      { id: 'D-W', key: 'w', name: 'Plate width', value: params.w, driving: true, source: topPlane.id },
      { id: 'D-D', key: 'd', name: 'Plate depth', value: params.d, driving: true, source: topPlane.id },
      { id: 'D-boreDia', key: 'boreDia', name: 'Bore Ø', value: params.boreDia, driving: true, source: bore ? bore.id : null },
      { id: 'D-holeDia', key: 'holeDia', name: 'Corner hole Ø', value: params.holeDia, driving: true, source: pattern ? pattern.holes[0].f.id : (singleHoles[0] ? singleHoles[0].f.id : null) },
      { id: 'D-insetX', key: 'holeInset', name: 'Hole inset (X)', value: params.holeInset, driving: true, source: pattern ? pattern.holes[0].f.id : (singleHoles[0] ? singleHoles[0].f.id : null) },
      { id: 'D-insetY', key: 'holeInset', name: 'Hole inset (Y)', value: pattern ? revR2(pattern.insetY) : params.holeInset, driving: true, source: pattern ? pattern.holes[0].f.id : (singleHoles[0] ? singleHoles[0].f.id : null) }
    ],
    constraints: [
      { type: 'coincident', a: 'L1.p2', b: 'L2.p1' }, { type: 'coincident', a: 'L2.p2', b: 'L3.p1' },
      { type: 'coincident', a: 'L3.p2', b: 'L4.p1' }, { type: 'coincident', a: 'L4.p2', b: 'L1.p1' },
      { type: 'horizontal', entity: 'L1' }, { type: 'horizontal', entity: 'L3' },
      { type: 'vertical', entity: 'L2' }, { type: 'vertical', entity: 'L4' },
      { type: 'coincident', a: 'P0', b: 'origin', note: 'rectangle centre (construction point P0) on the origin' },
      { type: 'distance', a: 'L1.p1', b: 'L1.p2', axis: 'x', value: params.w },
      { type: 'distance', a: 'L2.p1', b: 'L2.p2', axis: 'y', value: params.d },
      { type: 'coincident', a: 'C-bore.c', b: 'origin' },
      { type: 'diameter', entity: 'C-bore', value: params.boreDia }
    ].concat(holePts.length >= 4 ? [
      { type: 'symmetric', a: 'C-h1.c', b: 'C-h2.c', about: 'y' }, { type: 'symmetric', a: 'C-h3.c', b: 'C-h4.c', about: 'y' },
      { type: 'symmetric', a: 'C-h1.c', b: 'C-h3.c', about: 'x' },
      { type: 'equal', a: 'C-h1', b: 'C-h2' }, { type: 'equal', a: 'C-h1', b: 'C-h3' }, { type: 'equal', a: 'C-h1', b: 'C-h4' },
      { type: 'diameter', entity: 'C-h1', value: params.holeDia },
      { type: 'distance', a: 'C-h1.c', b: 'L4.p1', axis: 'x', value: params.holeInset },
      { type: 'distance', a: 'C-h1.c', b: 'L1.p1', axis: 'y', value: pattern ? revR2(pattern.insetY) : params.holeInset }
    ] : holePts.map(function (p, i){
      return { type: 'distance', a: 'C-h' + (i + 1) + '.c', b: 'origin', axis: 'x', value: Math.abs(p[0]) };
    })),
    source: [topPlane.id, bore ? bore.id : null].filter(Boolean)
  };
  // NOTE on the SK-01 DoF count (31 = 31): rectangle 16 (coincident
  // corners 8 + H/V 4 + centre P0 to origin 2 + W 1 + D 1); bore circle 3
  // (centre to origin 2 + Ø 1); four hole circles 12 (symmetric Y-pairs 4
  // + symmetric X-pair 2 + equal Ø 3 + hole Ø 1 + inset X 1 + inset Y 1).
  // Construction points / centrelines carry 0 DoF.
  var sketches = { 'SK-01': sk01 };
  if (boss){
    var bossCoaxial = Math.hypot(params.bossX, params.bossY) <= tol;
    sketches['SK-02'] = { id: 'SK-02', name: 'SK-02 — Boss Profile', plane: 'Boss face',
      ents: '1 circle · centre point on the bore axis',
      entities: [
        { id: 'C-boss', type: 'circle', c: [params.bossX, params.bossY], r: params.bossDia / 2 },
        { id: 'P-boreAxis', type: 'cpoint', p: [0, 0] }
      ],
      dimensions: [{ id: 'D-bossDia', key: 'bossDia', name: 'Boss Ø', value: params.bossDia, driving: true, source: boss.f.id }]
        .concat(bossCoaxial ? [] : [
          { id: 'D-bossX', key: 'bossX', name: 'Boss centre X', value: params.bossX, driving: true, source: boss.f.id },
          { id: 'D-bossY', key: 'bossY', name: 'Boss centre Y', value: params.bossY, driving: true, source: boss.f.id } ]),
      constraints: (bossCoaxial ? [
        { type: 'concentric', a: 'C-boss.c', b: 'P-boreAxis', note: 'boss circle concentric with the bore axis (construction point P-boreAxis = SK-01 bore centre)' }
      ] : [
        { type: 'distance', a: 'C-boss.c', b: 'origin', axis: 'x', value: Math.abs(params.bossX) },
        { type: 'distance', a: 'C-boss.c', b: 'origin', axis: 'y', value: Math.abs(params.bossY) }
      ]).concat([{ type: 'diameter', entity: 'C-boss', value: params.bossDia }]),
      source: [boss.f.id]
    };
    if (!bossCoaxial) assumptions.push('Boss centre is offset from the bore axis by (' + revR2(params.bossX) + ', ' + revR2(params.bossY) + ') mm — positioned by dimensions, not a concentric constraint.');
  }
  if (dome){
    sketches['SK-03'] = { id: 'SK-03', name: 'SK-03 — Dome Profile', plane: 'Dome tangent',
      ents: 'Arc · revolve axis',
      entities: [
        { id: 'A-dome', type: 'arc', c: [0, 0], r: params.domeR, a1: 180, a2: 0 },
        { id: 'AX-dome', type: 'axis', p1: [0, -params.domeR], p2: [0, params.domeR] }
      ],
      dimensions: [
        { id: 'D-domeR', key: 'domeR', name: 'Dome R', value: params.domeR, driving: true, source: dome.f.id },
        { id: 'D-domeX', key: 'domeX', name: 'Dome centre X', value: params.domeX, driving: true, source: dome.f.id },
        { id: 'D-domeY', key: 'domeY', name: 'Dome centre Y', value: params.domeY, driving: true, source: dome.f.id }
      ],
      constraints: [
        { type: 'coincident', a: 'A-dome.c', b: 'origin' },
        { type: 'radius', entity: 'A-dome', value: params.domeR },
        { type: 'angle', entity: 'A-dome', which: 'start', value: 180 },
        { type: 'angle', entity: 'A-dome', which: 'end', value: 0 }
      ],
      source: [dome.f.id]
    };
  }
  // --- feature tree (DSN shape) ---
  var tree = [], fi = 0;
  function addFeat(name, type, sketch, desc, fparams, sourceFeat){
    tree.push({ i: ++fi, id: 'F' + fi, name: name, type: type, sketch: sketch, desc: desc, params: fparams || {},
      source: sourceFeat ? srcOf(sourceFeat) : null, status: 'built' });
  }
  addFeat('Pad — Base Plate', 'Extrude', 'SK-01',
    'Base plate padded from SK-01 on the Top plane. Reconstructed from ' + topPlane.id + ' (plane, conf ' + topPlane.confidence.toFixed(2) + ', RMS ' + (topPlane.rms == null ? '—' : topPlane.rms.toFixed(3)) + ' mm) and ' + botPlane.id + '.',
    { w: params.w, d: params.d, t: params.t }, topPlane);
  if (bore){
    addFeat('Hole — Bore' + (cbore && params.cboreDia ? ' + Counterbore' : '') + (countersink ? ' + Countersink' : ''), 'Hole', 'SK-01',
      'Through bore Ø' + params.boreDia + ' mm' + (params.cboreDia ? ' with counterbore Ø' + params.cboreDia + ' × ' + params.cboreDepth + ' mm deep' : '') + (countersink ? ' with countersink ' + revR2(countersink.includedAngle) + '° included' : '') + ', Hole Wizard style. Reconstructed from ' + bore.id + ' (hole, conf ' + bore.confidence.toFixed(2) + ', RMS ' + (bore.rms == null ? '—' : bore.rms.toFixed(3)) + ' mm).',
      { boreDia: params.boreDia, cboreDia: params.cboreDia, cboreDepth: params.cboreDepth }, bore);
  }
  if (boss){
    addFeat('Boss — Extruded Boss/Base', 'Extrude', 'SK-02',
      'Circular boss padded from SK-02, concentric with the bore. Reconstructed from ' + boss.f.id + ' (cylinder, conf ' + boss.f.confidence.toFixed(2) + ', RMS ' + (boss.f.rms == null ? '—' : boss.f.rms.toFixed(3)) + ' mm).',
      { bossDia: params.bossDia, bossH: params.bossH, x: params.bossX, y: params.bossY }, boss.f);
  }
  if (pattern){
    addFeat('Pattern — Corner Holes ×4', 'Linear pattern', 'SK-01',
      'Four corner holes patterned from the SK-01 positions, inset ' + params.holeInset + ' mm from both edges. Reconstructed from ' + pattern.holes.map(function (h){ return h.f.id; }).join(', ') + '.',
      { holeDia: params.holeDia, n: 4, insetX: revR2(pattern.insetX), insetY: revR2(pattern.insetY) }, pattern.holes[0].f);
  } else singleHoles.forEach(function (h){
    addFeat('Hole — Ø' + revR2(2 * h.r) + ' at (' + revR2(h.x) + ', ' + revR2(h.y) + ')', 'Hole', 'SK-01',
      'Individual hole from ' + h.f.id + ' (conf ' + h.f.confidence.toFixed(2) + ', RMS ' + (h.f.rms == null ? '—' : h.f.rms.toFixed(3)) + ' mm).',
      { holeDia: revR2(2 * h.r), x: revR2(h.x), y: revR2(h.y) }, h.f);
  });
  if (dome){
    addFeat('Dome — Revolved Boss/Base', 'Revolve', 'SK-03',
      'Spherical dome revolved from the SK-03 arc profile. Reconstructed from ' + dome.f.id + ' (sphere, conf ' + dome.f.confidence.toFixed(2) + ', RMS ' + (dome.f.rms == null ? '—' : dome.f.rms.toFixed(3)) + ' mm).',
      { domeR: params.domeR, x: params.domeX, y: params.domeY }, dome.f);
  }
  fillets.forEach(function (fl){
    addFeat('Fillet — R' + revR2(fl.r), 'Fillet', null,
      'Constant-radius fillet, fitted R' + revR2(fl.r) + ' mm, next to plane(s) ' + (fl.adjacentPlanes.join(', ') || '—') + '. Reconstructed from ' + fl.f.id + ' (fillet, conf ' + fl.f.confidence.toFixed(2) + ', RMS ' + (fl.f.rms == null ? '—' : fl.f.rms.toFixed(3)) + ' mm).',
      { r: revR2(fl.r), nearZ: fl.nearZ == null ? null : revR2(fl.nearZ), adjacentPlanes: fl.adjacentPlanes, edgeLen: fl.edgeLen == null ? null : revR2(fl.edgeLen), axis: fl.axis, centre: fl.centre }, fl.f);
  });
  // solve + verify every sketch through the shared-solver path
  var solveReports = {};
  Object.keys(sketches).forEach(function (k){
    var sk = sketches[k];
    solveReports[k] = revSolveSketch(sk);
    var dof = revSketchDof(sk);
    sk.dof = dof.status; sk.dofOk = dof.remaining === 0;
    sk.cons = (sk.constraints || []).map(function (c){
      if (c.type === 'coincident') return 'Coincident — ' + c.a + ' / ' + c.b;
      if (c.type === 'horizontal') return 'Horizontal — ' + c.entity;
      if (c.type === 'vertical') return 'Vertical — ' + c.entity;
      if (c.type === 'concentric') return 'Concentric — ' + c.a + ' to ' + c.b;
      if (c.type === 'equal') return 'Equal — ' + c.a + ' / ' + c.b;
      if (c.type === 'symmetric') return 'Symmetric — ' + c.a + ' / ' + c.b + ' about ' + (c.about === 'y' ? 'Y' : 'X') + ' centreline';
      if (c.type === 'diameter') return 'Driving dimension — ' + c.entity + ' Ø' + c.value;
      if (c.type === 'radius') return 'Driving dimension — ' + c.entity + ' R' + c.value;
      if (c.type === 'distance') return 'Driving dimension — ' + c.a + ' / ' + c.b + ' ' + c.value + ' mm';
      if (c.type === 'angle') return 'Driving dimension — ' + c.entity + ' ' + c.which + ' angle ' + c.value + '°';
      return c.type;
    });
  });
  var recon = { sourceChecksum: (typeof S !== 'undefined' && S.model && S.model.checksum) ? S.model.checksum : null,
    tol: tol, tree: tree, sketches: sketches, params: params, candidates: candidates, excluded: excluded,
    consumedIds: Object.keys(consumed),
    assumptions: assumptions, solveReports: solveReports,
    material: 'PLA (default)', density: 1.24,
    volume: 0, massKg: 0, kernelOps: [], deviation: null };
  recon.volume = revTreeVolume(recon, null);
  recon.massKg = recon.volume / 1000 * recon.density / 1000;
  recon.kernelOps = revKernelOps(recon);
  recon.deviation = revRebuildDeviation(rec, recon, opts.scanVol != null ? opts.scanVol : ((typeof S !== 'undefined' && S.model) ? S.model.vol : null));
  return recon;
}

/* Analytic evaluation of a reconstruction tree — the same feature walk
   Design's rollback bar uses (dsnOn: feature i on iff i <= rollback and
   not suppressed). Volume is exact for plate / holes / bore / counterbore /
   boss / hemisphere dome; the fillet term is the standard
   (1 − π/4)·R²·L edge-removal approximation and is labelled as such.
   The dome is a full hemisphere (2/3)πR³ — Design's bracket estimator
   (designVol) multiplies it by 0.35, a fudge this evaluator does not
   repeat; the two agree on every dimension-change delta. */
function revTreeVolume(recon, rollback){
  var p = recon.params, tree = recon.tree, suppr = (typeof DSN !== 'undefined' && DSN.suppr) ? DSN.suppr : {};
  var rb = rollback == null ? tree.length : rollback;
  var on = {};
  tree.forEach(function (f){ on[f.id] = f.i <= rb && !suppr[f.id]; });
  var v = 0, bossOn = false, filletSets = {};
  tree.forEach(function (f){
    if (!on[f.id]) return;
    if (f.type === 'Extrude' && /Base Plate/.test(f.name)) v += p.w * p.d * p.t;
    else if (f.type === 'Extrude' && /Boss/.test(f.name)){ v += Math.PI * Math.pow(p.bossDia / 2, 2) * p.bossH; bossOn = true; }
    else if (f.type === 'Hole' && /Bore/.test(f.name)){
      v -= Math.PI * Math.pow(p.boreDia / 2, 2) * (p.t + (bossOn || (p.bossDia && p.bossH) ? p.bossH : 0));
      if (p.cboreDia && p.cboreDepth) v -= Math.PI * (Math.pow(p.cboreDia / 2, 2) - Math.pow(p.boreDia / 2, 2)) * p.cboreDepth;
    }
    else if (f.type === 'Hole' && /Ø/.test(f.name)) v -= Math.PI * Math.pow((f.params.holeDia || 0) / 2, 2) * p.t;
    else if (f.type === 'Linear pattern') v -= (f.params.n || 4) * Math.PI * Math.pow(p.holeDia / 2, 2) * p.t;
    else if (f.type === 'Revolve' && /Dome/.test(f.name)) v += (2 / 3) * Math.PI * Math.pow(p.domeR, 3);
    else if (f.type === 'Fillet'){
      // One edge set (one radius at one height) is subtracted once, however
      // many recognised bands it was segmented into — but by the summed
      // recognised edge length, not the whole perimeter: a fillet on one
      // 60 mm edge removes (1-pi/4)*R^2*60, not the full 2*(w+d). If a
      // band's length could not be measured, the set falls back to the
      // full top perimeter (the bracket edge-break case).
      var fk = f.params.r + '@' + (f.params.nearZ == null ? '?' : f.params.nearZ);
      if (!filletSets[fk]) filletSets[fk] = { r: f.params.r, len: 0, missing: false };
      if (f.params.edgeLen != null) filletSets[fk].len += f.params.edgeLen;
      else filletSets[fk].missing = true;
    }
  });
  Object.keys(filletSets).forEach(function (fk){
    var s = filletSets[fk];
    v -= (1 - Math.PI / 4) * Math.pow(s.r, 2) * (s.missing ? 2 * (p.w + p.d) : s.len);
  });
  return Math.max(0, v);
}
function revTreeMassKg(recon, rollback){ return revTreeVolume(recon, rollback) / 1000 * recon.density / 1000; }
/* OCCT op list for the fitted solid — the same tree, as kernel operations.
   Order matters: plate, fuse boss, then the cuts (bore through plate +
   boss, counterbore from the top face down, corner holes), fuse dome
   (hemisphere only — the worker cuts the sphere below its centre plane
   before fusing, so no cap can poke out below the plate), fillet last.
   The dome is fused after the cuts because the hole-cut cylinders
   overshoot 1 mm above the plate top and would otherwise clip a dome
   whose base circle overlaps a corner hole. */
function revKernelOps(recon){
  var p = recon.params, ops = [];
  ops.push({ op: 'box', x: -p.w / 2, y: -p.d / 2, z: 0, w: p.w, d: p.d, h: p.t });
  if (p.bossDia && p.bossH) ops.push({ op: 'fuse-cylinder', cx: p.bossX || 0, cy: p.bossY || 0, z0: p.t, r: p.bossDia / 2, h: p.bossH });
  if (p.boreDia){
    ops.push({ op: 'cut-cylinder', cx: 0, cy: 0, z0: -1, r: p.boreDia / 2, h: p.t + p.bossH + 2 });
    if (p.cboreDia && p.cboreDepth) ops.push({ op: 'cut-cylinder', cx: 0, cy: 0, z0: p.t - p.cboreDepth, r: p.cboreDia / 2, h: p.cboreDepth });
  }
  var holes = [];
  recon.tree.forEach(function (f){
    if (f.type === 'Linear pattern'){
      var insX = f.params.insetX, insY = f.params.insetY;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (sg){ holes.push({ x: sg[0] * (p.w / 2 - insX), y: sg[1] * (p.d / 2 - insY) }); });
    } else if (f.type === 'Hole' && /Ø/.test(f.name)) holes.push({ x: f.params.x, y: f.params.y });
  });
  holes.forEach(function (h){ ops.push({ op: 'cut-cylinder', cx: h.x, cy: h.y, z0: -1, r: p.holeDia / 2, h: p.t + 2 }); });
  // Dome last (before the fillet): the hole-cut cylinders overshoot 1 mm
  // above the plate top to cut cleanly, and a dome whose base circle
  // overlaps a corner hole would lose a slice to that overshoot if it
  // were fused first. Fusing it after the cuts keeps the full hemisphere.
  if (p.domeR) ops.push({ op: 'fuse-sphere', cx: p.domeX || 0, cy: p.domeY || 0, cz: p.t, r: p.domeR });
  var seenFilletOp = {};
  recon.tree.forEach(function (f){
    if (f.type !== 'Fillet') return;
    var fz = (f.params.nearZ != null ? f.params.nearZ : p.t), fk = f.params.r + '@' + fz;
    if (!seenFilletOp[fk]) seenFilletOp[fk] = { radius: f.params.r, z: fz, edges: [] };
    // one kernel op per edge set, however many bands were recognised —
    // but the op carries each band's axis line, so the kernel fillets
    // only the recognised edges, not every top edge at that height
    if (f.params.axis && f.params.centre) seenFilletOp[fk].edges.push({ axis: f.params.axis, point: f.params.centre });
  });
  Object.keys(seenFilletOp).forEach(function (fk){
    var o = seenFilletOp[fk];
    ops.push({ op: 'fillet', radius: o.radius, z: o.z, edges: o.edges.length ? o.edges : undefined });
  });
  return ops;
}
/* Measured-vs-rebuilt deviation for the reconstruction: per built feature
   the fitted (measured) value against the rebuilt nominal — the nominal
   IS the fitted value, so the error reported is the recognition fit
   residual (RMS / p95 / max) for that feature; a feature whose max error
   exceeds tolerance is flagged as a worst area. Plus the volume check:
   scan volume vs rebuilt analytic volume vs kernel (OCCT) volume. */
function revRebuildDeviation(rec, recon, scanVol){
  var rows = [];
  recon.tree.forEach(function (f){
    var src = null;
    rec.features.forEach(function (rf){ if (f.source && rf.id === f.source.featureId) src = rf; });
    if (!src) return;
    rows.push({ featureId: f.id, sourceId: src.id, type: f.type, label: f.name,
      measured: src.detail, rebuilt: f.name,
      rms: src.rms, p95: src.p95, max: src.max, worstAt: src.worstAt,
      flagged: src.max != null && src.max > rec.tol });
  });
  var vol = { scan: scanVol, analytic: recon.volume, kernel: (REV.kernel && REV.kernel.volume) || null };
  vol.analyticErrPct = (vol.scan != null && vol.scan > 0) ? (vol.analytic - vol.scan) / vol.scan * 100 : null;
  vol.kernelErrPct = (vol.kernel != null && vol.analytic > 0) ? (vol.kernel - vol.analytic) / vol.analytic * 100 : null;
  var worst = rows.filter(function (r){ return r.flagged; }).map(function (r){ return { id: r.sourceId, label: r.label, max: r.max, worstAt: r.worstAt }; });
  return { rows: rows, worst: worst, volume: vol, tol: rec.tol,
    omitted: recon.candidates.map(function (c){ return { id: c.id, label: c.label, reason: c.reason }; }) };
}
/* Re-place every sketch entity from the current driving dimensions.
   This is what makes a dimension change real: the rectangle corners, hole
   centres, boss circle and dome arc all move with the dimensions, and the
   constraints are then re-verified (revSolveSketch) rather than assumed. */
function revApplyParamsToSketches(rc){
  var p = rc.params, sk, ent = {};
  var pat = null;
  rc.tree.forEach(function (f){ if (f.type === 'Linear pattern') pat = f; });
  var insX = pat ? pat.params.insetX : p.holeInset, insY = pat ? pat.params.insetY : p.holeInset;
  sk = rc.sketches['SK-01'];
  if (sk){
    var hw = p.w / 2, hd = p.d / 2;
    sk.entities.forEach(function (e){ ent[e.id] = e; });
    if (ent['L1']){ ent['L1'].p1 = [-hw, -hd]; ent['L1'].p2 = [hw, -hd]; }
    if (ent['L2']){ ent['L2'].p1 = [hw, -hd]; ent['L2'].p2 = [hw, hd]; }
    if (ent['L3']){ ent['L3'].p1 = [hw, hd]; ent['L3'].p2 = [-hw, hd]; }
    if (ent['L4']){ ent['L4'].p1 = [-hw, hd]; ent['L4'].p2 = [-hw, -hd]; }
    if (ent['C-bore']) ent['C-bore'].r = p.boreDia / 2;
    var pts = [[-hw + insX, -hd + insY], [hw - insX, -hd + insY], [-hw + insX, hd - insY], [hw - insX, hd - insY]];
    sk.entities.forEach(function (e){
      if (/^C-h\d+$/.test(e.id)){
        var idx = Number(e.id.slice(3)) - 1;
        if (pat && pts[idx]) e.c = pts[idx];
        e.r = p.holeDia / 2;
      }
    });
    if (ent['CL-X']){ ent['CL-X'].p1 = [-hw, 0]; ent['CL-X'].p2 = [hw, 0]; }
    if (ent['CL-Y']){ ent['CL-Y'].p1 = [0, -hd]; ent['CL-Y'].p2 = [0, hd]; }
    (sk.constraints || []).forEach(function (c){
      if (c.type === 'distance' && c.a === 'L1.p1' && c.axis === 'x') c.value = p.w;
      if (c.type === 'distance' && c.a === 'L2.p1' && c.axis === 'y') c.value = p.d;
      if (c.type === 'distance' && /^C-h1\.c$/.test(c.a) && c.axis === 'x') c.value = insX;
      if (c.type === 'distance' && /^C-h1\.c$/.test(c.a) && c.axis === 'y') c.value = insY;
    });
  }
  sk = rc.sketches['SK-02'];
  if (sk) sk.entities.forEach(function (e){ if (e.id === 'C-boss'){ e.c = [p.bossX || 0, p.bossY || 0]; e.r = p.bossDia / 2; } });
  sk = rc.sketches['SK-03'];
  if (sk) sk.entities.forEach(function (e){
    if (e.id === 'A-dome') e.r = p.domeR;
    if (e.id === 'AX-dome'){ e.p1 = [0, -p.domeR]; e.p2 = [0, p.domeR]; }
  });
}
/* Change a driving dimension and re-evaluate. Returns the before/after
   volume and mass so the caller can prove the model updates. */
function revSetDim(key, value){
  var rc = REV.reconstruction;
  if (!rc) return { error: 'No reconstruction exists yet.' };
  var from = rc.params[key];
  if (from == null) return { error: 'No driving dimension ' + key + ' in this reconstruction.' };
  var vBefore = revTreeVolume(rc, null), mBefore = revTreeMassKg(rc, null);
  rc.params[key] = revR2(Number(value));
  revApplyParamsToSketches(rc);
  var violations = [];
  Object.keys(rc.sketches).forEach(function (k){
    var sk = rc.sketches[k];
    (sk.dimensions || []).forEach(function (dm){ if (dm.key === key) dm.value = rc.params[key]; });
    (sk.constraints || []).forEach(function (c){
      if ((c.type === 'diameter' || c.type === 'radius') && c.entity === 'C-bore' && key === 'boreDia') c.value = rc.params[key];
      if (c.type === 'diameter' && c.entity === 'C-boss' && key === 'bossDia') c.value = rc.params[key];
      if (c.type === 'radius' && c.entity === 'A-dome' && key === 'domeR') c.value = rc.params[key];
      if (c.type === 'diameter' && /^C-h/.test(c.entity) && key === 'holeDia') c.value = rc.params[key];
    });
    var rep = revSolveSketch(sk);
    if (rep.violations) violations = violations.concat(rep.violations.map(function (v){ return k + ': ' + v; }));
  });
  rc.volume = revTreeVolume(rc, null); rc.massKg = revTreeMassKg(rc, null);
  rc.kernelOps = revKernelOps(rc);
  if (typeof S !== 'undefined' && S.design) S.design[key] = rc.params[key];
  if (typeof S !== 'undefined' && S.model && S.model.params) S.model.params[key] = rc.params[key];
  return { key: key, from: from, to: rc.params[key],
    volumeBefore: vBefore, volumeAfter: rc.volume, deltaVolume: rc.volume - vBefore,
    massBeforeKg: mBefore, massAfterKg: rc.massKg, deltaMassKg: rc.massKg - mBefore,
    constraintViolations: violations };
}
/* Build the reconstruction from the current recognition result. */
function revRunReconstruction(){
  if (!modelLoaded()){ toast('No model loaded — nothing to reconstruct.'); return; }
  var m = S.model, rec = REV.recognition;
  if (!rec || rec.modelSum !== m.checksum){ toast('Run recognition first — the reconstruction is built from recognised features.'); return; }
  var before = revSoupHash(m.tris);
  var rc = revReconstruct(rec.result, m.tris, { accepted: REV.accepted, scanVol: m.vol });
  var after = revSoupHash(m.tris);
  rc.soupBefore = before; rc.soupAfter = after; rc.scanUnchanged = before === after;
  REV.reconstruction = rc; REV.kernel = null;
  if (rc.error){ toast('Reconstruction could not be built: ' + rc.error); logEvent('AnalysisCompleted', 'Reverse reconstruction failed — ' + rc.error); render(); return; }
  if (!m.params) m.params = rc.params; else Object.keys(rc.params).forEach(function (k){ m.params[k] = rc.params[k]; });
  m.fittedParams = JSON.parse(JSON.stringify(rc.params));
  logEvent('AnalysisCompleted', 'Reverse reconstruction built from recognition: ' + rc.tree.length + ' features, ' + Object.keys(rc.sketches).length + ' sketches, ' + rc.candidates.length + ' candidate(s) needing a decision, volume ' + Math.round(rc.volume).toLocaleString() + ' mm³ — scan ' + (rc.scanUnchanged ? 'unchanged' : 'CHANGED — report this'));
  render();
}
/* Install the reconstruction as Design's live feature tree (same DSN
   shape Design already renders: DSN_FEATS + DSN_SK + rollback +
   suppression), then open Design. The previous Design state is saved so
   the hand-off can be undone. No Design file is touched — this writes the
   shared DSN state from Reverse, the app that owns the reconstruction. */
function revInstallReconstruction(){
  var rc = REV.reconstruction;
  if (!rc || rc.error) return false;
  if (typeof DSN_FEATS === 'undefined') return false;
  REV.prevDesign = { design: (typeof S !== 'undefined' && S.design) ? JSON.parse(JSON.stringify(S.design)) : null,
    feats: JSON.parse(JSON.stringify(DSN_FEATS)), sk: JSON.parse(JSON.stringify(DSN_SK)),
    rollback: DSN.rollback, added: JSON.parse(JSON.stringify(DSN.added || [])),
    xp: JSON.parse(JSON.stringify(DSN.xp || {})), suppr: JSON.parse(JSON.stringify(DSN.suppr || {})), sel: DSN.sel };
  if (typeof S !== 'undefined'){
    S.design = JSON.parse(JSON.stringify(rc.params));
    if (S.model) S.model.params = JSON.parse(JSON.stringify(rc.params));
  }
  DSN_FEATS = JSON.parse(JSON.stringify(rc.tree));
  DSN_SK = JSON.parse(JSON.stringify(rc.sketches));
  DSN.added = []; DSN.xp = {}; DSN.suppr = {}; DSN.rollback = DSN_FEATS.length; DSN.sel = DSN_FEATS.length ? 'F1' : 'part';
  DSN.doc = 'part'; DSN.mode = 'model';
  return true;
}
function revOpenInDesign(){
  if (!REV.reconstruction){ toast('Build a reconstruction first (step 4).'); return; }
  if (!revInstallReconstruction()){ toast('Design state is not available in this build.'); return; }
  logEvent('GeometryUpdated', 'Reverse → Design hand-off: reconstructed feature tree installed (' + REV.reconstruction.tree.length + ' features, ' + Object.keys(REV.reconstruction.sketches).length + ' sketches) — editable in PF3DDesign');
  openApp('design');
  toast('Reconstruction is live in PF3DDesign as an editable feature tree — rollback, suppress and edit dimensions there.');
}
function revRestoreDesign(){
  if (!REV.prevDesign) return;
  var p = REV.prevDesign;
  if (typeof S !== 'undefined') S.design = p.design;
  DSN_FEATS = p.feats; DSN_SK = p.sk; DSN.rollback = p.rollback; DSN.added = p.added; DSN.xp = p.xp; DSN.suppr = p.suppr; DSN.sel = p.sel;
  REV.prevDesign = null; render();
}
/* Fitted-solid build + exact STEP through the Design kernel worker.
   The worker reply types are handled by a chained onmessage (Design's own
   handler keeps receiving everything else). The kernel must be loaded
   first — in Design, or from here via dsnKernelLoad(). */
function revKernelEnsureHandler(){
  if (!DSN_KERNEL || !DSN_KERNEL.worker || DSN_KERNEL.worker._revChained) return;
  var prev = DSN_KERNEL.worker.onmessage;
  DSN_KERNEL.worker._revChained = true;
  DSN_KERNEL.worker.onmessage = function (ev){
    var m = ev.data || {};
    if (m.type === 'build-solid-result'){
      REV.kernel = { volume: m.volume, faces: m.faces, edges: m.edges, valid: m.valid, ms: m.ms };
      DSN_KERNEL.busy = null;
      if (REV.reconstruction) REV.reconstruction.deviation = revRebuildDeviation(REV.recognition.result, REV.reconstruction, S.model ? S.model.vol : null);
      logEvent('GeometryUpdated', 'Reverse fitted solid built in the OCCT kernel — volume ' + m.volume.toLocaleString() + ' mm³, ' + m.faces + ' faces, ' + (m.valid ? 'BRepCheck valid' : 'INVALID') + ' (' + m.ms + ' ms)');
      render(); return;
    }
    if (m.type === 'build-solid-step'){
      DSN_KERNEL.busy = null;
      if (REV.kernel) REV.kernel.stepBytes = m.bytes;
      download(((S.model ? S.model.name.replace(/\.[^.]+$/, '') : 'model')) + '-fitted-solid.step', m.text, 'text/plain');
      logEvent('AssetRevisionCreated', 'Reverse fitted solid exported as exact STEP (OCCT B-rep) — ' + m.bytes.toLocaleString() + ' B');
      render(); return;
    }
    if (m.type === 'error' && m.op && m.op.indexOf('build-solid') === 0){
      DSN_KERNEL.busy = null;
      toast('Kernel build failed: ' + m.error);
      logEvent('GeometryUpdated', 'Reverse fitted-solid kernel build failed — ' + m.op + ': ' + m.error);
      render(); return;
    }
    if (prev) prev.call(DSN_KERNEL.worker, ev);
  };
}
function revKernelBuildSolid(){
  var rc = REV.reconstruction;
  if (!rc){ toast('Build a reconstruction first (step 4).'); return; }
  if (typeof DSN_KERNEL === 'undefined'){ toast('The OCCT kernel is not available in this build.'); return; }
  if (DSN_KERNEL.state === 'idle'){ dsnKernelLoad(); toast('Kernel is loading (42.7 MB, first use only) — press Build fitted solid again when it is ready.'); return; }
  if (DSN_KERNEL.state !== 'ready'){ toast('Kernel is still loading — try again when it is ready.'); return; }
  revKernelEnsureHandler();
  DSN_KERNEL.busy = 'build-solid';
  DSN_KERNEL.worker.postMessage({ type: 'build-solid', ops: rc.kernelOps });
  render();
}
function revKernelStepExport(){
  var rc = REV.reconstruction;
  if (!rc){ toast('Build a reconstruction first (step 4).'); return; }
  if (!REV.kernel || REV.kernel.volume == null){ toast('Build the fitted solid in the kernel first.'); return; }
  DSN_KERNEL.busy = 'build-solid-step';
  DSN_KERNEL.worker.postMessage({ type: 'build-solid-step' });
  render();
}

/* Rebuild-step HTML: the feature tree, its sketches, and the candidates
   that were NOT built (with their reasons). */
function revRebuildHtml(m){
  var rc = REV.reconstruction;
  var recOk = REV.recognition && REV.recognition.modelSum === m.checksum;
  if (rc && !rc.error && rc.sourceChecksum === m.checksum){
    var p = rc.params;
    var treeRows = rc.tree.map(function (f){
      return '<tr><td>' + f.id + '</td><td><b>' + esc(f.name) + '</b></td><td>' + f.type + '</td><td>' + (f.sketch || '—') + '</td><td class="small">' + (f.source ? f.source.featureId + ' · conf ' + f.source.confidence.toFixed(2) : '—') + '</td></tr>';
    }).join('');
    var skRows = Object.keys(rc.sketches).map(function (k){
      var sk = rc.sketches[k];
      return '<tr><td><b>' + k + '</b></td><td>' + esc(sk.plane) + '</td><td class="small">' + esc(sk.ents) + '</td><td>' + sk.dof + '</td><td class="small">' + (sk.solvedBy === 'shared-solver' ? 'Shared solver' : 'Dimension-evaluated' + (sk.solverPending ? ' · solver pending (gap 2)' : '')) + '</td></tr>';
    }).join('');
    var cand = rc.candidates.length ? '<h3 style="margin-top:14px">Not built — needs your decision (' + rc.candidates.length + ')</h3><table><thead><tr><th></th><th>Feature</th><th>Conf.</th><th>Why it was not built</th></tr></thead><tbody>' + rc.candidates.map(function (c){ return '<tr><td>' + c.id + '</td><td><b>' + esc(c.label) + '</b></td><td>' + c.confidence.toFixed(2) + '</td><td class="small">' + esc(c.reason) + '</td></tr>'; }).join('') + '</tbody></table><p class="small mut">Nothing here was silently guessed. Accept a candidate in step 3 (Recognition) and rebuild to include it.</p>' : '<p class="small ok" style="margin-top:10px">Every recognised feature was reconstructed — no candidates are waiting on a decision.</p>';
    var excl = rc.excluded.length ? '<p class="small mut">Excluded by you: ' + rc.excluded.map(function (e){ return e.id + ' ' + esc(e.label); }).join(', ') + '.</p>' : '';
    var kern = REV.kernel ? '<p class="small" style="margin-top:10px">Fitted solid (OCCT kernel): volume <b>' + REV.kernel.volume.toLocaleString() + ' mm³</b> · ' + REV.kernel.faces + ' faces · ' + (REV.kernel.valid ? '<span class="ok">BRepCheck valid</span>' : '<span class="bad">INVALID</span>') + ' · ' + REV.kernel.ms + ' ms' + (REV.kernel.stepBytes ? ' · exact STEP ' + REV.kernel.stepBytes.toLocaleString() + ' B exported' : '') + '.</p>' : '';
    var assume = rc.assumptions.length ? '<p class="small mut" style="margin-top:10px">Assumptions recorded: ' + rc.assumptions.map(function (a){ return esc(a); }).join(' · ') + '</p>' : '';
    return '<div class="card" style="margin-top:12px"><h3>Reconstruction — editable Design feature tree</h3>'
      + '<p class="small" style="color:var(--ink2)">Plate ' + p.w + ' × ' + p.d + ' × ' + p.t + ' mm · bore Ø' + p.boreDia + (p.cboreDia ? ' + counterbore Ø' + p.cboreDia + ' × ' + p.cboreDepth : '') + ' · boss Ø' + p.bossDia + ' × ' + p.bossH + ' · dome R' + p.domeR + ' · holes Ø' + p.holeDia + ' · volume <b>' + Math.round(rc.volume).toLocaleString() + ' mm³</b> (' + (rc.massKg * 1000).toFixed(1) + ' g at ' + rc.material + ', ' + rc.density + ' g/cm³) · scan ' + (rc.scanUnchanged ? 'unchanged' : '<b class="bad">CHANGED</b>') + '.</p>'
      + '<table><thead><tr><th></th><th>Feature</th><th>Type</th><th>Sketch</th><th>Source</th></tr></thead><tbody>' + treeRows + '</tbody></table>'
      + '<h3 style="margin-top:14px">Sketches — dimensions + constraints</h3><table><thead><tr><th></th><th>Plane</th><th>Entities</th><th>DoF</th><th>Solved by</th></tr></thead><tbody>' + skRows + '</tbody></table>'
      + cand + excl + kern + assume
      + '<div class="row" style="margin-top:12px"><button class="primary" onclick="revOpenInDesign()">Send reconstruction to PF3DDesign — editable</button><button onclick="revSendVault()">Send reconstruction to PFVault</button></div>'
      + '<div class="row" style="margin-top:6px"><button onclick="revKernelBuildSolid()">Build fitted solid (OCCT kernel)</button><button onclick="revKernelStepExport()">Exact STEP (OCCT B-rep)</button><button onclick="revRunReconstruction()">Rebuild from recognition</button></div></div>';
  }
  if (m.params){
    return '<div class="card" style="margin-top:12px"><h3>Reconstruction restored</h3><p class="small" style="color:var(--ink2)">This model carries parametric dimensions (restored from its PF3D document): plate ' + m.params.w + ' × ' + m.params.d + ' × ' + m.params.t + ' mm · bore Ø' + m.params.boreDia + ' · boss Ø' + m.params.bossDia + ' · holes Ø' + m.params.holeDia + '. The fitted solid (measured shape) and this parametric reconstruction remain two separate, linked outputs.</p><div class="row"><button class="primary" onclick="revSendToDesign()">Send reconstruction to PF3DDesign — editable</button><button onclick="revSendVault()">Send reconstruction to PFVault</button></div></div>';
  }
  return '<div class="card" style="margin-top:12px"><h3>No reconstruction exists yet</h3><p class="small" style="color:var(--ink2)">A reconstruction is produced by recognition — fitting planes, cylinders and features to the uploaded mesh — and turning those fitted features into an editable Design feature tree (sketches + dimensions + features).' + (recOk ? ' Recognition has already found ' + REV.recognition.result.features.length + ' features on this model (' + REV.recognition.result.features.filter(function (f){ return f.status === 'recognised'; }).length + ' recognised).' : ' Run recognition in step 3 first.') + ' If you import a <b>PF3D document</b> (.pf3d.json), its dimensions restore a reconstruction directly.</p><div class="row">' + (recOk ? '<button class="primary" onclick="revRunReconstruction()">Build reconstruction from recognition</button>' : '<button class="primary" disabled>Send reconstruction to PF3DDesign — editable</button>') + '<button disabled>Send reconstruction to PFVault</button></div></div>';
}
/* Deviation-step add-on: measured-vs-rebuilt for the reconstruction. */
function revRebuiltDeviationHtml(){
  var rc = REV.reconstruction;
  if (!rc || rc.error || !rc.deviation) return '';
  var d = rc.deviation, v = d.volume;
  var rows = d.rows.map(function (r){
    return '<tr><td>' + r.featureId + '</td><td><b>' + esc(r.label) + '</b></td><td class="small">' + esc(r.measured) + '</td><td>' + (r.rms == null ? '—' : fmt(r.rms, 3)) + '</td><td>' + (r.p95 == null ? '—' : fmt(r.p95, 3)) + '</td><td>' + (r.max == null ? '—' : fmt(r.max, 3)) + '</td><td>' + (r.flagged ? '<span class="bad">● worst area</span>' : '—') + '</td></tr>';
  }).join('');
  var volLine = 'Scan volume ' + (v.scan == null ? '—' : fmt(v.scan / 1000, 2) + ' cm³') + ' · rebuilt analytic ' + fmt(v.analytic / 1000, 2) + ' cm³' + (v.analyticErrPct == null ? '' : ' (' + (v.analyticErrPct >= 0 ? '+' : '') + v.analyticErrPct.toFixed(2) + '% vs scan)') + (v.kernel == null ? ' · kernel volume not built yet' : ' · kernel (OCCT) ' + fmt(v.kernel / 1000, 2) + ' cm³ (' + (v.kernelErrPct >= 0 ? '+' : '') + v.kernelErrPct.toFixed(3) + '% vs analytic)');
  var omit = d.omitted.length ? '<p class="small mut" style="margin-top:10px">Omitted from the rebuilt solid (not silently guessed): ' + d.omitted.map(function (o){ return o.id + ' ' + esc(o.label) + ' — ' + esc(o.reason); }).join(' · ') + '</p>' : '';
  return '<div class="card" style="margin-top:12px"><h3>Deviation — measured vs rebuilt</h3>'
    + '<p class="small" style="color:var(--ink2)">The rebuilt nominal for each feature IS its fitted value, so the error below is the recognition fit residual for that feature. A feature whose max error exceeds the ' + fmt(d.tol, 2) + ' mm fit tolerance is flagged as a worst area.</p>'
    + '<table><thead><tr><th></th><th>Feature</th><th>Measured (fitted)</th><th>RMS mm</th><th>p95 mm</th><th>Max mm</th><th>Worst area</th></tr></thead><tbody>' + rows + '</tbody></table>'
    + '<p class="small" style="margin-top:10px">' + volLine + '</p>'
    + '<p class="small mut">Scan volume is the signed-volume sum over the uploaded soup; overlapping meshes (a bore tube through the boss, a dome inside the plate) double-count, so a few percent here is a soup artefact — the per-feature residuals and the kernel-vs-analytic check are the precise comparisons.</p>'
    + '<p class="small mut">Worst areas: ' + (d.worst.length ? d.worst.map(function (w){ return w.id + ' ' + esc(w.label) + ' (max ' + fmt(w.max, 3) + ' mm' + (w.worstAt ? ' near (' + w.worstAt.map(function (x){ return fmt(x, 1); }).join(', ') + ')' : '') + ')'; }).join(' · ') : 'none — every rebuilt feature is within tolerance.') + '</p>'
    + omit + '</div>';
}
