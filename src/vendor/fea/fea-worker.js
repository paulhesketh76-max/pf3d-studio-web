/* ================= PF3D FEA worker — CalculiX 2.22 + Gmsh =================
 * Classic Web Worker (no modules). Loads the solver engines lazily on first
 * use from this same directory (src/vendor/fea/):
 *   ccx.js / ccx.wasm  — CalculiX 2.22, rebuilt from source for wasm32 by the
 *                        FEA spike (md5 c329880bc09dca53fbf781b66ebbff7c),
 *                        single-threaded, serial SPOOLES. GPL-2.0-or-later.
 *   gmsh.js / gmsh.wasm — PF3D-specific Gmsh build (single-threaded, no OCCT;
 *                        built by the gap-4 integration, see gmsh-build/).
 *                        Absent until that build lands: the worker runs fine
 *                        without it (structured-hex beam path only).
 * Engines ship as separate .wasm modules, fetched on first use, never linked
 * into the app — the GPL licence boundary (see README.md in this directory).
 * Paul's legal decision on GPL engines in the product is still pending.
 *
 * Protocol (main thread <-> worker), all messages are plain objects:
 *   -> {type:'init'}                       load engines (ccx required, gmsh optional)
 *   <- {type:'ready', ccx:{bytes}, gmsh:{available, bytes, version}|null}
 *   -> {type:'solve-beam', id, params}     structured C3D8 cantilever deck, solve it
 *   -> {type:'solve-part', id, job}        Gmsh-mesh the STL, convert, solve it
 *   <- {type:'progress', id, stage}
 *   <- {type:'result', id, result}         see solveDeck() for the result shape
 *   <- {type:'error', id, error}
 *   -> {type:'cancel'}                     (main thread terminates the worker)
 *
 * Solver contract (gap 9 / Optimise SIMP interface): every solve returns
 *   {displacements, elementStresses, elementEnergies, compliance}
 * elementEnergies is per-element {el, density, volume, energy} — strain-energy
 * density from the solver's own stress+strain output (0.5*sigma:epsilon,
 * averaged over the element's integration points), NOT re-derived in JS from
 * displacements. compliance = 2 * sum(element energies) = f.u.
 *
 * Honest limits, enforced here, not in the UI:
 * - C3D8 (hex) + C3D10 (tet) ONLY. C3D20/C3D20R is broken in this CalculiX
 *   build (valid 20-node decks die silently with exit 201 — reproduced in
 *   the spike, incl. CalculiX's own official C3D20.inp). Never offered.
 * - ccx is one-shot: a FRESH module instance is created per solve (global
 *   state is not resettable). Module load ~0.4 s per solve.
 * - .inp data lines wrap at <=16 entries (the 132-char line limit silently
 *   truncates longer lines and produces exit 201).
 * - Raw max stress at the clamped face is NOT a theory-comparable metric
 *   (it grows +30% with refinement — a genuine 3D constraint effect, not a
 *   solver error). The legitimate beam-theory comparison is the mid-span
 *   extrapolated surface stress; that is what solve-beam reports.
 */
'use strict';

/* ---------- engine loading ---------- */
var CCX = null;      // CcxModule factory (global from ccx.js)
var GMSH = null;     // GmshModule factory (global from gmsh.js), if present
var GMSH_MOD = null; // cached Gmsh instance (gmsh::initialize/finalize runs
                     // per call inside the C entry, so one instance is reusable)
var CCX_BYTES = 0, GMSH_BYTES = 0, GMSH_VERSION = null;

// The .wasm files sit next to this worker. In a browser worker, resolve them
// against the worker's own URL (explicit, not relying on fetch base URLs).
// In Node (harness), self.location is undefined and the bare name is used,
// so the harness runs with cwd = this directory.
var WORKER_DIR = '';
try { if (self.location && self.location.href) WORKER_DIR = self.location.href.slice(0, self.location.href.lastIndexOf('/') + 1); } catch (e) {}
function locateEngine(p) { return WORKER_DIR + p; }

function loadEngines() {
  if (!CCX) {
    importScripts('ccx.js');
    CCX = self.CcxModule;
    if (!CCX) throw new Error('ccx.js loaded but CcxModule is missing');
  }
  if (!GMSH) {
    try {
      importScripts('gmsh.js');
      GMSH = self.GmshModule || null;
    } catch (e) { GMSH = null; /* Gmsh optional: beam path still works */ }
  }
}

