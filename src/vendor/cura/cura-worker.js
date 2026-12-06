/* PF3D Studio — CuraEngine slice worker (gap 1, Print)
   Classic Web Worker (no modules: the Emscripten loader is a classic
   script). ONE slice per worker instance — CuraEngine 4.6.1-era (cura-wasm
   1.5.2) fails its second slice() in the same module instance with an FS
   error (spike quirk Q1, reproduced 3x), so the main thread creates a fresh
   worker per slice and terminates it afterwards. Cancellation is by
   termination: the worker is blocked inside callMain() while slicing and
   cannot receive a message, so there is no graceful-cancel path.
   Protocol (postMessage in, postMessage out):
     in:  {type:'slice', stl:ArrayBuffer, printerDef:string, extruderDef:string,
           overrides:[{key,value,scope?}], verbose?:boolean}
     out: {type:'status', text}            phase changes (loading / slicing)
          {type:'progress', value:0..1}    from the engine progress callback
          {type:'done', gcode:ArrayBuffer, metadata:{flavor,printTime,
            material1Usage,material2Usage,nozzleSize,filamentUsage}}
          {type:'error', message}
   The G-code FILE header carries placeholders (;TIME:6666, ;Filament used:
   0m, INT_MAX bounds — spike quirk Q2). The real values arrive via the
   metadata callback and are the only ones the main thread uses.
   Licence: CuraEngine is AGPL-3.0 (see README.md in this directory). The
   engine is a separate, replaceable .wasm module, lazy-loaded here in its
   own worker; it is never inlined into the app bundle. */
importScripts('cura-engine.js');

var engine = null;

function post(type, extra) {
  var msg = { type: type };
  if (extra) for (var k in extra) msg[k] = extra[k];
  postMessage(msg);
}

function buildArgs(overrides, verbose) {
  var args = ['slice'];
  if (verbose) args.push('-v');
  args.push('-j', 'definitions/printer.def.json', '-o', 'Model.gcode');
  if (overrides) for (var i = 0; i < overrides.length; i++) {
    var o = overrides[i];
    if (o.scope) { args.push('-' + o.scope, '-s', o.key + '=' + o.value); }
    else { args.push('-s', o.key + '=' + o.value); }
  }
  args.push('-l', 'Model.stl');
  return args;
}

async function slice(job) {
  post('status', { text: 'Loading slicing engine…' });
  var config = { noInitialRun: true, print: function () {}, printErr: function () {} };
  if (job.verbose) { config.print = undefined; config.printErr = undefined; }
  engine = await CuraEngine(config);

  /* Definitions: the two base files ship in this directory and are fetched
     by the worker; the two per-printer files arrive in the slice message
     (generated on the main thread from the printer database row). This is
     exactly the four-file layout the spike harness proved: the engine's
     -j printer.def.json plus its fdmextruder train (extruder-0). */
  var basePrinter = await fetch('fdmprinter.def.json').then(function (r) { return r.text(); });
  var baseExtruder = await fetch('fdmextruder.def.json').then(function (r) { return r.text(); });
  engine.FS.mkdir('/definitions');
  engine.FS.writeFile('/definitions/fdmprinter.def.json', basePrinter);
  engine.FS.writeFile('/definitions/fdmextruder.def.json', baseExtruder);
  engine.FS.writeFile('/definitions/printer.def.json', job.printerDef);
  engine.FS.writeFile('/definitions/extruder-0.def.json', job.extruderDef);

  engine.FS.writeFile('Model.stl', new Uint8Array(job.stl));

  var metadata = null;
  var lastProgress = -1;
  self['cura-wasm-progress-callback'] = function (p) {
    p = Math.round(100 * p) / 100;
    if (p !== lastProgress) { lastProgress = p; post('progress', { value: p }); }
  };
  self['cura-wasm-metadata-callback'] = function (flavor, printTime, material1Usage, material2Usage, nozzleSize, filamentUsage) {
    metadata = { flavor: flavor, printTime: printTime, material1Usage: material1Usage,
      material2Usage: material2Usage, nozzleSize: nozzleSize, filamentUsage: filamentUsage };
  };

  post('status', { text: 'Slicing…' });
  var args = buildArgs(job.overrides, job.verbose);
  if (job.verbose) post('status', { text: 'Slicing: ' + args.join(' ') });
  engine.callMain(args);

  delete self['cura-wasm-progress-callback'];
  delete self['cura-wasm-metadata-callback'];

  var gcode;
  try {
    gcode = engine.FS.readFile('Model.gcode').buffer;
  } catch (e) {
    throw new Error('CuraEngine finished without writing Model.gcode (' + (e && e.message ? e.message : e) + ')');
  }
  try { engine.FS.unlink('Model.stl'); } catch (e) {}
  try { engine.FS.unlink('Model.gcode'); } catch (e) {}
  if (!metadata) throw new Error('CuraEngine finished but the metadata callback never fired');
  post('done', { gcode: gcode, metadata: metadata });
}

onmessage = function (ev) {
  var job = ev.data || {};
  if (job.type !== 'slice') return;
  slice(job).catch(function (e) {
    post('error', { message: (e && e.message) ? e.message : String(e) });
  });
};
