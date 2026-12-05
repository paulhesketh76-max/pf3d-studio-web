# PF3D Studio — module split (build/)

Step 0 + 1 of the module-split sprint (5 Dec 2026). The shipped v4.7
`index.html` (3,910,910 bytes, md5 `355fdb2e1b02b7cb23e57ce05e4c299c`,
commit 70fa2eb7) was cut into fragment files at existing `<script>` /
`<style>` boundaries only. No code was moved, renamed or reordered.

## Files

- `order.json` — THE load order. Single source of truth; mirrors today's
  document order exactly: 21 fragments (head, 12 inline script blocks,
  6 external scripts inside head, 1 JSON data block, 5 style blocks,
  body, tail). Each entry records the fragment file, its wrap type, the
  exact opening/closing tags, source line range, byte size, and any
  verbatim bytes that follow the close tag (one blank line after
  `css/app.css`, source line 498).
- `assemble.js` — Node, no dependencies. Pure concatenation of exact byte
  slices per `order.json`; writes a single self-contained `index.html`.
- `verify.js` — `node --check` per JS fragment, JSON check on the font
  data, byte/md5 compare against `baseline/`, marker greps (20
  `RENDER.<app>` assignments, all 21 APPS ids, `function render`,
  `openApp`, `logEvent`, `syncSnapshot`, `csStart`).
- `baseline/` — `md5.txt` (md5 + byte count of shipped v4.7). The full
  pristine baseline copy lives in the local working copy
  (`~/workspace/pf3d-studio/split/build/baseline/index.html`); it is not
  pushed, to avoid duplicating the 3.9 MB file already at the repo root.

## Proof (Step 1)

Assembled output is byte-identical to shipped v4.7:
`md5 355fdb2e1b02b7cb23e57ce05e4c299c`, 3,910,910 bytes, `verify.js` PASSED.

## Rules

- No `<!-- module: -->` marker comments yet — the design adds them only
  after this byte-identical proof, then re-baselines.
- `index.html` at the repo root is NOT changed by this step; GitHub Pages
  serves exactly what it served before.
- Concatenation order is load order and must be preserved exactly
  (render re-wrapping chain, B12 monkey-patches must load last,
  parse-time init).
- No behaviour change, no renames, no reordering, no ES modules, no bundler.

## Later steps

Steps 2–10 subdivide the whole-block fragments (`core/block05-…` etc.)
into the finer modules in `sprint/module-split-design.md`. Each step ends
with assemble → verify → push → live md5 check. If any step is not
byte-identical, stop and revert that step only.

Step 7 deviation (5 Dec 2026): vault+project stay merged in `src/core/block05-vault-project.js` and convert stays in `src/core/block06-repair-convert.js` instead of one file per app — same bytes, just fewer files.

Step 9–10 splits (5 Dec 2026): Design landed as three modules at original positions (`app-design.js` head, `app-design-ui.js`, `app-design-features.js`) and shell as two (`shell.js`, `shell-viewports.js`) — same split-files rule as Step 6, no reordering. app.css audit: 116 rules, only 3 mention an app id — it is shared suite chrome, so it stays whole.