/* ---------- .dat parsing ---------- */
// .dat sections: "displacements (vx,vy,vz) for set X and time ...",
// "stresses (elem, integ.pnt.,sxx,syy,szz,sxy,sxz,syz) for set X ...",
// "strains (elem, integ.pnt.,exx,eyy,ezz,exy,exz,eyz) for set X ...".
// Returns {disp: Map(node->{ux,uy,uz}), stress: [{el,ipt,sxx,syy,szz,sxy,sxz,syz}],
//          strain: [{el,ipt,exx,eyy,ezz,exy,exz,eyz}]}
function parseDat(dat) {
  var out = { disp: new Map(), stress: [], strain: [] };
  if (!dat) return out;
  var mode = null;
  var lines = dat.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (/displacements/i.test(line)) { mode = 'U'; continue; }
    if (/stresses/i.test(line)) { mode = 'S'; continue; }
    if (/strains/i.test(line)) { mode = 'E'; continue; }
    if (/step|increment/i.test(line)) { mode = null; continue; }
    if (!mode) continue;
    var nums = line.split(/\s+/).map(Number);
    if (nums.some(function (v) { return Number.isNaN(v); })) continue;
    if (mode === 'U' && nums.length >= 4) out.disp.set(nums[0], { ux: nums[1], uy: nums[2], uz: nums[3] });
    else if (mode === 'S' && nums.length >= 8) out.stress.push({ el: nums[0], ipt: nums[1], sxx: nums[2], syy: nums[3], szz: nums[4], sxy: nums[5], sxz: nums[6], syz: nums[7] });
    else if (mode === 'E' && nums.length >= 8) out.strain.push({ el: nums[0], ipt: nums[1], exx: nums[2], eyy: nums[3], ezz: nums[4], exy: nums[5], exz: nums[6], eyz: nums[7] });
  }
  return out;
}

function vonMises(s) {
  return Math.sqrt(0.5 * ((s.sxx - s.syy) * (s.sxx - s.syy) + (s.syy - s.szz) * (s.syy - s.szz) + (s.szz - s.sxx) * (s.szz - s.sxx)) + 3 * (s.sxy * s.sxy + s.sxz * s.sxz + s.syz * s.syz));
}

// Element volume from corner-node coordinates.
// C3D8: 6-tet split around body diagonal 1-7 (CalculiX order: 1-4 bottom, 5-8 top).
// C3D10 / C3D4: tetrahedron from corner nodes 1-4.
function tetVol(a, b, c, d) {
  var abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  var acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  var adx = d[0] - a[0], ady = d[1] - a[1], adz = d[2] - a[2];
  var cx = aby * adz - abz * ady, cy = abz * adx - abx * adz, cz = abx * ady - aby * adx;
  return Math.abs(acx * cx + acy * cy + acz * cz) / 6;
}
function elementVolume(type, nodeIds, coords) {
  var p = nodeIds.map(function (id) { return coords.get(id); });
  if (!p.every(Boolean)) return 0;
  if (type === 'C3D8') {
    return tetVol(p[0], p[1], p[2], p[6]) + tetVol(p[0], p[2], p[3], p[6]) +
      tetVol(p[0], p[3], p[7], p[6]) + tetVol(p[0], p[7], p[4], p[6]) +
      tetVol(p[0], p[4], p[5], p[6]) + tetVol(p[0], p[5], p[1], p[6]);
  }
  return tetVol(p[0], p[1], p[2], p[3]); // C3D10 / C3D4
}

/* ---------- deck builders ---------- */
// Units everywhere: mm, N, MPa (E in MPa, stress in MPa, deflection in mm).
function nodeId(ix, iy, iz, ny, nz) { return 1 + ix * (ny + 1) * (nz + 1) + iy * (nz + 1) + iz; }

