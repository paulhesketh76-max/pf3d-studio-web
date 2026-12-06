/* ================= PF3D Mesh engine — core/geometry-mesh.js =================
 * Gap 7 (sprint): dedicated topology-aware mesh engine, ported from the
 * 6 Dec 2026 spike prototype (sprint/engines/mesh/src/mesh-engine-prototype.js).
 *
 * Representation matches the app: the shared model is a Float32Array
 * triangle soup (9 floats per triangle, mm units). Indexed form is internal.
 *
 * Backends (injected, lazy — this module itself is dependency-free plain JS):
 *   - meshoptimizer 1.3.0 (MIT): QEM simplify to a target count + voxel
 *     remesh. Vendored as the SEPARATE file src/vendor/meshoptimizer.js
 *     (NOT inlined into index.html); lazy-loaded on first Mesh use.
 *   - manifold-3d 3.5.5 (Apache-2.0, already embedded in the app): weld via
 *     Mesh.merge, Booleans, simplify(tolerance), refineToLength.
 * Own code (no backend exists for these): topology analysis, non-manifold /
 * boundary detection, winding unification, hole filling, error measurement.
 *
 * HONEST NOs (spike sections 2.5/5 — do not claim these): no Laplacian
 * smoothing (measured destructive on CAD meshes; laplacianSmooth stays in
 * this file only as the recorded negative result, never wired to UI); no
 * quad output (triangles only in v1); no adaptive/curvature remesh.
 *
 * Strict validity: analyze().watertight requires boundary = 0 AND
 * non-manifold = 0 AND degenerate = 0 AND inconsistent-winding = 0.
 * S.model.closed only means "no boundary edges" — the bracket soup the app
 * calls watertight has 48 non-manifold edges and 2 degenerate triangles.
 * Print's slicing gate (gap 1) must call meshValidity(), not S.model.closed.
 *
 * Public surface: window.MESH_ENGINE (namespace at the end of this file).
 * Pure JS, no Node/THREE/DOM except the two lazy loaders at the end.
 * Single-threaded throughout — no worker, no COOP/COEP (GitHub Pages).
 * ------------------------------------------------------------------ */
'use strict';

/* ------------------------------------------------------------------ */
/* small vector helpers                                                */
/* ------------------------------------------------------------------ */
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* soup <-> indexed                                                    */
/* ------------------------------------------------------------------ */
const WELD_TOL = 0.001; // mm — same 1e-3 grid the app's geoClosed() rounds to

function soupToIndexed(tris, tol) {
  tol = tol || WELD_TOL;
  const n = tris.length / 9;
  const map = new Map();
  const positions = [];
  const indices = new Uint32Array(n * 3);
  let degenerate = 0;
  for (let t = 0; t < n; t++) {
    for (let v = 0; v < 3; v++) {
      const x = tris[t * 9 + v * 3], y = tris[t * 9 + v * 3 + 1], z = tris[t * 9 + v * 3 + 2];
      const k = Math.round(x / tol) + ',' + Math.round(y / tol) + ',' + Math.round(z / tol);
      let id = map.get(k);
      if (id === undefined) { id = positions.length / 3; map.set(k, id); positions.push(x, y, z); }
      indices[t * 3 + v] = id;
    }
    // degenerate check (same 1e-12 cross^2 threshold as app-mesh.js)
    const ax = tris[t * 9], ay = tris[t * 9 + 1], az = tris[t * 9 + 2];
    const ux = tris[t * 9 + 3] - ax, uy = tris[t * 9 + 4] - ay, uz = tris[t * 9 + 5] - az;
    const vx = tris[t * 9 + 6] - ax, vy = tris[t * 9 + 7] - ay, vz = tris[t * 9 + 8] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) degenerate++;
  }
  return {
    positions: new Float32Array(positions), indices,
    nTris: n, nVerts: positions.length / 3, degenerate,
  };
}

function indexedToSoup(positions, indices) {
  const out = new Float32Array(indices.length * 3);
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i] * 3;
    out[i * 3] = positions[v]; out[i * 3 + 1] = positions[v + 1]; out[i * 3 + 2] = positions[v + 2];
  }
  return out;
}

/* Drop degenerate triangles from an indexed mesh (in place, returns new index array).
   Also returns the dropped triples: heal() may need to put one back (see step 4c). */
function dropDegenerateIndexed(positions, indices) {
  const keep = [];
  const droppedTris = [];
  let dropped = 0;
  for (let t = 0; t < indices.length / 3; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-12) { dropped++; droppedTris.push([indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]); continue; }
    keep.push(indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]);
  }
  return { indices: new Uint32Array(keep), dropped, droppedTris };
}

