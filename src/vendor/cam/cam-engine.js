/* ================= PF3D CAM ENGINE — 2.5D toolpaths =================
   Real 2.5D toolpath engine for PF3DCNC (sprint week 3, gap 3).
   Offsets/booleans: clipper2-wasm 0.4.0 (BSL-1.0, pinned per the CAM spike
   report — clipper2@0.0.3 does NOT run and is rejected). 3D surfacing
   (OpenCAMLib) is NOT in this slice — stretch only, see spike §7.
   Pure JS + the Clipper2 WASM lib passed in; no DOM, no Node-only APIs,
   single-threaded WASM only (no pthread/COOP/COEP). Works in the browser
   (lazy-loaded vendor files) and in Node (harness).
   UMD: module.exports in Node, window.CAMENGINE in the browser. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CAMENGINE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---- Machine: generic 3-axis VMC named in the Setup panel ---- */
  var MACHINE = {
    id: 'vmc-generic-3ax', name: 'Generic 3-axis VMC',
    spindleMax: 12000, rapid: 5000, toolChangeSec: 5,
    ratePerHour: 42, /* £/hr — same shop rate Manufacture prices CNC at */
    axes: 3
  };
  /* ---- Tool library. Feeds/speeds are per material. Only Alu 6082 is
     populated: values proven in the CAM spike (6 Dec 2026, real G-code,
     1,558 lines, 7.54 min). Other materials are NOT given invented feeds —
     generation refuses with a named message until Materials (gap 12)
     supplies data. ---- */
  var TOOLS = [
    { id: 'T1', label: 'Ø6 3-flute flat end mill', type: 'endmill', dia: 6, flutes: 3, holderDia: 25, fluteLen: 20, holderLen: 40 },
    { id: 'T2', label: 'Ø5 2-flute twist drill', type: 'drill', dia: 5, flutes: 2, holderDia: 25, fluteLen: 20, holderLen: 40 }
  ];
  var FEEDS = {
    'Alu 6082': {
      T1: { spindle: 12000, feedCut: 900, feedPlunge: 300 },
      T2: { spindle: 12000, feedCut: 150, feedPlunge: 150 } /* G81 drill feed */
    }
  };
  var SCALE = 1000; /* Clipper2 Path64 integer units: 1 unit = 0.001 mm */

  function roundedRect(cx, cy, w, h, r, segPerCorner) {
    segPerCorner = segPerCorner || 12;
    var pts = [];
    var corners = [
      [cx + w / 2 - r, cy + h / 2 - r, 0],
      [cx - w / 2 + r, cy + h / 2 - r, 90],
      [cx - w / 2 + r, cy - h / 2 + r, 180],
      [cx + w / 2 - r, cy - h / 2 + r, 270]
    ];
    for (var c = 0; c < corners.length; c++) {
      var ccx = corners[c][0], ccy = corners[c][1], a0 = corners[c][2];
      for (var i = 0; i <= segPerCorner; i++) {
        var a = (a0 + (i / segPerCorner) * 90) * Math.PI / 180;
        pts.push([ccx + r * Math.cos(a), ccy + r * Math.sin(a)]);
      }
    }
    return pts;
  }

  function pointInPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function distToPoly(x, y, poly) {
    var best = Infinity;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var x1 = poly[j][0], y1 = poly[j][1], x2 = poly[i][0], y2 = poly[i][1];
      var dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
      var t = len2 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      var px = x1 + t * dx, py = y1 + t * dy;
      best = Math.min(best, Math.hypot(x - px, y - py));
    }
    return best;
  }

  /* ---- Clipper2 wrapper (lib = instantiated clipper2-wasm module) ---- */
  function makeClipper(lib) {
    function mkPath(pts) {
      var p = new lib.Path64();
      for (var i = 0; i < pts.length; i++) {
        p.push_back(new lib.Point64(BigInt(Math.round(pts[i][0] * SCALE)), BigInt(Math.round(pts[i][1] * SCALE)), 0n));
      }
      return p;
    }
    function toArray(path64) {
      var out = [];
      for (var i = 0; i < path64.size(); i++) {
        var pt = path64.get(i);
        out.push([Number(pt.x) / SCALE, Number(pt.y) / SCALE]);
      }
      return out;
    }
    function offset(pts, deltaMm) {
      var ps = new lib.Paths64(); ps.push_back(mkPath(pts));
      var res = lib.InflatePaths64(ps, deltaMm * SCALE, lib.JoinType.Round, lib.EndType.Polygon, 2.0, 0.025 * SCALE);
      return res.size() > 0 ? toArray(res.get(0)) : null;
    }
    function area(pts) {
      var ps = new lib.Paths64(); ps.push_back(mkPath(pts));
      return lib.AreaPaths64(ps) / (SCALE * SCALE);
    }
    return { offset: offset, area: area };
  }

  /* ---- G-code emitter with a move ledger (spike §6 pattern).
     Every move is recorded with its kind, tool radius and feed so cycle
     time is computed from the actual toolpath, never estimated. ---- */
  function Post(proc) {
    this.lines = [];
    this.moves = []; /* {x0,y0,z0,x1,y1,z1,kind,toolR,feed,timeMin,op} */
    this.pos = { x: 0, y: 0, z: proc.safeZ };
    this.cutLen = 0; this.rapidLen = 0; this.plungeLen = 0;
    this.moveCount = { cut: 0, rapid: 0, plunge: 0 };
    this.toolChanges = 0;
    this.timeMin = 0;
    this.proc = proc;
    this.op = '';
  }
  Post.prototype.emit = function (s) { this.lines.push(s); };
  Post.prototype.comment = function (s) { this.lines.push('(' + s + ')'); };
  Post.prototype._record = function (to, kind, toolR, feed) {
    var from = this.pos;
    var d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    var t = feed > 0 ? d / feed : 0;
    this.moves.push({ x0: from.x, y0: from.y, z0: from.z, x1: to.x, y1: to.y, z1: to.z, kind: kind, toolR: toolR, feed: feed, timeMin: t, op: this.op });
    this.timeMin += t;
    if (kind === 'rapid') { this.rapidLen += d; this.moveCount.rapid++; }
    else if (kind === 'plunge') { this.plungeLen += d; this.moveCount.plunge++; }
    else { this.cutLen += d; this.moveCount.cut++; }
    this.pos = { x: to.x, y: to.y, z: to.z };
  };
  Post.prototype.move = function (x, y, z, kind, toolR, feed) {
    var to = { x: x, y: y, z: z };
    this._record(to, kind, toolR, feed);
    if (kind === 'rapid') this.emit('G0 X' + x.toFixed(3) + ' Y' + y.toFixed(3) + ' Z' + z.toFixed(3));
    else this.emit('G1 X' + x.toFixed(3) + ' Y' + y.toFixed(3) + ' Z' + z.toFixed(3) + ' F' + feed);
  };
  Post.prototype.rapidXY = function (x, y) {
    this._record({ x: x, y: y, z: this.pos.z }, 'rapid', 0, this.proc.rapid);
    this.emit('G0 X' + x.toFixed(3) + ' Y' + y.toFixed(3));
    this.pos.x = x; this.pos.y = y;
  };
  Post.prototype.retract = function () {
    if (this.pos.z !== this.proc.safeZ) this.move(this.pos.x, this.pos.y, this.proc.safeZ, 'rapid', 0, this.proc.rapid);
  };
  Post.prototype.cutLoop = function (loop, z, toolR, feed) {
    var sx = loop[0][0], sy = loop[0][1];
    this.rapidXY(sx, sy);
    this.move(sx, sy, z, 'plunge', toolR, this.proc.feedPlunge);
    for (var i = 1; i < loop.length; i++) this.move(loop[i][0], loop[i][1], z, 'cut', toolR, feed);
    this.move(sx, sy, z, 'cut', toolR, feed);
  };
  /* Drilling: emits modal G81 (one XY block per hole) AND records the
     real motion in the ledger — rapid to R-plane, feed plunge to depth —
     so the cycle time includes drilling (the spike's ledger omitted it). */
  Post.prototype.drillHoles = function (holes, zDepth, rPlane, drill) {
    var feed = drill.feedCut;
    for (var i = 0; i < holes.length; i++) {
      var h = holes[i];
      if (i === 0) {
        this.emit('G81 X' + h.x + ' Y' + h.y + ' Z' + zDepth.toFixed(3) + ' R' + rPlane + ' F' + feed);
      } else {
        this.emit('X' + h.x + ' Y' + h.y);
      }
      /* ledger: rapid XY at safe Z, rapid down to R-plane, plunge to depth */
      this._record({ x: h.x, y: h.y, z: this.pos.z }, 'rapid', 0, this.proc.rapid);
      this._record({ x: h.x, y: h.y, z: rPlane }, 'rapid', 0, this.proc.rapid);
      this._record({ x: h.x, y: h.y, z: zDepth }, 'plunge', drill.dia / 2, feed);
      this.pos = { x: h.x, y: h.y, z: zDepth };
      /* G81 retracts to R-plane after each hole */
      this._record({ x: h.x, y: h.y, z: rPlane }, 'rapid', 0, this.proc.rapid);
      this.pos = { x: h.x, y: h.y, z: rPlane };
    }
    this.emit('G80');
  };
  Post.prototype.cycleMins = function () {
    return this.timeMin + this.toolChanges * this.proc.toolChangeSec / 60;
  };

  /* ---- Fixtures. Default: spoil board (sacrificial — drilling into it
     is expected) on a vacuum plate (hard fixture, no contact allowed).
     Nothing stands above the stock top, so a clean job has zero clashes.
     Toe clamps are user-placed; the harness introduces one to prove the
     check catches it. ---- */
  function defaultFixtures(stock, holes) {
    return [
      { id: 'SPOIL-BOARD', kind: 'sacrificial', x0: -stock.x / 2 - 3, x1: stock.x / 2 + 3, y0: -stock.y / 2 - 3, y1: stock.y / 2 + 3, z0: stock.zBot - 1, z1: stock.zBot },
      { id: 'VAC-PLATE', kind: 'hard', x0: -stock.x / 2 - 5, x1: stock.x / 2 + 5, y0: -stock.y / 2 - 5, y1: stock.y / 2 + 5, z0: stock.zBot - 4, z1: stock.zBot - 1 }
    ];
  }

  /* ---- Job generation. spec:
     { partW, partH, cornerR, partThick, material, feedOverride?,
       pocket:{w,h,r,depth}|null, holes:[{x,y,dia}], stockMargin?, faceStock?,
       stepover?, depthPerPass?, stockToLeave? }
     Stock is sized from the part: margin each side, 1 mm facing stock on
     top (spike geometry). Throws a named error if feeds are unknown for
     the material or a feature does not fit the part. ---- */
  function generateJob(lib, spec) {
    var clip = makeClipper(lib);
    var material = spec.material || 'Alu 6082';
    var feeds = FEEDS[material];
    if (!feeds) throw new Error('No feeds/speeds in the tool library for material "' + material + '" — assign Alu 6082 or add data in Materials (gap 12). No invented feeds are used.');
    var margin = spec.stockMargin == null ? 5 : spec.stockMargin;
    var faceStock = spec.faceStock == null ? 1 : spec.faceStock;
    var stepover = spec.stepover || 3;
    var depthPerPass = spec.depthPerPass || 2;
    var stockToLeave = spec.stockToLeave == null ? 0.2 : spec.stockToLeave;
    var safeZ = 5;
    var stock = { x: spec.partW + 2 * margin, y: spec.partH + 2 * margin, zTop: faceStock, zBot: -spec.partThick };
    var toolR = 3; /* T1 Ø6 */
    var feedCut = spec.feedOverride || feeds.T1.feedCut;
    var proc = { spindle: feeds.T1.spindle, feedCut: feedCut, feedPlunge: feeds.T1.feedPlunge, rapid: MACHINE.rapid, safeZ: safeZ, toolChangeSec: MACHINE.toolChangeSec };

    var partPath = roundedRect(0, 0, spec.partW, spec.partH, spec.cornerR);
    var pocketPath = null, pocketRings = [];
    if (spec.pocket) {
      var pk = spec.pocket;
      if (pk.w + 2 * toolR > spec.partW || pk.h + 2 * toolR > spec.partH) throw new Error('Pocket ' + pk.w + 'x' + pk.h + ' does not fit inside the ' + spec.partW + 'x' + spec.partH + ' part with a Ø6 tool.');
      if (pk.depth > spec.partThick) throw new Error('Pocket depth ' + pk.depth + ' exceeds part thickness ' + spec.partThick + '.');
      pocketPath = roundedRect(0, 0, pk.w, pk.h, pk.r);
      for (var d = -toolR; ; d -= stepover) {
        var ring = clip.offset(pocketPath, d);
        if (!ring || clip.area(ring) < 0.5) break;
        pocketRings.push(ring);
      }
    }
    var holes = spec.holes || [];
    for (var hi = 0; hi < holes.length; hi++) {
      var hh = holes[hi];
      if (Math.abs(hh.x) + hh.dia / 2 > spec.partW / 2 || Math.abs(hh.y) + hh.dia / 2 > spec.partH / 2) throw new Error('Hole at (' + hh.x + ',' + hh.y + ') Ø' + hh.dia + ' falls outside the part outline.');
      if (pocketPath && pointInPoly(hh.x, hh.y, pocketPath) && distToPoly(hh.x, hh.y, pocketPath) < hh.dia / 2 + toolR) throw new Error('Hole at (' + hh.x + ',' + hh.y + ') collides with the pocket wall.');
    }
    var profRough = clip.offset(partPath, toolR + stockToLeave);
    var profFinish = clip.offset(partPath, toolR);
    if (!profRough || !profFinish) throw new Error('Profile offset failed — part outline could not be offset by the tool radius.');

    var post = new Post(proc);
    var ops = [];
    post.emit('%');
    post.emit('O1000 (PF3D CNC - ' + spec.partW + 'x' + spec.partH + ' PART, ' + material.toUpperCase() + ')');
    post.emit('(Stock ' + stock.x + 'x' + stock.y + 'x' + (stock.zTop - stock.zBot) + ' ' + material + ', tool D6 3-flute flat end mill)');
    post.emit('(Generated by PF3DCNC 2.5D engine — clipper2-wasm 0.4.0 offsets + generic 3-axis VMC post)');
    post.emit('G21 G17 G40 G49 G54 G80 G90');
    post.emit('M6 T1 (D6 FLAT END MILL)'); post.toolChanges++;
    post.emit('M3 S' + proc.spindle);
    post.emit('G0 Z' + safeZ.toFixed(3));

    /* OP1 FACING — zigzag over stock at Z=0, skim faceStock off the top */
    post.op = 'Facing';
    post.comment('OP1 FACING - skim ' + faceStock + ' mm off stock top, Z=0');
    var yLines = [];
    for (var y = -stock.y / 2 + 1; y <= stock.y / 2 - 1 + 1e-9; y += stepover) yLines.push(y);
    post.rapidXY(-stock.x / 2, yLines[0]);
    post.move(-stock.x / 2, yLines[0], 0, 'plunge', toolR, proc.feedPlunge);
    yLines.forEach(function (yy, i) {
      var xEnd = (i % 2 === 0) ? stock.x / 2 : -stock.x / 2;
      post.move(xEnd, yy, 0, 'cut', toolR, feedCut);
      if (i < yLines.length - 1) post.move(xEnd, yLines[i + 1], 0, 'cut', toolR, feedCut);
    });
    post.retract();
    ops.push({ type: 'Facing', tool: 'T1', spindle: proc.spindle, feedCut: feedCut, feedPlunge: proc.feedPlunge, z: 0, passes: 1, note: 'Skim ' + faceStock + ' mm off stock top' });

    /* OP2 POCKET — contour-parallel rings, depth passes */
    if (spec.pocket) {
      var pk2 = spec.pocket;
      var nPass = Math.ceil(pk2.depth / depthPerPass);
      post.op = 'Pocket';
      post.comment('OP2 POCKET ' + pk2.w + 'x' + pk2.h + ' R' + pk2.r + ' - ' + pocketRings.length + ' rings, depth ' + pk2.depth + ' mm in ' + nPass + ' passes');
      for (var pass = 1; pass <= nPass; pass++) {
        var z = -Math.min(pass * depthPerPass, pk2.depth);
        post.comment('  pocket pass ' + pass + ' Z' + z);
        for (var ri = 0; ri < pocketRings.length; ri++) post.cutLoop(pocketRings[ri], z, toolR, feedCut);
        post.retract();
      }
      ops.push({ type: 'Pocket', tool: 'T1', spindle: proc.spindle, feedCut: feedCut, feedPlunge: proc.feedPlunge, z: -pk2.depth, passes: nPass, rings: pocketRings.length, note: pk2.w + 'x' + pk2.h + ' R' + pk2.r + ', ' + pk2.depth + ' mm deep' });
    }

    /* OP3 PROFILE — rough (+stockToLeave) + finish, through the part */
    var nProf = Math.ceil(spec.partThick / depthPerPass);
    post.op = 'Profile';
    post.comment('OP3 PROFILE ' + spec.partW + 'x' + spec.partH + ' R' + spec.cornerR + ' - rough +' + stockToLeave + ' stock, finish, through Z=' + stock.zBot);
    for (var pp = 1; pp <= nProf; pp++) {
      var pz = -Math.min(pp * depthPerPass, spec.partThick);
      post.comment('  profile pass ' + pp + ' Z' + pz);
      post.cutLoop(profRough, pz, toolR, feedCut);
      post.cutLoop(profFinish, pz, toolR, feedCut);
      post.retract();
    }
    ops.push({ type: 'Profile', tool: 'T1', spindle: proc.spindle, feedCut: feedCut, feedPlunge: proc.feedPlunge, z: stock.zBot, passes: nProf, note: 'Rough +' + stockToLeave + ' mm, finish, through ' + spec.partThick + ' mm' });

    /* OP4 DRILLING — modal G81, one XY block per hole */
    if (holes.length) {
      post.op = 'Drilling';
      post.comment('OP4 DRILL ' + holes.length + 'x D' + holes[0].dia + ' THROUGH - G81 canned cycle (modal: one XY block per hole)');
      post.emit('M6 T2 (D' + holes[0].dia + ' DRILL)'); post.toolChanges++;
      post.emit('M3 S' + feeds.T2.spindle);
      post.drillHoles(holes, stock.zBot - 0.5, 2, { dia: holes[0].dia, feedCut: feeds.T2.feedCut });
      post.retract();
      ops.push({ type: 'Drilling', tool: 'T2', spindle: feeds.T2.spindle, feedCut: feeds.T2.feedCut, feedPlunge: feeds.T2.feedPlunge, z: stock.zBot - 0.5, passes: 1, note: holes.length + 'x Ø' + holes[0].dia + ' through, G81' });
    }

    post.emit('M5');
    post.emit('M30');
    post.emit('%');

    var job = {
      spec: spec, stock: stock, ops: ops,
      partPath: partPath, pocketPath: pocketPath, pocketRings: pocketRings, profFinish: profFinish,
      lines: post.lines, gcode: post.lines.join('\n'),
      ledger: { cutLen: post.cutLen, rapidLen: post.rapidLen, plungeLen: post.plungeLen, moves: post.moveCount, toolChanges: post.toolChanges },
      cycleMins: post.cycleMins(),
      moves: post.moves,
      fixtures: defaultFixtures(stock, holes),
      material: material, machine: MACHINE,
      sim: null, collisions: null, validation: null, setupSheet: ''
    };
    job.validation = validatePost(job.lines, { zBot: stock.zBot, safeZ: safeZ, spindleMax: MACHINE.spindleMax });
    job.collisions = checkCollisions(job, job.fixtures);
    job.sim = simulateStock(job, 0.5);
    job.setupSheet = setupSheetText(job);
    return job;
  }

  /* ---- Stock simulation: heightfield material removal.
     Every recorded cut/plunge move sweeps the tool cylinder over a grid;
     the remaining heights are then compared against the part that should
     be left, cell by cell, away from boundaries (grid quantisation).
     Returns max deviation in mm — the tolerance check for acceptance (2). */
  function simulateStock(job, cellMm) {
    cellMm = cellMm || 0.5;
    var stock = job.stock, spec = job.spec;
    var nx = Math.round(stock.x / cellMm), ny = Math.round(stock.y / cellMm);
    var h = new Float32Array(nx * ny);
    for (var i = 0; i < h.length; i++) h[i] = stock.zTop;
    function cellX(ix) { return -stock.x / 2 + (ix + 0.5) * cellMm; }
    function cellY(iy) { return -stock.y / 2 + (iy + 0.5) * cellMm; }
    function stamp(cx, cy, r, z) {
      var ix0 = Math.max(0, Math.floor((cx - r + stock.x / 2) / cellMm));
      var ix1 = Math.min(nx - 1, Math.floor((cx + r + stock.x / 2) / cellMm));
      var iy0 = Math.max(0, Math.floor((cy - r + stock.y / 2) / cellMm));
      var iy1 = Math.min(ny - 1, Math.floor((cy + r + stock.y / 2) / cellMm));
      for (var iy = iy0; iy <= iy1; iy++) {
        for (var ix = ix0; ix <= ix1; ix++) {
          var dx = cellX(ix) - cx, dy = cellY(iy) - cy;
          if (dx * dx + dy * dy <= r * r) {
            var k = iy * nx + ix;
            if (z < h[k]) h[k] = z;
          }
        }
      }
    }
    job.moves.forEach(function (m) {
      if (m.kind === 'rapid') return;
      var len = Math.hypot(m.x1 - m.x0, m.y1 - m.y0, m.z1 - m.z0);
      var n = Math.max(1, Math.ceil(len / 0.25));
      for (var s = 0; s <= n; s++) {
        var t = s / n;
        stamp(m.x0 + (m.x1 - m.x0) * t, m.y0 + (m.y1 - m.y0) * t, m.toolR, m.z0 + (m.z1 - m.z0) * t);
      }
    });
    /* Compare remaining stock against the part, interior cells only. */
    var tol = 0.1, maxDev = 0, checked = 0, pocketChecked = 0, pocketDev = 0, holesChecked = 0, channelChecked = 0;
    var worst = null;
    for (var iy2 = 0; iy2 < ny; iy2++) {
      for (var ix2 = 0; ix2 < nx; ix2++) {
        var x = cellX(ix2), y = cellY(iy2), actual = h[iy2 * nx + ix2];
        var dPart = distToPoly(x, y, job.partPath);
        var inPart = pointInPoly(x, y, job.partPath);
        var expected = null, cls = '';
        if (inPart) {
          var inHole = false, nearHole = false;
          for (var hi = 0; hi < (spec.holes || []).length; hi++) {
            var hh = spec.holes[hi];
            var dh = Math.hypot(x - hh.x, y - hh.y);
            if (dh < hh.dia / 2 - 0.5) { inHole = true; break; }
            if (dh < hh.dia / 2 + 0.5) nearHole = true;
          }
          if (nearHole && !inHole) { /* hole-edge band: grid quantisation, skip */ }
          else if (inHole) { expected = 'through'; cls = 'hole'; }
          else if (job.pocketPath) {
            var dPocket = distToPoly(x, y, job.pocketPath);
            var inPocket = pointInPoly(x, y, job.pocketPath);
            if (inPocket && dPocket > 0.5) { expected = -spec.pocket.depth; cls = 'pocket'; }
            else if (inPocket || dPocket <= 0.5) { /* pocket-wall band: grid quantisation, skip */ }
            else if (dPart > 1) { expected = 0; cls = 'top'; }
          }
          else if (dPart > 1) { expected = 0; cls = 'top'; }
        } else if (dPart <= 6.0 && dPart > 1) { expected = 'through'; cls = 'channel'; }
        else if (dPart > 7) { expected = 0; cls = 'frame'; }
        if (expected === null) continue;
        checked++;
        var dev;
        if (expected === 'through') dev = actual <= stock.zBot + tol ? 0 : Math.abs(actual - stock.zBot);
        else dev = Math.abs(actual - expected);
        if (cls === 'pocket') { pocketChecked++; pocketDev = Math.max(pocketDev, dev); }
        if (cls === 'hole') holesChecked++;
        if (cls === 'channel') channelChecked++;
        if (dev > maxDev) { maxDev = dev; worst = { x: +x.toFixed(2), y: +y.toFixed(2), cls: cls, actual: +actual.toFixed(3), expected: expected }; }
      }
    }
    var removedVol = 0;
    for (var k2 = 0; k2 < h.length; k2++) removedVol += (stock.zTop - h[k2]) * cellMm * cellMm;
    return {
      cellMm: cellMm, nx: nx, ny: ny, heights: h,
      cellsChecked: checked, pocketCells: pocketChecked, holeCells: holesChecked, channelCells: channelChecked,
      maxDevMm: +maxDev.toFixed(3), pocketDevMm: +pocketDev.toFixed(3), worst: worst,
      toleranceMm: tol, pass: maxDev <= tol,
      removedVolMm3: Math.round(removedVol),
      stockVolMm3: Math.round(stock.x * stock.y * (stock.zTop - stock.zBot))
    };
  }

  /* ---- Collision check: tool cutter + holder swept against fixtures.
     Returns every clash found: {op, fixture, kind, x, y, z}. A clean job
     returns an empty list. ---- */
  function checkCollisions(job, fixtures) {
    fixtures = fixtures || job.fixtures;
    var clashes = [];
    var seen = {};
    function boxHit(x, y, z0, z1, r, f) {
      if (z1 < f.z0 || z0 > f.z1) return false;
      var dx = Math.max(f.x0 - x, 0, x - f.x1);
      var dy = Math.max(f.y0 - y, 0, y - f.y1);
      return dx * dx + dy * dy < r * r;
    }
    job.moves.forEach(function (m) {
      var len = Math.hypot(m.x1 - m.x0, m.y1 - m.y0, m.z1 - m.z0);
      var n = Math.max(1, Math.ceil(len / 1));
      for (var s = 0; s <= n; s++) {
        var t = s / n;
        var x = m.x0 + (m.x1 - m.x0) * t, y = m.y0 + (m.y1 - m.y0) * t, z = m.z0 + (m.z1 - m.z0) * t;
        var tool = TOOLS.filter(function (tl) { return tl.dia / 2 === m.toolR; })[0] || TOOLS[0];
        var flute = tool.fluteLen, holderR = tool.holderDia / 2, holderLen = tool.holderLen;
        for (var fi = 0; fi < fixtures.length; fi++) {
          var f = fixtures[fi];
          var kind = null;
          if (m.toolR > 0 && f.kind !== 'sacrificial' && boxHit(x, y, z, z + flute, m.toolR, f)) kind = 'cutter';
          if (!kind && m.toolR > 0 && boxHit(x, y, z + flute, z + flute + holderLen, holderR, f)) kind = 'holder';
          if (kind) {
            var key = f.id + '|' + kind + '|' + Math.round(x) + '|' + Math.round(y);
            if (!seen[key]) {
              seen[key] = true;
              clashes.push({ op: m.op, fixture: f.id, kind: kind, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2) });
            }
          }
        }
      }
    });
    return clashes;
  }

  /* ---- Post-processor validation for the generic 3-axis VMC.
     Machine code leaves the app ONLY through this validated post: the
     validator re-reads the emitted NC and rejects it on any rule breach.
     Returns {valid, errors[], warnings[]}. ---- */
  function validatePost(lines, ctx) {
    var errors = [], warnings = [];
    var text = lines.join('\n');
    if (lines[0] !== '%') errors.push('Program must start with %');
    if (lines[lines.length - 1] !== '%') errors.push('Program must end with %');
    if (!/M30/.test(text)) errors.push('Missing program end M30');
    if (!/G21/.test(text)) errors.push('Missing metric mode G21');
    if (!/G17/.test(text)) errors.push('Missing XY plane G17');
    if (!/G90/.test(text)) errors.push('Missing absolute mode G90');
    if (!/G54/.test(text)) errors.push('Missing work offset G54');
    if (/NaN|Infinity|undefined/.test(text)) errors.push('G-code contains NaN/Infinity/undefined');
    var zMin = Infinity, zMax = -Infinity, hasS = false, hasM3 = false, hasM5 = false, toolChanges = 0, g81 = 0, g80 = 0;
    var curZ = ctx.safeZ, spindleOn = false, cutBeforeSpindle = false;
    lines.forEach(function (ln, idx) {
      var m;
      if (/^M6/.test(ln)) toolChanges++;
      if (/M3/.test(ln)) { hasM3 = true; spindleOn = true; m = ln.match(/S(\d+)/); if (m) { hasS = true; if (+m[1] > ctx.spindleMax) errors.push('Line ' + (idx + 1) + ': spindle S' + m[1] + ' exceeds machine max ' + ctx.spindleMax); } }
      if (/^M5/.test(ln)) { hasM5 = true; spindleOn = false; }
      if (/^G81/.test(ln)) g81++;
      if (/^G80/.test(ln)) g80++;
      if (/^G1/.test(ln)) {
        if (!/F\d+/.test(ln)) errors.push('Line ' + (idx + 1) + ': feed move without F word');
        else { m = ln.match(/F(\d+)/); if (m && +m[1] <= 0) errors.push('Line ' + (idx + 1) + ': feed must be > 0'); }
        if (!spindleOn) cutBeforeSpindle = true;
      }
      m = ln.match(/Z(-?[\d.]+)/);
      if (m) {
        var z = parseFloat(m[1]);
        zMin = Math.min(zMin, z); zMax = Math.max(zMax, z);
        if (z < ctx.zBot - 0.5) errors.push('Line ' + (idx + 1) + ': Z' + z + ' below stock bottom ' + ctx.zBot + ' (limit ' + (ctx.zBot - 0.5) + ')');
        if (z > ctx.safeZ) errors.push('Line ' + (idx + 1) + ': Z' + z + ' above safe Z ' + ctx.safeZ);
        if (/^G0/.test(ln) && /[XY]/.test(ln) && z < ctx.safeZ && curZ < ctx.safeZ) errors.push('Line ' + (idx + 1) + ': rapid XY move below safe Z — collision risk');
        curZ = z;
      }
    });
    if (!hasS) errors.push('No spindle speed S word');
    if (!hasM3) errors.push('Spindle never started (M3)');
    if (!hasM5) errors.push('Spindle never stopped (M5) before M30');
    if (cutBeforeSpindle) errors.push('Feed move before spindle start');
    if (toolChanges === 0) errors.push('No tool change M6');
    if (g81 !== g80) errors.push('Unbalanced canned cycle: ' + g81 + 'x G81 vs ' + g80 + 'x G80');
    if (zMin !== Infinity && zMax !== -Infinity && zMax - zMin < 1) warnings.push('Z range suspiciously small (' + zMin + '..' + zMax + ')');
    return { valid: errors.length === 0, errors: errors, warnings: warnings, toolChanges: toolChanges, zMin: zMin, zMax: zMax, lines: lines.length };
  }

  function setupSheetText(job) {
    var L = [];
    L.push('PF3DCNC — SETUP SHEET (2.5D, generic 3-axis VMC)');
    L.push('Part: ' + job.spec.partW + 'x' + job.spec.partH + ' R' + job.spec.cornerR + ', ' + job.spec.partThick + ' mm thick, ' + job.material);
    L.push('Stock: ' + job.stock.x + 'x' + job.stock.y + 'x' + (job.stock.zTop - job.stock.zBot) + ' mm (sized from the part: ' + (job.spec.stockMargin == null ? 5 : job.spec.stockMargin) + ' mm margin, ' + (job.spec.faceStock == null ? 1 : job.spec.faceStock) + ' mm facing stock)');
    L.push('Work offset: G54 — front-left-top. Machine: ' + job.machine.name + ' (spindle max ' + job.machine.spindleMax + ' rpm, rapid ' + job.machine.rapid + ' mm/min).');
    L.push('Fixtures: ' + job.fixtures.map(function (f) { return f.id + ' (' + f.kind + ')'; }).join(', '));
    L.push('');
    L.push('OPERATIONS');
    job.ops.forEach(function (o, i) {
      L.push('  OP' + (i + 1) + ' ' + o.type + ' — ' + o.tool + ', S' + o.spindle + ', F' + o.feedCut + ' cut / F' + o.feedPlunge + ' plunge, ' + o.passes + ' pass(es) to Z' + o.z + ' — ' + o.note);
    });
    L.push('');
    L.push('CYCLE TIME: ' + job.cycleMins.toFixed(2) + ' min (computed from the toolpath move ledger: cut ' + Math.round(job.ledger.cutLen) + ' mm, rapid ' + Math.round(job.ledger.rapidLen) + ' mm, plunge ' + Math.round(job.ledger.plungeLen) + ' mm, ' + job.ledger.toolChanges + ' tool change(s))');
    L.push('G-CODE: ' + job.lines.length + ' lines, post ' + (job.validation.valid ? 'VALIDATED' : 'REJECTED — ' + job.validation.errors.join('; ')) + ' for the generic 3-axis VMC.');
    L.push('STOCK SIMULATION: ' + (job.sim.pass ? 'PASS' : 'FAIL') + ' — max deviation ' + job.sim.maxDevMm + ' mm vs tolerance ' + job.sim.toleranceMm + ' mm over ' + job.sim.cellsChecked + ' cells; material removed ' + job.sim.removedVolMm3.toLocaleString() + ' mm³.');
    L.push('COLLISION CHECK: ' + (job.collisions.length === 0 ? 'PASS — no tool/fixture clash' : 'FAIL — ' + job.collisions.length + ' clash(es): ' + job.collisions.map(function (c) { return c.kind + ' vs ' + c.fixture + ' at (' + c.x + ',' + c.y + ') in ' + c.op; }).join('; ')));
    L.push('');
    L.push('LIMITS (honest scope): 2.5D only — no 3D surfacing in this slice. No tabs on the profile cut: the part is freed on the finish pass, so hold it or add tabs in a later slice. No rest machining, no boring. Tool-library feeds/speeds exist for Alu 6082 only; other materials need Materials (gap 12) data.');
    return L.join('\n');
  }

  return {
    MACHINE: MACHINE, TOOLS: TOOLS, FEEDS: FEEDS,
    roundedRect: roundedRect, makeClipper: makeClipper,
    generateJob: generateJob, simulateStock: simulateStock,
    checkCollisions: checkCollisions, validatePost: validatePost,
    setupSheetText: setupSheetText, defaultFixtures: defaultFixtures,
    pointInPoly: pointInPoly, distToPoly: distToPoly
  };
});