// Structured C3D8 cantilever beam — the same deck the FEA spike benchmarked
// (harness/gen-beam.js), plus *EL PRINT E for the strain-energy densities.
// Fixed at x=0 (all DOFs); tip load P shared over the tip-face nodes.
function genBeamDeck(o) {
  var L = o.L, b = o.b, h = o.h, E = o.E, nu = o.nu, P = o.P;
  var nx = o.nx, ny = o.ny, nz = o.nz, dir = o.dir || -1;
  var lines = [];
  lines.push('*HEADING');
  lines.push('Cantilever beam C3D8 ' + nx + 'x' + ny + 'x' + nz + ' L=' + L + ' b=' + b + ' h=' + h + ' E=' + E + ' P=' + P);
  lines.push('*NODE');
  var coords = new Map();
  for (var ix = 0; ix <= nx; ix++)
    for (var iy = 0; iy <= ny; iy++)
      for (var iz = 0; iz <= nz; iz++) {
        var id = nodeId(ix, iy, iz, ny, nz);
        coords.set(id, [ix * L / nx, iy * b / ny, iz * h / nz]);
        lines.push(id + ', ' + (ix * L / nx).toFixed(6) + ', ' + (iy * b / ny).toFixed(6) + ', ' + (iz * h / nz).toFixed(6));
      }
  var fixed = [], tip = [];
  for (var iy2 = 0; iy2 <= ny; iy2++)
    for (var iz2 = 0; iz2 <= nz; iz2++) {
      fixed.push(nodeId(0, iy2, iz2, ny, nz));
      tip.push(nodeId(nx, iy2, iz2, ny, nz));
    }
  var all = [];
  for (var n = 1; n <= (nx + 1) * (ny + 1) * (nz + 1); n++) all.push(n);
  lines.push('*NSET, NSET=FIXED');
  for (var i = 0; i < fixed.length; i += 8) lines.push(fixed.slice(i, i + 8).join(', '));
  lines.push('*NSET, NSET=TIP');
  for (var j = 0; j < tip.length; j += 8) lines.push(tip.slice(j, j + 8).join(', '));
  lines.push('*NSET, NSET=NALL');
  for (var k = 0; k < all.length; k += 8) lines.push(all.slice(k, k + 8).join(', '));
  lines.push('*ELEMENT, TYPE=C3D8, ELSET=BEAM');
  var elements = new Map(); // el -> node ids (for volumes)
  var el = 0;
  var nn = function (a, c, d) { return nodeId(a, c, d, ny, nz); };
  for (var ex = 0; ex < nx; ex++)
    for (var ey = 0; ey < ny; ey++)
      for (var ez = 0; ez < nz; ez++) {
        el++;
        var ns = [nn(ex, ey, ez), nn(ex + 1, ey, ez), nn(ex + 1, ey + 1, ez), nn(ex, ey + 1, ez),
                  nn(ex, ey, ez + 1), nn(ex + 1, ey, ez + 1), nn(ex + 1, ey + 1, ez + 1), nn(ex, ey + 1, ez + 1)];
        elements.set(el, ns);
        lines.push(el + ', ' + ns.join(', '));
      }
  lines.push('*MATERIAL, NAME=' + (o.matName || 'MAT'));
  lines.push('*ELASTIC');
  lines.push(E + ', ' + nu);
  lines.push('*SOLID SECTION, ELSET=BEAM, MATERIAL=' + (o.matName || 'MAT'));
  lines.push('*BOUNDARY');
  lines.push('FIXED, 1, 3');
  lines.push('*STEP');
  lines.push('*STATIC');
  lines.push('*CLOAD');
  var share = (P / tip.length).toFixed(6);
  for (var t = 0; t < tip.length; t++) lines.push(tip[t] + ', 3, ' + (dir < 0 ? '-' : '') + share);
  lines.push('*NODE PRINT, NSET=NALL');
  lines.push('U');
  lines.push('*EL PRINT, ELSET=BEAM');
  lines.push('S, E');
  lines.push('*END STEP');
  return { inp: lines.join('\n') + '\n', tipNodes: tip, fixedNodes: fixed, elements: elements, coords: coords, count: el };
}