/* ------------------------------------------------------------------ */
/* geometry measures (same maths as the app's geoStats)                */
/* ------------------------------------------------------------------ */
function measureSoup(tris) {
  const n = tris.length / 9;
  let vol = 0, area = 0;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
    const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
    const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const px = uy * vz - uz * vy, py = uz * vx - ux * vz, pz = ux * vy - uy * vx;
    area += 0.5 * Math.sqrt(px * px + py * py + pz * pz);
    for (let v = 0; v < 3; v++) {
      for (let c = 0; c < 3; c++) {
        const val = tris[i + v * 3 + c];
        if (val < mn[c]) mn[c] = val;
        if (val > mx[c]) mx[c] = val;
      }
    }
  }
  return { nTris: n, volSigned: vol, vol: Math.abs(vol), area, mn, mx,
    dims: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}

/* ------------------------------------------------------------------ */
/* topology analysis — the engine's core diagnostic                    */
/* ------------------------------------------------------------------ */
function analyze(tris) {
  const m = measureSoup(tris);
  const idx = soupToIndexed(tris);
  const nT = idx.indices.length / 3;
  // edge map: key -> { count, dirs: [ [tri, from, to], ... ] }
  const edges = new Map();
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) {
      const a = idx.indices[t * 3 + e], b = idx.indices[t * 3 + (e + 1) % 3];
      const k = a < b ? a + '_' + b : b + '_' + a;
      let rec = edges.get(k);
      if (!rec) { rec = { count: 0, dirs: [] }; edges.set(k, rec); }
      rec.count++;
      rec.dirs.push([t, a, b]);
    }
  }
  let boundary = 0, nonManifold = 0, inconsistent = 0;
  const boundaryEdges = []; // directed [from, to] as the owning triangle traverses them
  for (const rec of edges.values()) {
    if (rec.count === 1) { boundary++; boundaryEdges.push([rec.dirs[0][1], rec.dirs[0][2]]); }
    else if (rec.count > 2) nonManifold++;
    else if (rec.count === 2) {
      const d0 = rec.dirs[0], d1 = rec.dirs[1];
      if (d0[1] === d1[1] && d0[2] === d1[2]) inconsistent++; // same direction = winding mismatch
    }
  }
  // components via union-find over shared vertices
  const parent = new Int32Array(idx.nVerts);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < nT; t++) {
    const a = find(idx.indices[t * 3]), b = find(idx.indices[t * 3 + 1]);
    if (a !== b) parent[a] = b;
    const c = find(idx.indices[t * 3 + 2]);
    const ab = find(idx.indices[t * 3]);
    if (ab !== c) parent[ab] = c;
  }
  const comps = new Set();
  for (let i = 0; i < parent.length; i++) comps.add(find(i));
  // boundary loops: trace directed boundary edges
  const loops = traceBoundaryLoops(boundaryEdges, idx.positions);
  return {
    ...m,
    verts: idx.nVerts,
    degenerate: idx.degenerate,
    boundaryEdges: boundary,
    nonManifoldEdges: nonManifold,
    inconsistentEdges: inconsistent,
    components: comps.size,
    boundaryLoops: loops.map(l => l.length),
    watertight: boundary === 0 && nonManifold === 0 && idx.degenerate === 0 && inconsistent === 0,
    windingOutward: m.volSigned > 0,
    _loops: loops, _positions: idx.positions, _indices: idx.indices,
  };
}

function traceBoundaryLoops(boundaryEdges, positions) {
  // directed edges: map from-vertex -> list of to-vertices
  const next = new Map();
  for (const [a, b] of boundaryEdges) {
    if (!next.has(a)) next.set(a, []);
    next.get(a).push(b);
  }
  const used = new Set();
  const visitedVerts = new Set();
  const loops = [];
  for (const [a, b] of boundaryEdges) {
    const key0 = a + '>' + b;
    if (used.has(key0)) continue;
    // A pinch vertex (two boundary loops touching at one vertex) would let a
    // naive trace jump branches and return one self-intersecting "loop".
    // Prefer an outgoing edge to a vertex not already in this loop, so a
    // figure-eight boundary decomposes into its two simple loops instead.
    const loop = [a];
    visitedVerts.add(a);
    let cur = b, guard = 0;
    used.add(key0);
    loop.push(cur);
    visitedVerts.add(cur);
    while (guard++ < 100000) {
      const outs = next.get(cur) || [];
      let nxt = null;
      for (const o of outs) { if (!used.has(cur + '>' + o) && !visitedVerts.has(o)) { nxt = o; break; } }
      if (nxt === null) {
        for (const o of outs) { if (!used.has(cur + '>' + o)) { nxt = o; break; } }
      }
      if (nxt === null) break;
      used.add(cur + '>' + nxt);
      if (nxt === a) break; // closed loop
      loop.push(nxt);
      visitedVerts.add(nxt);
      cur = nxt;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/* ------------------------------------------------------------------ */
/* winding unification (flood-fill orientation over shared edges)      */
/* ------------------------------------------------------------------ */
function unifyWinding(positions, indices) {
  const nT = indices.length / 3;
  const edgeToTris = new Map();
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t * 3 + e], b = indices[t * 3 + (e + 1) % 3];
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (!edgeToTris.has(k)) edgeToTris.set(k, []);
      edgeToTris.get(k).push(t);
    }
  }
  const flipped = new Uint8Array(nT);
  const seen = new Uint8Array(nT);
  let nFlipped = 0;
  const out = new Uint32Array(indices);
  for (let seed = 0; seed < nT; seed++) {
    if (seen[seed]) continue;
    // BFS this component; orientation propagates across shared edges.
    const stack = [seed];
    seen[seed] = 1;
    while (stack.length) {
      const t = stack.pop();
      for (let e = 0; e < 3; e++) {
        const a = out[t * 3 + e], b = out[t * 3 + (e + 1) % 3];
        const k = a < b ? a + '_' + b : b + '_' + a;
        const nbrs = edgeToTris.get(k) || [];
        // Only propagate across MANIFOLD edges (exactly 2 incident
        // triangles). A non-manifold edge (3+ faces, e.g. coincident
        // contact faces in a multi-solid soup) cannot disambiguate
        // orientation — propagating across it flips whole solids the
        // wrong way (811 wrong flips on the bracket soup before this
        // guard). Each manifold region gets its own seed instead.
        if (nbrs.length !== 2) continue;
        for (const u of nbrs) {
          if (u === t || seen[u]) continue;
          // neighbour must traverse this edge in the opposite direction
          const ue = [out[u * 3], out[u * 3 + 1], out[u * 3 + 2]];
          const ei = ue.indexOf(a), ej = ue.indexOf(b);
          if (ei < 0 || ej < 0) continue;
          const traversesSame = (ej === (ei + 1) % 3); // u goes a->b, same as t — wrong, flip u
          if (traversesSame) {
            // flip u: swap vertices 1 and 2
            const tmp = out[u * 3 + 1]; out[u * 3 + 1] = out[u * 3 + 2]; out[u * 3 + 2] = tmp;
            flipped[u] = 1; nFlipped++;
          }
          seen[u] = 1;
          stack.push(u);
        }
      }
    }
  }
  return { indices: out, flipped: nFlipped };
}

