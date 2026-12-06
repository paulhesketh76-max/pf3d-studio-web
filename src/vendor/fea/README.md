# PF3D Stress — FEA engines (src/vendor/fea/)

Real finite-element solver for PF3DStress (gap 4), integrated week 2 of the
sprint. Both engines ship as **separate `.wasm` modules**, lazy-loaded in a
Web Worker on first use, never inlined into `index.html` and never linked
into the app — the licence boundary. The app hands the solver an input deck
and reads result files back.

## Engines

| Engine | Version | Build | Size | md5 |
|---|---|---|---|---|
| CalculiX (`ccx.js` / `ccx.wasm`) | 2.22 | Rebuilt from source for wasm32 by the FEA spike (Virtastic recipe, Emscripten 6.0.9; SPOOLES 2.2, ARPACK-NG 3.9.1, LAPACK 3.12.0, f2c), single-threaded, serial SPOOLES | 4,737,439 B | `c329880bc09dca53fbf781b66ebbff7c` |
| Gmsh (`gmsh.js` / `gmsh.wasm`) | 4.15.2 | PF3D-specific build, single-threaded, no OCCT (built-in `geo` kernel only). See `gmsh-build/` in the integration working tree | 8,778,569 B | `6eac00263db0bbee0ef6669458f2193c` |

Full spike report (benchmarks, pins, reproduction proof):
`~/workspace/pf3d-studio/sprint/engines/fea/FEA-SPIKE-REPORT.md`.

## Licence — READ BEFORE SHIPPING

**CalculiX 2.22: GPL-2.0-or-later. Gmsh: GPL-2.0-or-later.** SPOOLES,
ARPACK-NG, LAPACK/BLAS, f2c/libf2c are permissive (BSD/MIT-style) and do not
drive the decision. Whether copyleft code ships in a closed commercial
product needs **Paul's legal decision** (sprint gap 4, open item, week 5
latest). This integration ships nothing and makes no assumption. If the
decision is "no GPL in the product", the fallback is a from-scratch or
permissively-licensed solver (a major scope change).

## Gmsh integration findings (measured, 6 Dec 2026)

- An STL merge creates only a discrete **surface** — `Mesh 3` on its own
  fills nothing (12 surface tris in, 12 out, no volume elements). The volume
  must be declared explicitly (`Surface Loop(1) = {1}; Volume(1) = {1};`)
  before meshing. Proven in `harness/debug-gmsh.js` (variants A–D fail,
  E/F succeed).
- **C3D10 node order differs between Gmsh and CalculiX**: Gmsh type-11
  mid-edge nodes 9/10 sit on edges 3-4/2-4; CalculiX C3D10 expects 2-4/3-4
  (verified against node coordinates in `harness/box-E.msh`). The converter
  swaps them; without the swap CalculiX dies with exit 201. With the swap,
  a 2,666-tet box solves with tip −0.16% vs theory and element volumes
  summing to exactly the box volume.
- Gmsh **preserves the input STL triangulation** for the surface and fills
  the interior to match it — a 12-triangle box yields 6 tets (tip −29%,
  far too stiff in bending). Result quality on the part path follows the
  uploaded surface density; the UI and the report say so.
- Gmsh glue contains **zero** `SharedArrayBuffer` / `pthread` references —
  single-threaded, no COOP/COEP needed.

## Verified behaviour (spike, 6 Dec 2026 — reproduced by the harness here)

- Cantilever beam vs Euler–Bernoulli at 20,480 C3D8: tip deflection **−0.69%**,
  mid-span surface stress **+0.42%**. Single-cube uniaxial tension:
  displacement error **0.000005%**. Virtastic's 4 validation decks
  (elastic, modal, plastic, thermal) all rc=0 with `.dat` md5s matching
  published.
- Solve 15–23 s single-threaded at 20,480 elements (this box, unloaded);
  module load ~0.4 s. Solve on demand, not live.
- **C3D20/C3D20R is BROKEN** in this CalculiX build: valid 20-node decks
  (including CalculiX's own official `C3D20.inp`) die silently with exit
  201. Ship on **C3D8/C3D10 only**. Never offer C3D20.
- **Raw max stress is NOT a valid theory metric**: max σ_xx at the clamped
  face grows +30% with refinement (the fully fixed face blocks Poisson
  contraction — a genuine 3D effect beam theory does not model). The
  legitimate metric is the **mid-span extrapolated surface stress**.
- Serial is the right config (threaded measured slower). Single-threaded
  WASM only — GitHub Pages cannot set COOP/COEP.
- ccx is one-shot: a **fresh module instance per solve** (global state is
  not resettable). `.inp` data lines wrap at ≤16 entries (the 132-char
  line limit silently truncates longer lines → exit 201).

## Files

- `ccx.js`, `ccx.wasm` — CalculiX module (Emscripten MODULARIZE, UMD global
  `CcxModule`; `fcweb_ccx_run(jobname)` entry point).
- `gmsh.js`, `gmsh.wasm` — Gmsh module (MODULARIZE, global `GmshModule`;
  `pf3d_gmsh_run(geoPath, verbosity)` runs a `.geo` script from the FS,
  `pf3d_gmsh_version()` probes the version). Absent until the PF3D Gmsh
  build lands; the worker runs without it (beam path only).
- `fea-worker.js` — the worker: engine loading, deck builders (structured
  C3D8 beam; Gmsh `.msh` v2 → `.inp` for C3D4/C3D10), `.dat` parsing,
  post-processing (von Mises, strain-energy densities, compliance), and
  the message protocol. Classic worker, `importScripts` — no modules, no
  COOP/COEP, no SharedArrayBuffer.
- `README.md` — this file.

## Worker protocol / gap-9 (Optimise SIMP) interface

Main thread exposes `window.FEA_ENGINE`:

- `ready()` → Promise (engines loaded)
- `solveBeam(params)` → Promise&lt;result&gt; — structured C3D8 cantilever
- `solvePart(job)` → Promise&lt;result&gt; — Gmsh-mesh the STL, convert, solve
- `solveDeck(deck, meta)` → Promise&lt;result&gt; — generic `.inp` + meta
  (meta: `{yieldMPa, tipNodes[], elements: [[el, {type, nodes}]], coords:
  [[id, [x,y,z]]], beam?}`)

Every result carries:

- `displacements` — per node `{node, ux, uy, uz, mag}`
- `elementStresses` — per element `{el, maxVonMises}`
- `elementEnergies` — per element `{el, density, volume, energy}` —
  strain-energy density from the solver's own stress+strain output
  (0.5·σ:ε per integration point, tensor shear strains), NOT re-derived
  in JS from displacements
- `compliance` — `2 * Σ element energies = f·u`, plus `strainEnergy`,
  `maxVonMises`, `maxDisp`, `tipDeflection`, `minSafetyFactor`,
  `tSolveMs`, `tLoadMs`, and (beam path) `theory`, `tipErrPct`,
  `midSpanErrPct`, `midSpan`

The SIMP optimiser is a **later job** — this is the interface it builds
on, not the optimiser. A full SIMP loop is dozens–hundreds of solves at
~1–20 s each in WASM; the optimiser needs a coarse-mesh + iteration-budget
design, and that budget must be stated to the user.

## "Certified" wording discipline (brief §12)

No result anywhere in PF3DStress is labelled "certified" unless its
verification evidence is attached. Every result carries solver + version,
element type + mesh size, the benchmark and measured error, convergence
evidence, and assumptions/limitations — in the UI and in the downloadable
report. The word "certified" does not appear in the app.
