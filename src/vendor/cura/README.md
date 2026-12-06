# CuraEngine — Print slicing engine (gap 1)

Pinned engine for PF3DPrint's real slicing: **cura-wasm@1.5.2**
(CuraEngine 4.6.1-era; upstream archived 15 Jun 2023). Proven by the
6 Dec 2026 spike (`~/workspace/pf3d-studio/sprint/engines/slicer/`):
real STLs → genuine G-code (cube 9,335 lines / 100 layers, plate 72,864 /
50, bracket 85,427 / 110; bore genuinely hollow at every height; supports
generate).

## Files

| File | Bytes | What |
|---|---|---|
| `CuraEngine.wasm` | 1,256,107 | The engine. Raw `.wasm`, vendored separately — NOT the 4,288,933-byte base64 npm bundle. md5 `e01dbe61d0010721dd319cf7f49c1b9d`. |
| `cura-engine.js` | ~89 KB | Emscripten JS loader from cura-wasm 1.5.2, with the embedded base64 wasm replaced by `wasmBinaryFile="CuraEngine.wasm"` and the `export default` line removed (classic Worker loads it via `importScripts`). |
| `cura-worker.js` | ~5 KB | PF3D's slice worker: writes the four definition files, runs one slice, posts progress / metadata / G-code back. |
| `fdmprinter.def.json` | 439,067 | Cura base printer definition (Ultimaker `fdmprinter`, setting_version 16). The worker writes it plus the per-printer `printer.def.json` the main thread generates from the printer database. |
| `fdmextruder.def.json` | 11,109 | Cura base extruder definition. The worker writes it plus the per-printer `extruder-0.def.json`. |
| `LICENSE-cura-wasm.txt` | — | Upstream licence file: wrapper MIT, Cura definitions LGPL-3.0, **CuraEngine AGPL-3.0-or-later**. |

## Licence boundary (needs Paul's legal decision before shipping)

CuraEngine is AGPL-3.0. The mitigation is structural: the engine ships as
a separate, replaceable `.wasm` file, lazy-loaded in its own Web Worker,
never inlined into the app bundle — the same boundary the sprint plan
records for the GPL engines. Do not inline it.

## Quirks the integration honours (all evidenced in the spike)

- **One slice per worker.** The second `slice()` on the same module
  instance always fails with an FS error. The main thread creates a fresh
  worker per slice and terminates it afterwards (~0.8 s init each).
- **File header is placeholders** (`;TIME:6666`, `;Filament used: 0m`).
  Real time/filament come from the metadata callback only.
- **Override scoping is strict and silent.** Machine/global settings take
  effect only as unscoped `-s`; extruder settings (`material_*`) only with
  scope `e0`. A scoped `layer_height` is silently ignored.
- **`machine_center_is_zero=false`** for real profiles (model centred on
  the bed); `machine_heated_bed=true` is required before any bed
  temperature is emitted at all.
- **Nested meshes carve, not fill.** Only real solid geometry is exported
  for slicing; the Mesh validity gate (gap 7) runs before every slice.

## Limits

- **FDM only.** CuraEngine cannot produce resin/MSLA output — the 65 resin
  printers in the database need a separate solution; Print refuses resin
  slicing with that reason shown, it does not fake it.
- No Arachne (variable line width), no Cura 5.x improvements.
- Painted infill/wall zones are honoured only as volume-weighted effective
  global settings in the toolpath; per-region densities in the G-code are
  an open item (raw `command:` string, unproven).
- Single-threaded WASM (no pthreads) — compatible with GitHub Pages
  (no COOP/COEP headers).