/* ------------------------------------------------------------------ */
/* hole filling — ear-clipping on the loop's best-fit plane             */
/* ------------------------------------------------------------------ */
function bestFitPlane(points) {
  // Newell normal
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function earClip2D(pts) {
  // pts: [[x,y],...] simple polygon. Returns triangle index triples.
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  // signed area -> orientation
  let area2 = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area2 += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area2 > 0;
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const tris = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) => {
    const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
    const neg = (d1 < -1e-12) || (d2 < -1e-12) || (d3 < -1e-12);
    const pos = (d1 > 1e-12) || (d2 > 1e-12) || (d3 > 1e-12);
    return !(neg && pos);
  };
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      const cr = cross(a, b, c);
      if (ccw ? cr <= 1e-12 : cr >= -1e-12) continue; // not a convex ear tip
      let blocked = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        if (inTri(pts[j], a, b, c)) { blocked = true; break; }
      }
      if (blocked) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break; // cannot clip further (self-intersecting loop) — caller reports it
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

function fillBoundaryLoops(positions, indices, loops) {
  // loops: vertex-index loops traced in the direction the owning triangles
  // traverse their boundary edges. A fill triangle must traverse each loop
  // edge in the OPPOSITE direction, so the emitted fill uses reversed order.
  const newTris = [];
  let filled = 0, skipped = 0, maxDeviation = 0;
  for (const loop of loops) {
    if (loop.length < 3) { skipped++; continue; }
    const pts3 = loop.map(v => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]]);
    const normal = bestFitPlane(pts3);
    // basis: u = any vector perpendicular to normal
    const ref = Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = cross3(ref, normal);
    const ul = Math.hypot(u[0], u[1], u[2]) || 1;
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v = cross3(normal, u);
    const origin = pts3[0];
    const pts2 = pts3.map(p => {
      const d = sub3(p, origin);
      return [dot3(d, u), dot3(d, v)];
    });
    // Degenerate loop: all vertices (near-)collinear, so the hole has
    // ~zero area (e.g. the hole left by removing a degenerate spoke
    // triangle). Filling it would just emit another degenerate triangle —
    // skip it and report it as unfillable instead.
    let loopArea2 = 0;
    for (let i = 0; i < pts2.length; i++) { const a2 = pts2[i], b2 = pts2[(i + 1) % pts2.length]; loopArea2 += a2[0] * b2[1] - b2[0] * a2[1]; }
    if (Math.abs(loopArea2) < 2e-9) { skipped++; continue; }
    const tris2 = earClip2D(pts2);
    if (tris2.length !== loop.length - 2) { skipped++; continue; }
    // planarity deviation: distance of loop verts from the fit plane
    for (const p of pts3) {
      const d = Math.abs(dot3(sub3(p, origin), normal));
      if (d > maxDeviation) maxDeviation = d;
    }
    // emit reversed (opposite traversal to the loop direction)
    for (const [a, b, c] of tris2) {
      newTris.push(loop[c], loop[b], loop[a]);
    }
    filled++;
  }
  if (!newTris.length) return { indices, filled, skipped, maxDeviation };
  const out = new Uint32Array(indices.length + newTris.length);
  out.set(indices);
  out.set(newTris, indices.length);
  return { indices: out, filled, skipped, maxDeviation };
}