// Mid-span extrapolated surface stress vs Euler-Bernoulli (spike §2c).
// Outer-layer elements with centroid x in [0.15L, 0.85L]: extrapolate the two
// Gauss-plane SXX averages linearly to the free surface (planes at 0.2113t
// and 0.7887t from the surface) and compare with beam theory at that x.
// Returns the worst-|error| element, or null.
function midSpanSurfaceStress(parsed, o) {
  var nx = o.nx, ny = o.ny, nz = o.nz, L = o.L, b = o.b, h = o.h, P = o.P;
  var I = (b * Math.pow(h, 3)) / 12;
  var t = h / nz, dx = L / nx;
  var byEl = new Map();
  for (var i = 0; i < parsed.stress.length; i++) {
    var s = parsed.stress[i];
    if (!byEl.has(s.el)) byEl.set(s.el, []);
    byEl.get(s.el).push(s);
  }
  var worst = null;
  byEl.forEach(function (rows, el) {
    var idx = el - 1;
    var ix = Math.floor(idx / (ny * nz));
    var rem = idx % (ny * nz);
    var iz = rem % nz;
    if (iz !== 0 && iz !== nz - 1) return;
    var xc = (ix + 0.5) * dx;
    if (xc < 0.15 * L || xc > 0.85 * L) return;
    var a = 0, bn = 0, na = 0, nb = 0;
    for (var r = 0; r < rows.length; r++) {
      if (rows[r].ipt <= 4) { a += rows[r].sxx; na++; } else { bn += rows[r].sxx; nb++; }
    }
    if (!na || !nb) return;
    var planeA = a / na, planeB = bn / nb;
    var outer = Math.abs(planeA) >= Math.abs(planeB) ? planeA : planeB;
    var inner = Math.abs(planeA) >= Math.abs(planeB) ? planeB : planeA;
    var surf = outer + (outer - inner) * (0.2113 / (0.7887 - 0.2113));
    var theory = (P * (L - xc) * (h / 2)) / I;
    var err = ((Math.abs(surf) - theory) / theory) * 100;
    if (!worst || Math.abs(err) > Math.abs(worst.errPct))
      worst = { el: el, xc: +xc.toFixed(2), surfMPa: +surf.toFixed(3), theoryMPa: +theory.toFixed(3), errPct: +err.toFixed(2) };
  });
  return worst;
}

/* ---------- Gmsh .msh v2 -> CalculiX .inp ---------- */
// Parses ASCII .msh version 2. Accepts 4-node tets (type 4 -> C3D4) and
// 10-node tets (type 11 -> C3D10). Node order for C3D10 is NOT Gmsh's
// type-11 order: Gmsh writes mid-edge nodes 9/10 as edges 3-4/2-4, CalculiX
// expects 2-4/3-4 — the converter swaps them (see below). The harness cube
// check proves the mapping; it is not assumed silently.
function parseMshV2(text) {
  var nodes = new Map(), elements = new Map(); // el -> {type, nodes}
  var lines = text.split('\n');
  var i = 0;
  function section(name) {
    while (i < lines.length && lines[i].trim() !== name) i++;
    return i < lines.length;
  }
  if (!section('$MeshFormat')) throw new Error('.msh has no $MeshFormat section');
  var ver = (lines[i + 1] || '').trim().split(/\s+/)[0];
  if (ver.charAt(0) !== '2') throw new Error('unsupported .msh version ' + ver + ' (PF3D writes v2)');
  if (!section('$Nodes')) throw new Error('.msh has no $Nodes section');
  i++;
  var nNodes = parseInt(lines[i].trim(), 10);
  for (var n = 0; n < nNodes; n++) {
    i++;
    var p = lines[i].trim().split(/\s+/);
    if (p.length >= 4) nodes.set(parseInt(p[0], 10), [+p[1], +p[2], +p[3]]);
  }
  if (!section('$Elements')) throw new Error('.msh has no $Elements section');
  i++;
  var nEls = parseInt(lines[i].trim(), 10);
  for (var e = 0; e < nEls; e++) {
    i++;
    var q = lines[i].trim().split(/\s+/).map(Number);
    if (q.length < 4) continue;
    var tag = q[0], type = q[1], nTags = q[2];
    var ns = q.slice(3 + nTags);
    if (type === 4 && ns.length >= 4) elements.set(tag, { type: 'C3D4', nodes: ns.slice(0, 4) });
    else if (type === 11 && ns.length >= 10) {
      // Gmsh type-11 mid-edge order is 5:1-2, 6:2-3, 7:3-1, 8:1-4, 9:3-4,
      // 10:2-4 (VERIFIED against node coordinates in harness/box-E.msh:
      // element 13's 9th entry is the midpoint of edge 3-4, its 10th the
      // midpoint of edge 2-4). CalculiX C3D10 expects 9:2-4, 10:3-4, so
      // swap the last two mid-edge nodes. Without the swap the quadratic
      // mapping is wrong and CalculiX dies with exit 201 (measured).
      var c3d10 = ns.slice(0, 10);
      var tmp = c3d10[8]; c3d10[8] = c3d10[9]; c3d10[9] = tmp;
      elements.set(tag, { type: 'C3D10', nodes: c3d10 });
    }
    // surface / line / other element types are ignored: only volume counts
  }
  if (!elements.size) throw new Error('Gmsh produced no volume elements (surface mesh may not be watertight)');
  return { nodes: nodes, elements: elements };
}

