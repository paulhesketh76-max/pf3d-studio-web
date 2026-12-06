/* ================= PF3DReverse ================= */
var REV = { file:null, recognised:false, accepted:{}, tol:0.10, fixture:null, feature:{}, showTests:false, recognition:null, recSoupHash:null };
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
 * split pass (fillet blended tangentially into flat walls) -> feature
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
  // flat clusters off and refit the curved core.
  var regions = [];
  merged.forEach(function (r, i) {
    if (fits1[i].kind === 'freeform' && r.faces.length >= 6) {
      var subs = revSplitRegion(ix, F, r, tol);
      if (subs) { subs.forEach(function (s) { regions.push(s); }); return; }
    }
    regions.push(r);
  });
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
  var head='<div class="note blue" style="margin-bottom:12px"><b>Pipeline:</b> upload a model → the app qualifies it (measured, read-only) → the recogniser segments it into planes / cylinders / cones / spheres / holes / fillets, each with fitted parameters, confidence and evidence → deviation reports measured-vs-recognised error. The source file is immutable and is never modified. Rebuilding the recognised features as an <b>editable parametric CAD model</b> (datum planes, sketches, features) is the follow-on slice; the fitted features and the parametric reconstruction stay separate, linked representations.</div>';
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
      +'<p class="small mut" style="margin-top:10px">Reconstruction into an editable Design feature tree (sketches + dimensions + features) is the follow-on slice — recognition stops at fitted features + deviation. '+(nCand||nUnd? 'Candidates and undecided regions need your Accept / Reject above before they count as recognised.' : '')+'</p><div class="row"><button class="primary" onclick="setStep(\'reverse\',\'deviation\')">Continue to deviation →</button><button onclick="REV.recognition=null;revRunRecognition()">Re-run recognition</button></div></div>';
      insp=inspSection('Recognition', kv([['Regions',r.nRegions],['Features',r.features.length],['Recognised',nRec],['Candidates',nCand],['Undecided',nUnd],['Coverage',Math.round(r.deviation.coverage*100)+'%'],['Overall RMS',r.deviation.overallRms===null?'—':fmt(r.deviation.overallRms,3)+' mm'],['Run time',r.ms+' ms'],['Scan unchanged',rec.soupBefore===rec.soupAfter?'Yes — hash '+rec.soupAfter:'NO']]))+inspSection('How to read confidence','<p class="small mut">0.70+ recognised · 0.40–0.70 candidate, needs your decision · below 0.40 undecided. Confidence blends fit RMS against tolerance, inlier share and triangle count; a fit worse than tolerance can never score above 0.49.</p>'); } }
  else if(step==='rebuild'){ var hasRec=!!(m && m.params);
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Rebuild — planes → sketches → features → editable CAD</h2><div class="vp" data-vp="reverse" style="height:330px"><div class="vphint">Loaded model — '+esc(m.name)+'</div></div>'
    +(hasRec? '<div class="card" style="margin-top:12px"><h3>Reconstruction restored</h3><p class="small" style="color:var(--ink2)">This model carries parametric dimensions (restored from its PF3D document): plate '+m.params.w+' × '+m.params.d+' × '+m.params.t+' mm · bore Ø'+m.params.boreDia+' · boss Ø'+m.params.bossDia+' · holes Ø'+m.params.holeDia+'. The fitted solid (measured shape) and this parametric reconstruction remain two separate, linked outputs.</p><div class="row"><button class="primary" onclick="revSendToDesign()">Send reconstruction to PF3DDesign — editable</button><button onclick="revSendVault()">Send reconstruction to PFVault</button></div></div>'
      : '<div class="card" style="margin-top:12px"><h3>No reconstruction exists yet</h3><p class="small" style="color:var(--ink2)">A reconstruction is produced by recognition — fitting planes, cylinders and features to the uploaded mesh — and turning those fitted features into an editable Design feature tree (sketches + dimensions + features) is the follow-on slice, not built yet'+((REV.recognition && REV.recognition.modelSum===m.checksum)? ', even though recognition has already found '+REV.recognition.result.features.length+' features on this model ('+REV.recognition.result.features.filter(function(f){ return f.status==='recognised'; }).length+' recognised)' : '')+'. If you import a <b>PF3D document</b> (.pf3d.json), its dimensions restore a reconstruction directly.</p><div class="row"><button class="primary" disabled>Send reconstruction to PF3DDesign — editable</button><button disabled>Send reconstruction to PFVault</button></div></div>');
    insp=inspSection('Two outputs, kept separate', kv([['Fitted solid','Measured shape — exists only once recognition fits it'],['Parametric CAD','Sketches + features + dimensions — from recognition, or restored from a PF3D document'],['Link','Shared source checksum'],['Solver','Hand-rolled in-file solver']])); }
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
      +'<p class="small mut">Scan immutability: source checksum '+(m.checksum? m.checksum.slice(0,16)+'…' : '—')+' unchanged; soup hash before '+rec2.soupBefore+' / after '+rec2.soupAfter+' — '+(rec2.soupBefore===rec2.soupAfter? 'identical.' : 'CHANGED.')+' This report measures fitted surfaces against the scan; comparing a rebuilt solid against the scan belongs to the reconstruction follow-on slice.</p>'
      +'<div class="row"><button class="primary" onclick="setStep(\'reverse\',\'export\')">Continue to export →</button><button onclick="setStep(\'reverse\',\'recognise\')">Back to recognition</button></div></div>';
      insp=inspSection('Deviation summary', kv([['Overall RMS',d.overallRms===null?'—':fmt(d.overallRms,3)+' mm'],['Coverage',Math.round(d.coverage*100)+'%'],['Recognised area',fmt(d.recogArea,0)+' mm²'],['Candidate area',fmt(d.candArea,0)+' mm²'],['Tolerance',fmt(r2.tol,2)+' mm'],['Scan unchanged',rec2.soupBefore===rec2.soupAfter?'Yes':'NO']])); } }
  else { var hasRec2=!!(m && m.params), base=m.name.replace(/\.[^.]+$/,'');
    center=head+'<h2 style="font-size:17px;margin-bottom:8px">Export &amp; CAD hand-off</h2>'
    +'<p class="small" style="color:var(--ink2);max-width:820px">The <b>parametric reconstruction</b> is the editable CAD deliverable — it exists only when the loaded model carries dimensions (a PF3D document, or a future reconstruction step built on recognition). The <b>loaded model itself</b> converts to any mesh/CAD format in PF3DConvert, with a measured round-trip report. The <b>original file</b> is never re-exported as if it were CAD — it stays preserved as the measurement reference.</p>'
    +'<div class="grid g2">'
    +'<div class="card"><h3>Parametric CAD reconstruction (editable)</h3>'+(hasRec2? '<p class="small mut">Dimensions restored from '+esc(m.name)+' — exports are generated from those live dimensions.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="revSendToDesign()">Send to PF3DDesign</button><button onclick="cadExport(\'PF3D\',cadParams(),\''+base+'-reconstruction\')">PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button onclick="cadExport(\'STEP\',cadParams(),\''+base+'-reconstruction\')">STEP AP214 (.step)</button><button onclick="cadExport(\'IGES\',cadParams(),\''+base+'-reconstruction\')">IGES (.igs)</button><button onclick="cadExport(\'DXF\',cadParams(),\''+base+'-reconstruction\')">DXF (.dxf)</button></div>'
      : '<p class="small mut">No reconstruction exists for this model yet — recognition finds the features, but turning them into an editable reconstruction is the follow-on slice, so these exports are disabled rather than filled with another part\'s dimensions.</p><div class="row" style="margin-top:8px"><button class="primary" disabled>Send to PF3DDesign</button><button disabled>PF3D document (.pf3d.json)</button></div><div class="row" style="margin-top:6px"><button disabled>STEP AP214 (.step)</button><button disabled>IGES (.igs)</button><button disabled>DXF (.dxf)</button></div>')+'</div>'
    +'<div class="card"><h3>The loaded model — convert it</h3><p class="small mut">Mesh and CAD conversions of <b>'+esc(m.name)+'</b> itself (STL, OBJ, PLY, 3MF, STEP, IGES, DXF) run in PF3DConvert, the suite\'s single conversion service, each with a measured round-trip report.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="openApp(\'convert\')">Open in PF3DConvert</button></div></div>'
    +'<div class="card"><h3>Companion report (JSON)</h3><p class="small mut">Qualification results measured from this model, its provenance and checksums — the companion document the brief requires wherever a CAD format cannot carry the full history. Recognition and deviation sections are included with their measured numbers once recognition has run on this model; until then they say so plainly.</p><button onclick="revExportJSON()">Download JSON report</button></div>'
    +'<div class="card"><h3>Round-trip verification</h3><p class="small mut">STEP round-trip verification runs in PF3DConvert on every conversion — the written file is re-parsed and its facets and bounding box measured against the source.</p><div class="row"><button onclick="openApp(\'convert\')">Verify in PF3DConvert</button><button onclick="setStep(\'reverse\',\'import\')">Re-import a file…</button></div></div>'
    +'</div>';
    insp=inspSection('Export rule','<p class="small mut">Exports record source checksum, parameters, author and timestamp. Neutral files are written by the built-in writers to the AP214 / IGES 5.3 / R12 DXF / 3MF specifications so any conforming CAD package can open them.</p>')+inspSection('The two outputs', kv([['Output A','Fitted features — measured values (recognition, step 3)'],['Output B','Parametric CAD — nominal, editable (needs a reconstruction — follow-on slice)'],['Original file','Preserved, never substituted'],['Link','Source checksum on every export']])); }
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
  download('reverse-report.json', JSON.stringify({project:proj().id, source:{name:m.name, format:m.fmt, sizeBytes:m.size, sha256:m.checksum||''}, triangles:m.nTris, boundingBox_mm:m.dims, volume_cm3:m.vol/1000, closed:m.closed, openEdges:m.openEdges, nonManifold:m.nonManifold, tolerance_mm:REV.tol, fits:(m.fits||[]), qualification:revQual().map(function(r){ return {check:r[0], result:r[1], detail:r[2]}; }), recognition: rec? {method:'region-growing segmentation + least-squares plane/cylinder/sphere/cone fits (gap 5 first slice)', regions:rec.result.nRegions, runMs:rec.result.ms, loopSource:rec.result.loopSource, soupHashBefore:rec.soupBefore, soupHashAfter:rec.soupAfter, scanUnchanged:rec.soupBefore===rec.soupAfter, features:rec.result.features.map(function(f){ return {id:f.id, type:f.type, status:f.status, userDecision:REV.accepted[f.id]||null, confidence:f.confidence, detail:f.detail, rms_mm:f.rms, mean_mm:f.mean, p95_mm:f.p95, max_mm:f.max, worstAt:f.worstAt, tris:f.nTris, area_mm2:f.area, params:f.params, evidence:f.evidence}; })} : 'not run on this model yet', deviation: rec? {overallRms_mm:rec.result.deviation.overallRms, coverage:rec.result.deviation.coverage, recognisedArea_mm2:rec.result.deviation.recogArea, candidateArea_mm2:rec.result.deviation.candArea, worstAreas:rec.result.deviation.worst} : 'not run on this model yet — needs recognition', reconstruction:'not yet built — the follow-on slice turns recognised features into an editable Design feature tree', exportedAt:new Date().toISOString()},null,2),'application/json'); logEvent('AnalysisCompleted','Reverse JSON report exported — measured qualification for '+m.name); }