/* Drop exact-duplicate triangles from an indexed mesh (same 3 vertices).
   A duplicated triangle makes its 3 edges non-manifold (shared by 3 faces)
   and must be removed, not re-oriented. */
function dropDuplicateTris(indices) {
  const seen = new Set();
  const keep = [];
  let dropped = 0;
  for (let t = 0; t < indices.length / 3; t++) {
    const tri = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]].sort((a, b) => a - b);
    const k = tri[0] + ',' + tri[1] + ',' + tri[2];
    if (seen.has(k)) { dropped++; continue; }
    seen.add(k);
    keep.push(indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]);
  }
  return { indices: new Uint32Array(keep), dropped };
}

/* ------------------------------------------------------------------ */
/* heal — the full pipeline                                            */
/* ------------------------------------------------------------------ */
function heal(tris, opts) {
  opts = opts || {};
  const steps = [];
  const before = analyze(tris);
  let { positions, indices } = soupToIndexed(tris);
  // 1. degenerate removal
  const dd = dropDegenerateIndexed(positions, indices);
  indices = dd.indices;
  if (dd.dropped) steps.push('removed ' + dd.dropped + ' degenerate triangle(s)');
  // 2. weld is implicit in soupToIndexed (duplicates merged at 1e-3 mm)
  if (before.verts < tris.length / 3) {
    steps.push('welded ' + (tris.length / 3 - before.verts) + ' duplicate vertex reference(s) at 0.001 mm');
  }
  // 2b. exact-duplicate triangles (each makes 3 edges non-manifold)
  const dup = dropDuplicateTris(indices);
  indices = dup.indices;
  if (dup.dropped) steps.push('removed ' + dup.dropped + ' exact-duplicate triangle(s)');
  // 3. winding unification
  const uw = unifyWinding(positions, indices);
  indices = uw.indices;
  if (uw.flipped) steps.push('re-oriented ' + uw.flipped + ' triangle(s) by flood-fill winding unification');
  // 4. hole filling (needs a fresh boundary trace after the flips)
  const afterWeld = analyze(indexedToSoup(positions, indices));
  if (afterWeld._loops.length) {
    const fill = fillBoundaryLoops(positions, indices, afterWeld._loops);
    indices = fill.indices;
    if (fill.filled) steps.push('filled ' + fill.filled + ' boundary loop(s), ' + (fill.filled ? '' : '') + 'max loop non-planarity ' + fill.maxDeviation.toFixed(3) + ' mm');
    if (fill.skipped) steps.push('could NOT fill ' + fill.skipped + ' loop(s) (non-simple / non-triangulable) — left open, reported');
  }
  // 4b. a fill can itself emit a degenerate triangle (collinear loop
  // verts that passed the area guard); drop any that appeared, and report
  // them rather than leaving them in the healed mesh.
  const dd2 = dropDegenerateIndexed(positions, indices);
  indices = dd2.indices;
  if (dd2.dropped) steps.push('removed ' + dd2.dropped + ' degenerate triangle(s) created by hole filling');
  // 4c. A dropped degenerate can leave a zero-area slit the filler cannot
  // close (collinear loop verts — e.g. the bracket boss's degenerate spoke
  // triangles). If such a slit is still open, the mesh is worse off than
  // before: manifold-3d rejects open meshes, so the Boolean path would
  // break. Put that degenerate triangle back and report it honestly
  // instead of leaving a hole no backend can use. Only triangles whose
  // slit is still open are restored; filled ones stay removed, and a
  // collapsed [v,v,v] degenerate (self-loop edges) is never restored.
  if (dd.droppedTris && dd.droppedTris.length) {
    const postFill = analyze(indexedToSoup(positions, indices));
    if (postFill.boundaryEdges > before.boundaryEdges) {
      const bndKeys = new Set();
      for (const loop of postFill._loops) {
        for (let i = 0; i < loop.length; i++) {
          const a = loop[i], b = loop[(i + 1) % loop.length];
          bndKeys.add(a < b ? a + '_' + b : b + '_' + a);
        }
      }
      const restore = [];
      for (const tri of dd.droppedTris) {
        const ekeys = [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]].map(([x, y]) => x < y ? x + '_' + y : y + '_' + x);
        if (ekeys.every(k => bndKeys.has(k))) restore.push(tri);
      }
      if (restore.length) {
        const out = new Uint32Array(indices.length + restore.length * 3);
        out.set(indices);
        restore.forEach((tri, i) => out.set(tri, indices.length + i * 3));
        indices = out;
        steps.push('restored ' + restore.length + ' degenerate triangle(s): removing them opened zero-area slits the filler could not close — the mesh stays closed for Booleans, degenerates remain flagged');
      }
    }
  }
  // 5. global orientation: signed volume must be positive (outward)
  let soup = indexedToSoup(positions, indices);
  const m = measureSoup(soup);
  if (m.volSigned < 0) {
    const flipped = new Float32Array(soup);
    for (let i = 0; i < flipped.length; i += 9) {
      for (let c = 0; c < 3; c++) {
        const t = flipped[i + 3 + c]; flipped[i + 3 + c] = flipped[i + 6 + c]; flipped[i + 6 + c] = t;
      }
    }
    soup = flipped;
    steps.push('flipped whole mesh: signed volume was negative (inward winding)');
  }
  const after = analyze(soup);
  return { tris: soup, steps, before, after };
}