function genPartDeck(mesh, o) {
  // o: {E, nu, P, dir, yield, matName}
  var xs = [], ys = [], zs = [];
  mesh.nodes.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); zs.push(p[2]); });
  var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
  var span = maxX - minX || 1;
  var tol = Math.max(1e-6, span * 1e-9);
  var fixed = [], tip = [], all = [];
  mesh.nodes.forEach(function (p, id) {
    all.push(id);
    if (p[0] <= minX + tol) fixed.push(id);
    if (p[0] >= maxX - tol) tip.push(id);
  });
  if (!fixed.length || !tip.length) throw new Error('no nodes on the base/tip faces (x range ' + minX.toFixed(3) + '…' + maxX.toFixed(3) + ')');
  var lines = [];
  lines.push('*HEADING');
  lines.push('PF3D part C3D10/C3D4 E=' + o.E + ' P=' + o.P + ' (Gmsh mesh, fixed base x=' + minX.toFixed(3) + ')');
  lines.push('*NODE');
  var ids = Array.from(mesh.nodes.keys()).sort(function (a, b) { return a - b; });
  for (var i = 0; i < ids.length; i++) {
    var p = mesh.nodes.get(ids[i]);
    lines.push(ids[i] + ', ' + p[0].toFixed(6) + ', ' + p[1].toFixed(6) + ', ' + p[2].toFixed(6));
  }
  function nset(name, list) {
    lines.push('*NSET, NSET=' + name);
    for (var k = 0; k < list.length; k += 8) lines.push(list.slice(k, k + 8).join(', '));
  }
  nset('FIXED', fixed); nset('TIP', tip); nset('NALL', all);
  var byType = {};
  mesh.elements.forEach(function (el) { (byType[el.type] = byType[el.type] || []).push(el); });
  var elNo = 0;
  var elements = new Map(); // new sequential el -> {type, nodes}
  Object.keys(byType).forEach(function (type) {
    lines.push('*ELEMENT, TYPE=' + type + ', ELSET=PART');
    byType[type].forEach(function (el) {
      elNo++;
      elements.set(elNo, { type: type, nodes: el.nodes });
      var row = elNo + ', ' + el.nodes.join(', ');
      if (row.length > 130) { // .inp 132-char line limit: wrap C3D10 over 2 lines
        lines.push(elNo + ', ' + el.nodes.slice(0, 6).join(', ') + ',');
        lines.push(el.nodes.slice(6).join(', '));
      } else lines.push(row);
    });
  });
  lines.push('*MATERIAL, NAME=' + (o.matName || 'MAT'));
  lines.push('*ELASTIC');
  lines.push(o.E + ', ' + o.nu);
  lines.push('*SOLID SECTION, ELSET=PART, MATERIAL=' + (o.matName || 'MAT'));
  lines.push('*BOUNDARY');
  lines.push('FIXED, 1, 3');
  lines.push('*STEP');
  lines.push('*STATIC');
  lines.push('*CLOAD');
  var share = (o.P / tip.length).toFixed(6);
  for (var t = 0; t < tip.length; t++) lines.push(tip[t] + ', 3, ' + ((o.dir || -1) < 0 ? '-' : '') + share);
  lines.push('*NODE PRINT, NSET=NALL');
  lines.push('U');
  lines.push('*EL PRINT, ELSET=PART');
  lines.push('S, E');
  lines.push('*END STEP');
  return { inp: lines.join('\n') + '\n', tipNodes: tip, fixedNodes: fixed, elements: elements, coords: mesh.nodes, count: elNo };
}

