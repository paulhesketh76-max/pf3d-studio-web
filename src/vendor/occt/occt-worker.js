// PF3D Studio — OCCT exact-shape kernel worker (module worker, single-threaded).
// libcascade 3.0.2 (OCCT 8.0.1), raw libcascade, no wrappers. Licence:
// LGPL-2.1-only WITH Open-CASCADE-Exception-1.0.
//
// Delivery: the 42,691,285 B opencascade_single.wasm is rejected by the GitHub
// Contents API as one file (HTTP 422), so it ships as 11 ~4 MB chunks under
// chunks/ (see occt-delivery-blocker.md). This worker fetches the chunks in
// order from the same origin (no CORS issue), checks each chunk's byte length,
// concatenates them into one ArrayBuffer and instantiates the module with
// wasmBinary — no .wasm URL is ever fetched, so no COOP/COEP headers are
// needed (single-threaded build, no SharedArrayBuffer).
//
// Protocol (main thread <-> worker):
//   -> {type:'init'}        fetch chunks + instantiate
//   <- {type:'progress', fetched, total}
//   <- {type:'ready', wasmBytes, fetchMs, loadMs}
//   -> {type:'demo'}        box 10x20x30, fuse with offset box, cut cylinder
//   <- {type:'demo-result', box, fused, cut}  (volume/faces/edges/valid each)
//   -> {type:'step-export'} STEP-export the last demo cut solid (exact B-rep)
//   <- {type:'step', text, bytes}
//   -> {type:'step-import', text}  re-import STEP text, measure the solid
//   <- {type:'import-result', volume, faces, edges, valid}
//   <- {type:'error', op, error}
import { createInstance } from './init.single.js';

var CHUNKS = [
  { name: 'chunk-00', bytes: 4000000 },
  { name: 'chunk-01', bytes: 4000000 },
  { name: 'chunk-02', bytes: 4000000 },
  { name: 'chunk-03', bytes: 4000000 },
  { name: 'chunk-04', bytes: 4000000 },
  { name: 'chunk-05', bytes: 4000000 },
  { name: 'chunk-06', bytes: 4000000 },
  { name: 'chunk-07', bytes: 4000000 },
  { name: 'chunk-08', bytes: 4000000 },
  { name: 'chunk-09', bytes: 4000000 },
  { name: 'chunk-10', bytes: 2691285 }
];
var EXPECTED_WASM_BYTES = 42691285;
var EXPECTED_WASM_MD5 = 'f6cfaa09cccece338d98b3b22f650303';

var oc = null;
var cutShape = null;

function volumeOf(shape) { var p = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(shape, p); return p.Mass(); }
function countOf(shape, kind) { var n = 0; var ex = new oc.TopExp_Explorer(shape, kind); while (ex.More()) { n++; ex.Next(); } return n; }
function isValid(shape) { return new oc.BRepCheck_Analyzer(shape).IsValid(); }
function describe(shape) {
  return {
    volume: +volumeOf(shape).toFixed(2),
    faces: countOf(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE),
    edges: countOf(shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE),
    valid: isValid(shape)
  };
}

self.onmessage = async function (e) {
  var msg = e.data || {};
  try {
    if (msg.type === 'init') {
      var t0 = performance.now();
      // Fetch all chunks in parallel (independent files; order restored by
      // index on concat). Sequential fetch measured 22 s for the full set
      // from this VM; parallel fetch over HTTP/2 is far faster on a phone.
      var fetched = 0;
      var parts = await Promise.all(CHUNKS.map(async function (c) {
        var r = await fetch('chunks/' + c.name);
        if (!r.ok) throw new Error('chunk ' + c.name + ' HTTP ' + r.status);
        var buf = await r.arrayBuffer();
        if (buf.byteLength !== c.bytes) throw new Error('chunk ' + c.name + ' size ' + buf.byteLength + ' != expected ' + c.bytes);
        fetched += buf.byteLength;
        self.postMessage({ type: 'progress', fetched: fetched, total: EXPECTED_WASM_BYTES });
        return new Uint8Array(buf);
      }));
      if (fetched !== EXPECTED_WASM_BYTES) throw new Error('reassembled wasm ' + fetched + ' bytes != expected ' + EXPECTED_WASM_BYTES);
      var wasm = new Uint8Array(EXPECTED_WASM_BYTES);
      var off = 0;
      for (var j = 0; j < parts.length; j++) { wasm.set(parts[j], off); off += parts[j].length; }
      var tFetch = performance.now();
      oc = await createInstance({ wasmBinary: wasm.buffer });
      var tLoad = performance.now();
      self.postMessage({ type: 'ready', wasmBytes: EXPECTED_WASM_BYTES, wasmMd5: EXPECTED_WASM_MD5, fetchMs: Math.round(tFetch - t0), loadMs: Math.round(tLoad - t0) });
    } else if (msg.type === 'demo') {
      if (!oc) throw new Error('kernel not loaded — send init first');
      var t1 = performance.now();
      var box = new oc.BRepPrimAPI_MakeBox(10, 20, 30).Shape();
      var boxDesc = describe(box);
      var b2 = new oc.BRepPrimAPI_MakeBox(new oc.gp_Pnt(5, 0, 0), 10, 20, 30).Shape();
      var fused = new oc.BRepAlgoAPI_Fuse(box, b2).Shape();
      var fusedDesc = describe(fused);
      var cyl = new oc.BRepPrimAPI_MakeCylinder(new oc.gp_Ax2(new oc.gp_Pnt(7.5, 10, -5), new oc.gp_Dir(0, 0, 1)), 5, 40).Shape();
      cutShape = new oc.BRepAlgoAPI_Cut(fused, cyl).Shape();
      var cutDesc = describe(cutShape);
      self.postMessage({ type: 'demo-result', box: boxDesc, fused: fusedDesc, cut: cutDesc, ms: Math.round(performance.now() - t1) });
    } else if (msg.type === 'step-export') {
      if (!oc || !cutShape) throw new Error('no demo solid to export — run the demo first');
      var w = new oc.STEPControl_Writer();
      w.Transfer(cutShape, oc.STEPControl_StepModelType.STEPControl_AsIs);
      var st = w.Write('/kernel-cut.step');
      if (st !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) throw new Error('STEP write status ' + st);
      var bytes = oc.FS.readFile('/kernel-cut.step');
      var text = new TextDecoder().decode(bytes);
      if (!/CYLINDRICAL_SURFACE/.test(text) || !/ADVANCED_FACE/.test(text)) throw new Error('STEP export is not exact B-rep (no cylindrical surface / advanced face)');
      self.postMessage({ type: 'step', text: text, bytes: bytes.length });
    } else if (msg.type === 'step-import') {
      if (!oc) throw new Error('kernel not loaded — send init first');
      if (typeof msg.text !== 'string' || !msg.text.length) throw new Error('no STEP text supplied');
      oc.FS.writeFile('/import.step', new TextEncoder().encode(msg.text));
      var rdr = new oc.STEPControl_Reader();
      if (rdr.ReadFile('/import.step') !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) throw new Error('STEP read failed');
      rdr.TransferRoots();
      var s = rdr.OneShape();
      var desc = describe(s);
      self.postMessage({ type: 'import-result', volume: desc.volume, faces: desc.faces, edges: desc.edges, valid: desc.valid });
    } else {
      throw new Error('unknown message type ' + msg.type);
    }
  } catch (err) {
    self.postMessage({ type: 'error', op: msg.type, error: String(err && err.message ? err.message : err) });
  }
};