/* ------------------------------------------------------------------ */
/* QEM simplify + voxel remesh (meshoptimizer backend)                 */
/* ------------------------------------------------------------------ */
function qemSimplify(tris, targetTris, meshopt, opts) {
  opts = opts || {};
  const idx = soupToIndexed(tris);
  const targetIndexCount = Math.max(3, targetTris * 3);
  const flags = opts.lockBorder === false ? [] : ['LockBorder'];
  const [outIndices, error] = meshopt.simplify(
    idx.indices, idx.positions, 3, targetIndexCount,
    opts.targetError != null ? opts.targetError : 0.01, flags);
  // meshopt returns indices into the ORIGINAL vertex array; compact them.
  const used = new Set(outIndices);
  const remap = new Map();
  const positions = [];
  for (const v of used) { remap.set(v, positions.length / 3); positions.push(idx.positions[v * 3], idx.positions[v * 3 + 1], idx.positions[v * 3 + 2]); }
  const indices = new Uint32Array(outIndices.length);
  for (let i = 0; i < outIndices.length; i++) indices[i] = remap.get(outIndices[i]);
  return { tris: indexedToSoup(new Float32Array(positions), indices), error, requestedTris: targetTris };
}

function voxelRemesh(tris, resolution, meshopt, flags) {
  const idx = soupToIndexed(tris);
  const out = meshopt.remesh(idx.indices, idx.positions, 3, resolution, flags || []);
  return { tris: new Float32Array(out), resolution };
}

/* ------------------------------------------------------------------ */
/* manifold-3d backend: weld, booleans, simplify, refine               */
/* ------------------------------------------------------------------ */
function seqTris(n) {
  const t = new Uint32Array(n * 3);
  for (let i = 0; i < n * 3; i++) t[i] = i;
  return t;
}

function soupToManifold(mod, tris, tolerance) {
  const M = mod.Manifold, Mesh = mod.Mesh;
  try {
    const mesh = new Mesh({ numProp: 3, vertProperties: tris, triVerts: seqTris(tris.length / 9), tolerance: tolerance || 0.05 });
    mesh.merge();
    const m = M.ofMesh(mesh);
    return { manifold: m, status: m.status() };
  } catch (e) {
    // ofMesh THROWS ManifoldError('Not manifold') on open meshes (boundary
    // edges) instead of returning a status — report it as a status so
    // callers get a clean { error } instead of an uncaught exception.
    return { manifold: null, status: 'Error: ' + ((e && e.message) || e) };
  }
}

function manifoldToSoup(mod, manifold) {
  const out = manifold.getMesh();
  const stride = out.numProp || 3;
  const nT = out.triVerts.length / 3;
  const fl = new Float32Array(nT * 9);
  for (let t = 0; t < nT; t++) for (let v = 0; v < 3; v++) {
    const vi = out.triVerts[t * 3 + v] * stride;
    fl[t * 9 + v * 3] = out.vertProperties[vi];
    fl[t * 9 + v * 3 + 1] = out.vertProperties[vi + 1];
    fl[t * 9 + v * 3 + 2] = out.vertProperties[vi + 2];
  }
  return fl;
}

function manifoldBoolean(mod, op, aSoup, bSoup) {
  const a = soupToManifold(mod, aSoup);
  if (a.status !== 'NoError') return { error: 'input A: manifold status ' + a.status };
  const b = soupToManifold(mod, bSoup);
  if (b.status !== 'NoError') return { error: 'input B: manifold status ' + b.status };
  let res;
  if (op === 'union') res = a.manifold.add(b.manifold);
  else if (op === 'subtract') res = a.manifold.subtract(b.manifold);
  else if (op === 'intersect') res = a.manifold.intersect(b.manifold);
  else return { error: 'unknown op ' + op };
  if (res.status() !== 'NoError') return { error: 'boolean: manifold status ' + res.status() };
  return { tris: manifoldToSoup(mod, res), volume: res.volume(), area: res.surfaceArea(), nTris: res.numTri() };
}