/* ---------- solve + post-processing ---------- */
// Runs one deck through a FRESH ccx instance (one-shot global state) and
// returns the full result object (the gap-9 SIMP interface shape).
// meta.elements / meta.coords may be Maps (internal callers) or plain arrays
// of [key, value] pairs (postMessage callers, e.g. FEA_ENGINE.solveDeck).
async function solveDeck(jobname, inp, meta) {
  if (!(meta.elements instanceof Map)) meta.elements = new Map(meta.elements || []);
  if (!(meta.coords instanceof Map)) meta.coords = new Map(meta.coords || []);
  var t0 = Date.now();
  var mod = await CCX({
    locateFile: locateEngine,
    print: function () {},
    printErr: function () {},
  });
  var tLoad = Date.now() - t0;
  mod.FS.writeFile('/' + jobname + '.inp', inp);
  var t1 = Date.now();
  var rc = mod.ccall('fcweb_ccx_run', 'number', ['string'], [jobname]);
  var tSolve = Date.now() - t1;
  if (rc !== 0) throw new Error('CalculiX exited with code ' + rc + ' (deck error — see the report assumptions; C3D20 decks fail this way by design, they are not offered)');
  var dat = null;
  try { dat = mod.FS.readFile('/' + jobname + '.dat', { encoding: 'utf8' }); } catch (e) { /* no .dat */ }
  if (!dat) throw new Error('CalculiX returned no .dat output (rc=' + rc + ')');
  var parsed = parseDat(dat);

  // Per-element post-processing: von Mises, strain-energy density, volume.
  var strainByKey = new Map();
  for (var si = 0; si < parsed.strain.length; si++) {
    var er = parsed.strain[si];
    strainByKey.set(er.el + ':' + er.ipt, er);
  }
  var elVM = new Map(), elEnergy = new Map(), elDensity = new Map(), elIpCount = new Map();
  var maxVM = 0, maxVMEl = 0;
  for (var s2 = 0; s2 < parsed.stress.length; s2++) {
    var sr = parsed.stress[s2];
    var vm = vonMises(sr);
    if (vm > maxVM) { maxVM = vm; maxVMEl = sr.el; }
    if (!elVM.has(sr.el) || vm > elVM.get(sr.el)) elVM.set(sr.el, vm);
    elIpCount.set(sr.el, (elIpCount.get(sr.el) || 0) + 1);
    var er2 = strainByKey.get(sr.el + ':' + sr.ipt);
    if (er2) {
      // 0.5 * sigma:epsilon, tensor shear strains (factor 2 on the shear terms).
      var dens = 0.5 * (sr.sxx * er2.exx + sr.syy * er2.eyy + sr.szz * er2.ezz +
        2 * sr.sxy * er2.exy + 2 * sr.sxz * er2.exz + 2 * sr.syz * er2.eyz);
      elDensity.set(sr.el, (elDensity.get(sr.el) || 0) + dens);
    }
  }
  var elementStresses = [], elementEnergies = [];
  var totalEnergy = 0;
  elVM.forEach(function (vm, el) {
    elementStresses.push({ el: el, maxVonMises: +vm.toFixed(4) });
    var type = 'C3D8', nodes = null;
    var entry = meta.elements.get(el);
    if (entry) {
      if (Array.isArray(entry)) nodes = entry;
      else { type = entry.type; nodes = entry.nodes; }
    }
    var vol = nodes ? elementVolume(type, nodes, meta.coords) : 0;
    var nIp = elIpCount.get(el) || 0;
    var dens = nIp ? (elDensity.get(el) || 0) / nIp : 0;
    var energy = dens * vol;
    totalEnergy += energy;
    elementEnergies.push({ el: el, density: +dens.toFixed(6), volume: +vol.toFixed(4), energy: +energy.toFixed(6) });
  });
  elementStresses.sort(function (a, b) { return a.el - b.el; });
  elementEnergies.sort(function (a, b) { return a.el - b.el; });

  // Displacements: max magnitude over all printed nodes; tip mean for beams.
  var maxDisp = 0, maxDispNode = 0;
  var displacements = [];
  parsed.disp.forEach(function (d, id) {
    var mag = Math.sqrt(d.ux * d.ux + d.uy * d.uy + d.uz * d.uz);
    if (mag > maxDisp) { maxDisp = mag; maxDispNode = id; }
    displacements.push({ node: id, ux: d.ux, uy: d.uy, uz: d.uz, mag: +mag.toFixed(6) });
  });
  var tipUz = null;
  if (meta.tipNodes && meta.tipNodes.length) {
    var sum = 0, n2 = 0;
    for (var ti = 0; ti < meta.tipNodes.length; ti++) {
      var dd = parsed.disp.get(meta.tipNodes[ti]);
      if (dd) { sum += Math.abs(dd.uz); n2++; }
    }
    if (n2) tipUz = sum / n2;
  }
  var compliance = 2 * totalEnergy;
  var result = {
    rc: rc, tLoadMs: tLoad, tSolveMs: tSolve,
    elements: meta.elements.size || meta.count, nodes: meta.coords.size,
    maxVonMises: +maxVM.toFixed(3), maxVonMisesEl: maxVMEl,
    maxDisp: +maxDisp.toFixed(4), maxDispNode: maxDispNode,
    tipDeflection: tipUz == null ? null : +tipUz.toFixed(4),
    minSafetyFactor: meta.yieldMPa ? +(meta.yieldMPa / maxVM).toFixed(3) : null,
    compliance: +compliance.toFixed(4), strainEnergy: +totalEnergy.toFixed(4),
    displacements: displacements,
    elementStresses: elementStresses,
    elementEnergies: elementEnergies,
  };
  if (meta.beam) {
    var mid = midSpanSurfaceStress(parsed, meta.beam);
    result.midSpan = mid;
    var I = (meta.beam.b * Math.pow(meta.beam.h, 3)) / 12;
    result.theory = {
      tipDeflection: +(meta.beam.P * Math.pow(meta.beam.L, 3) / (3 * meta.beam.E * I)).toFixed(4),
      sigmaMax: +(meta.beam.P * meta.beam.L * (meta.beam.h / 2) / I).toFixed(3),
    };
    if (tipUz != null) result.tipErrPct = +(((tipUz - result.theory.tipDeflection) / result.theory.tipDeflection) * 100).toFixed(2);
    if (mid) result.midSpanErrPct = mid.errPct;
  }
  return result;
}