/* ------------------------------------------------------------------ */
/* Laplacian smoothing (own code; boundary verts pinned)               */
/* ------------------------------------------------------------------ */
function laplacianSmooth(tris, lambda, iters) {
  lambda = lambda == null ? 0.5 : lambda;
  iters = iters == null ? 1 : iters;
  const idx = soupToIndexed(tris);
  const pos = new Float32Array(idx.positions);
  const nV = idx.nVerts;
  const nbrs = Array.from({ length: nV }, () => new Set());
  const boundaryVerts = new Set();
  const edgeCount = new Map();
  for (let t = 0; t < idx.indices.length / 3; t++) {
    for (let e = 0; e < 3; e++) {
      const a = idx.indices[t * 3 + e], b = idx.indices[t * 3 + (e + 1) % 3];
      nbrs[a].add(b); nbrs[b].add(a);
      const k = a < b ? a + '_' + b : b + '_' + a;
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
    }
  }
  for (const [k, c] of edgeCount) {
    if (c === 1) { const [a, b] = k.split('_').map(Number); boundaryVerts.add(a); boundaryVerts.add(b); }
  }
  let maxDisp = 0;
  for (let it = 0; it < iters; it++) {
    const next = new Float32Array(pos);
    for (let v = 0; v < nV; v++) {
      if (boundaryVerts.has(v) || !nbrs[v].size) continue;
      let cx = 0, cy = 0, cz = 0;
      for (const u of nbrs[v]) { cx += pos[u * 3]; cy += pos[u * 3 + 1]; cz += pos[u * 3 + 2]; }
      const n = nbrs[v].size;
      next[v * 3] = pos[v * 3] + lambda * (cx / n - pos[v * 3]);
      next[v * 3 + 1] = pos[v * 3 + 1] + lambda * (cy / n - pos[v * 3 + 1]);
      next[v * 3 + 2] = pos[v * 3 + 2] + lambda * (cz / n - pos[v * 3 + 2]);
    }
    for (let v = 0; v < nV; v++) {
      const d = Math.hypot(next[v * 3] - pos[v * 3], next[v * 3 + 1] - pos[v * 3 + 1], next[v * 3 + 2] - pos[v * 3 + 2]);
      if (d > maxDisp) maxDisp = d;
    }
    pos.set(next);
  }
  return { tris: indexedToSoup(pos, idx.indices), maxDisplacement: maxDisp };
}

/* ------------------------------------------------------------------ */
/* error measurement: sampled symmetric Hausdorff approximation        */
/* ------------------------------------------------------------------ */
function pointTriangleDistSq(p, a, b, c) {
  // Ericson, Real-Time Collision Detection §5.1.5 (closest point on triangle)
  const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(p, a);
  const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
  if (d1 <= 0 && d2 <= 0) return dot3(ap, ap);
  const bp = sub3(p, b);
  const d3 = dot3(ab, bp), d4 = dot3(ac, bp);
  if (d3 >= 0 && d4 <= d3) return dot3(bp, bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const q = [a[0] + v * ab[0] - p[0], a[1] + v * ab[1] - p[1], a[2] + v * ab[2] - p[2]];
    return dot3(q, q);
  }
  const cp = sub3(p, c);
  const d5 = dot3(ab, cp), d6 = dot3(ac, cp);
  if (d6 >= 0 && d5 <= d6) return dot3(cp, cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const q = [a[0] + w * ac[0] - p[0], a[1] + w * ac[1] - p[1], a[2] + w * ac[2] - p[2]];
    return dot3(q, q);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const bc = sub3(c, b);
    const q = [b[0] + w * bc[0] - p[0], b[1] + w * bc[1] - p[1], b[2] + w * bc[2] - p[2]];
    return dot3(q, q);
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  const q = [a[0] + ab[0] * v + ac[0] * w - p[0], a[1] + ab[1] * v + ac[1] * w - p[1], a[2] + ab[2] * v + ac[2] * w - p[2]];
  return dot3(q, q);
}

function sampleSurface(tris, n, seed) {
  const rnd = mulberry32(seed || 1234);
  const nT = tris.length / 9;
  const areas = new Float64Array(nT);
  let total = 0;
  for (let t = 0; t < nT; t++) {
    const ax = tris[t * 9], ay = tris[t * 9 + 1], az = tris[t * 9 + 2];
    const ux = tris[t * 9 + 3] - ax, uy = tris[t * 9 + 4] - ay, uz = tris[t * 9 + 5] - az;
    const vx = tris[t * 9 + 6] - ax, vy = tris[t * 9 + 7] - ay, vz = tris[t * 9 + 8] - az;
    const px = uy * vz - uz * vy, py = uz * vx - ux * vz, pz = ux * vy - uy * vx;
    areas[t] = 0.5 * Math.sqrt(px * px + py * py + pz * pz);
    total += areas[t];
  }
  const pts = [];
  for (let i = 0; i < n; i++) {
    let r = rnd() * total, t = 0;
    while (r > areas[t]) { r -= areas[t]; t++; }
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    pts.push([
      u * tris[t * 9] + v * tris[t * 9 + 3] + w * tris[t * 9 + 6],
      u * tris[t * 9 + 1] + v * tris[t * 9 + 4] + w * tris[t * 9 + 7],
      u * tris[t * 9 + 2] + v * tris[t * 9 + 5] + w * tris[t * 9 + 8],
    ]);
  }
  return pts;
}

function hausdorffApprox(trisA, trisB, nSamples) {
  nSamples = nSamples || 600;
  // triangle bboxes for B (cheap reject)
  const nB = trisB.length / 9;
  const bb = new Float32Array(nB * 6);
  for (let t = 0; t < nB; t++) {
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
    for (let v = 0; v < 3; v++) {
      const x = trisB[t * 9 + v * 3], y = trisB[t * 9 + v * 3 + 1], z = trisB[t * 9 + v * 3 + 2];
      if (x < mnx) mnx = x; if (x > mxx) mxx = x;
      if (y < mny) mny = y; if (y > mxy) mxy = y;
      if (z < mnz) mnz = z; if (z > mxz) mxz = z;
    }
    bb.set([mnx, mny, mnz, mxx, mxy, mxz], t * 6);
  }
  function distToMesh(p) {
    let best = Infinity;
    for (let t = 0; t < nB; t++) {
      // bbox reject: lower bound distance to the triangle's bbox
      let dx = 0, dy = 0, dz = 0;
      if (p[0] < bb[t * 6]) dx = bb[t * 6] - p[0]; else if (p[0] > bb[t * 6 + 3]) dx = p[0] - bb[t * 6 + 3];
      if (p[1] < bb[t * 6 + 1]) dy = bb[t * 6 + 1] - p[1]; else if (p[1] > bb[t * 6 + 4]) dy = p[1] - bb[t * 6 + 4];
      if (p[2] < bb[t * 6 + 2]) dz = bb[t * 6 + 2] - p[2]; else if (p[2] > bb[t * 6 + 5]) dz = p[2] - bb[t * 6 + 5];
      if (dx * dx + dy * dy + dz * dz >= best) continue;
      const d = pointTriangleDistSq(p,
        [trisB[t * 9], trisB[t * 9 + 1], trisB[t * 9 + 2]],
        [trisB[t * 9 + 3], trisB[t * 9 + 4], trisB[t * 9 + 5]],
        [trisB[t * 9 + 6], trisB[t * 9 + 7], trisB[t * 9 + 8]]);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  function oneWay(from, to) {
    const pts = sampleSurface(from, nSamples, 1234);
    const ds = pts.map(distToMesh).sort((x, y) => x - y);
    const mean = ds.reduce((a, b) => a + b, 0) / ds.length;
    return { mean, p95: ds[Math.floor(ds.length * 0.95)], max: ds[ds.length - 1] };
  }
  const ab = oneWay(trisA, trisB);
  const ba = oneWay(trisB, trisA);
  return {
    mean: Math.max(ab.mean, ba.mean),
    p95: Math.max(ab.p95, ba.p95),
    max: Math.max(ab.max, ba.max),
    forward: ab, reverse: ba, samples: nSamples,
  };
}

/* ------------------------------------------------------------------ */
/* build additions: validity verdict, remesh pipeline, lazy loaders,   */
/* indexed form + normals for Texture (gap 11)                         */
/* ------------------------------------------------------------------ */

/* Strict validity verdict for the Print slicing gate (gap 1) and the Mesh
   validity line. STRICTER than S.model.closed, which only means "no
   boundary edges": the bracket soup the app calls watertight actually has
   48 non-manifold edges and 2 degenerate triangles. */
function meshValidity(tris) {
  if (!tris || !tris.length) return { valid: false, reason: 'no model loaded', engine: true };
  var a;
  try { a = analyze(tris); } catch (e) { return { valid: false, reason: 'engine error: ' + ((e && e.message) || e), engine: false }; }
  var reasons = [];
  if (a.boundaryEdges) reasons.push(a.boundaryEdges.toLocaleString() + ' boundary edge(s)');
  if (a.nonManifoldEdges) reasons.push(a.nonManifoldEdges.toLocaleString() + ' non-manifold edge(s)');
  if (a.inconsistentEdges) reasons.push(a.inconsistentEdges.toLocaleString() + ' inconsistent-winding edge(s)');
  if (a.degenerate) reasons.push(a.degenerate + ' degenerate triangle(s)');
  if (!a.windingOutward) reasons.push('signed volume is negative (inward winding)');
  return {
    valid: a.watertight && a.windingOutward,
    watertight: a.watertight, windingOutward: a.windingOutward,
    tris: a.nTris, verts: a.verts, vol: a.vol, area: a.area,
    boundaryEdges: a.boundaryEdges, nonManifoldEdges: a.nonManifoldEdges,
    inconsistentEdges: a.inconsistentEdges, degenerate: a.degenerate,
    components: a.components, boundaryLoops: a.boundaryLoops, engine: true,
    reasons: reasons,
  };
}

/* Uniform remesh pipeline (spike 2.3): voxel remesh at the resolution the
   smallest feature needs, then QEM simplify to the target count — neither
   library gives uniform topology AT a target count alone. */
function meshRemeshPipeline(tris, resolution, targetTris, meshopt) {
  var vox = voxelRemesh(tris, resolution, meshopt);
  var q = qemSimplify(vox.tris, targetTris, meshopt, { targetError: 0.01 });
  return { tris: q.tris, voxelTris: vox.tris.length / 9, voxelResolution: resolution, targetTris: targetTris, qemError: q.error };
}

/* Lazy-load meshoptimizer 1.3.0 (MIT) from the vendored separate file
   src/vendor/meshoptimizer.js — NOT inlined into index.html. Same lazy
   pattern as Split's splManifoldInit: first Mesh use loads it, later
   calls reuse the cached promise. */
var MESH_MESHOPT = null, MESH_MESHOPT_PROMISE = null, MESH_MESHOPT_ERROR = null;
function meshMeshoptInit() {
  if (typeof window === 'undefined') return Promise.reject(new Error('meshoptimizer needs a browser window'));
  if (window.MeshoptSimplifier) { MESH_MESHOPT = window.MeshoptSimplifier; return MESH_MESHOPT.ready.then(function () { return MESH_MESHOPT; }); }
  if (MESH_MESHOPT_PROMISE) return MESH_MESHOPT_PROMISE;
  MESH_MESHOPT_PROMISE = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = 'src/vendor/meshoptimizer.js';
    s.onload = function () {
      if (!window.MeshoptSimplifier) { MESH_MESHOPT_ERROR = 'meshoptimizer.js loaded but window.MeshoptSimplifier is missing'; MESH_MESHOPT_PROMISE = null; reject(new Error(MESH_MESHOPT_ERROR)); return; }
      window.MeshoptSimplifier.ready.then(function () { MESH_MESHOPT = window.MeshoptSimplifier; resolve(MESH_MESHOPT); }).catch(function (e) { MESH_MESHOPT_ERROR = String((e && e.message) || e); MESH_MESHOPT_PROMISE = null; reject(e); });
    };
    s.onerror = function () { MESH_MESHOPT_ERROR = 'could not load src/vendor/meshoptimizer.js'; MESH_MESHOPT_PROMISE = null; reject(new Error(MESH_MESHOPT_ERROR)); };
    document.head.appendChild(s);
  });
  return MESH_MESHOPT_PROMISE;
}

/* manifold-3d 3.5.5 (Apache-2.0) — already embedded in the app. Reuse
   Split's proven loader when it exists; otherwise initialise the embedded
   factory directly with the same wasmBinary pattern. */
var MESH_MANIFOLD = null;
function meshManifoldInit() {
  if (typeof splManifoldInit === 'function') return splManifoldInit();
  if (typeof SPL_MANIFOLD !== 'undefined' && SPL_MANIFOLD) return Promise.resolve(SPL_MANIFOLD);
  if (typeof window === 'undefined' || typeof window.__ManifoldFactory !== 'function' || !window.__MANIFOLD_WASM_B64) return Promise.resolve(null);
  try {
    var bin = atob(window.__MANIFOLD_WASM_B64);
    var bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return window.__ManifoldFactory({ wasmBinary: bytes, locateFile: function () { return 'manifold.wasm'; } }).then(function (mod) { mod.setup(); MESH_MANIFOLD = mod; return mod; });
  } catch (e) { return Promise.resolve(null); }
}

/* Indexed form + area-weighted per-vertex normals (gap 11 Texture:
   curvature/AO baking needs adjacency + normals from the engine, not
   ad-hoc in Texture). */
function meshIndexed(tris) { return soupToIndexed(tris); }
function computeVertexNormals(positions, indices) {
  var nV = positions.length / 3, nT = indices.length / 3;
  var n = new Float32Array(nV * 3);
  for (var t = 0; t < nT; t++) {
    var a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    var ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    var vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
    n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
    n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
  }
  for (var v = 0; v < nV; v++) {
    var l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) || 1;
    n[v * 3] /= l; n[v * 3 + 1] /= l; n[v * 3 + 2] /= l;
  }
  return n;
}