// ASCII STL for the loaded model's surface tris (Gmsh Merge input).
function trisToStl(tris, name) {
  var out = ['solid ' + (name || 'pf3d')];
  for (var i = 0; i < tris.length; i += 9) {
    var ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
    var bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
    var cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
    var ux = bx - ax, uy = by - ay, uz = bz - az;
    var vx = cx - ax, vy = cy - ay, vz = cz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz2 = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz2 * nz2) || 1;
    out.push(' facet normal ' + (nx / len).toFixed(6) + ' ' + (ny / len).toFixed(6) + ' ' + (nz2 / len).toFixed(6));
    out.push('  outer loop');
    out.push('   vertex ' + ax.toFixed(6) + ' ' + ay.toFixed(6) + ' ' + az.toFixed(6));
    out.push('   vertex ' + bx.toFixed(6) + ' ' + by.toFixed(6) + ' ' + bz.toFixed(6));
    out.push('   vertex ' + cx.toFixed(6) + ' ' + cy.toFixed(6) + ' ' + cz.toFixed(6));
    out.push('  endloop');
    out.push(' endfacet');
  }
  out.push('endsolid ' + (name || 'pf3d'));
  return out.join('\n');
}

async function meshPartWithGmsh(tris, name, cl, order) {
  if (!GMSH) throw new Error('Gmsh engine is not available in this build (single-threaded no-OCCT build not shipped yet) — the structured-hex beam path is the available analysis');
  if (!GMSH_MOD) GMSH_MOD = await GMSH({
    locateFile: locateEngine,
    print: function () {},
    printErr: function () {},
  });
  var mod = GMSH_MOD;
  mod.FS.writeFile('/model.stl', trisToStl(tris, name));
  // An STL merge creates only a discrete SURFACE — `Mesh 3` on its own
  // fills nothing (measured: 12 surface tris in, 12 surface tris out, no
  // volume elements). The volume must be declared explicitly from the
  // closed surface loop before meshing (proven in harness/debug-gmsh.js:
  // variants A–D produce no volume; E/F with Surface Loop + Volume do).
  // Surface tag 1 is the merged STL's single discrete face.
  var geo = [
    'Merge "/model.stl";',
    'Surface Loop(1) = {1};',
    'Volume(1) = {1};',
    'Mesh.Algorithm3D = 4;',
    'Mesh.CharacteristicLengthMax = ' + cl + ';',
    'Mesh.CharacteristicLengthMin = ' + (cl * 0.5) + ';',
    'Mesh.ElementOrder = ' + order + ';',
    'Mesh.MshFileVersion = 2;',
    'Mesh 3;',
    'Save "/out.msh";',
  ].join('\n');
  mod.FS.writeFile('/mesh.geo', geo);
  var rc = mod.ccall('pf3d_gmsh_run', 'number', ['string', 'number'], ['/mesh.geo', 4]);
  if (rc !== 0) throw new Error('Gmsh meshing failed (rc=' + rc + ') — the surface mesh is probably not watertight; heal it in PF3DMesh and retry');
  var msh = mod.FS.readFile('/out.msh', { encoding: 'utf8' });
  return parseMshV2(msh);
}

/* ---------- message handling ---------- */
function post(m) { self.postMessage(m); }

self.onmessage = async function (e) {
  var msg = e.data || {};
  try {
    if (msg.type === 'init') {
      loadEngines();
      try {
        var head = await fetch(locateEngine('ccx.wasm'), { method: 'HEAD' });
        var cl = head.headers.get('content-length');
        if (cl) CCX_BYTES = parseInt(cl, 10);
      } catch (e) { /* byte count stays 0; the UI states the pinned size */ }
      var gmshInfo = null;
      if (GMSH) {
        try {
          GMSH_MOD = await GMSH({ locateFile: locateEngine, print: function () {}, printErr: function () {} });
          GMSH_VERSION = GMSH_MOD.ccall('pf3d_gmsh_version', 'string', [], []);
          gmshInfo = { available: true, version: GMSH_VERSION };
        } catch (err) { gmshInfo = { available: false, error: String(err && err.message || err) }; }
      }
      post({ type: 'ready', ccx: { bytes: CCX_BYTES, version: 'CalculiX 2.22 (wasm32 rebuild)' }, gmsh: gmshInfo });
      return;
    }
    if (msg.type === 'solve-deck') {
      // Generic deck solve — the gap-9 (Optimise SIMP) interface: the caller
      // supplies the .inp text plus the meta the post-processor needs
      // (tipNodes, elements as [el, {type, nodes}] pairs, coords as
      // [id, [x,y,z]] pairs, yieldMPa, optional beam meta for the theory
      // comparison). Returns the same result shape as solve-beam.
      post({ type: 'progress', id: msg.id, stage: 'solving deck…' });
      var resD = await solveDeck(msg.jobname || 'deck', msg.deck, msg.meta || {});
      post({ type: 'result', id: msg.id, result: resD });
      return;
    }
    if (msg.type === 'solve-beam') {
      var p = msg.params;
      post({ type: 'progress', id: msg.id, stage: 'building deck' });
      var gen = genBeamDeck(p);
      post({ type: 'progress', id: msg.id, stage: 'solving (' + gen.count + ' C3D8 elements)…' });
      var res = await solveDeck('beam', gen.inp, {
        yieldMPa: p.yieldMPa, tipNodes: gen.tipNodes, elements: gen.elements,
        coords: gen.coords, count: gen.count,
        beam: { L: p.L, b: p.b, h: p.h, E: p.E, P: p.P, nx: p.nx, ny: p.ny, nz: p.nz },
      });
      res.mesh = { type: 'C3D8 structured hex', nx: p.nx, ny: p.ny, nz: p.nz };
      post({ type: 'result', id: msg.id, result: res });
      return;
    }
    if (msg.type === 'solve-part') {
      var j = msg.job;
      post({ type: 'progress', id: msg.id, stage: 'meshing with Gmsh…' });
      var mesh = await meshPartWithGmsh(j.tris, j.name, j.cl, j.order);
      post({ type: 'progress', id: msg.id, stage: 'meshed ' + mesh.elements.size + ' elements — solving…' });
      var deck = genPartDeck(mesh, j);
      var res2 = await solveDeck('part', deck.inp, {
        yieldMPa: j.yieldMPa, tipNodes: deck.tipNodes, elements: deck.elements,
        coords: deck.coords, count: deck.count,
      });
      var elTypes = {};
      mesh.elements.forEach(function (el) { elTypes[el.type] = (elTypes[el.type] || 0) + 1; });
      res2.mesh = { type: 'Gmsh ' + Object.keys(elTypes).map(function (k) { return k + '×' + elTypes[k]; }).join(' + '), cl: j.cl, order: j.order };
      post({ type: 'result', id: msg.id, result: res2 });
      return;
    }
  } catch (err) {
    post({ type: 'error', id: msg.id, error: String(err && err.message || err) });
  }
};