/* Public surface for the waiting gaps (spike section 6): Texture reads
   the indexed form + normals (and simplifyWithAttributes once UVs exist);
   Inspect reads analyze + hausdorffApprox read-only (never heal a
   measured scan — healing would falsify the measurement); Split reads
   manifoldBoolean + analyze + traceBoundaryLoops. */
var MESH_ENGINE = {
  version: '1.0-mesh-engine',
  analyze: analyze, heal: heal, meshValidity: meshValidity,
  qemSimplify: qemSimplify, voxelRemesh: voxelRemesh, meshRemeshPipeline: meshRemeshPipeline,
  soupToIndexed: soupToIndexed, indexedToSoup: indexedToSoup, meshIndexed: meshIndexed,
  computeVertexNormals: computeVertexNormals,
  soupToManifold: soupToManifold, manifoldToSoup: manifoldToSoup, manifoldBoolean: manifoldBoolean,
  traceBoundaryLoops: traceBoundaryLoops, unifyWinding: unifyWinding, fillBoundaryLoops: fillBoundaryLoops,
  measureSoup: measureSoup, hausdorffApprox: hausdorffApprox, sampleSurface: sampleSurface,
  /* laplacianSmooth: NEGATIVE RESULT — destructive on CAD meshes (spike
     2.5). Kept for the record only; never wire it to UI. */
  laplacianSmooth: laplacianSmooth,
  meshMeshoptInit: meshMeshoptInit, meshManifoldInit: meshManifoldInit,
};
