// PF3D Studio — build/assemble.js
// Step 1 of the module split: pure concatenation of exact byte slices.
// Reads build/order.json (the single source of truth for load order) and
// writes a single self-contained index.html. No minification, no reordering,
// no transformation, no ES modules, no bundler.
//
// Usage: node build/assemble.js [output-path]
//   Default output: <split-root>/index.html  (the assembled file, for verify)
//   Markers: NOT added yet. The design says <!-- module: --> markers go in
//   only after the byte-identical proof passes, then re-baseline.
//
// Wrap types:
//   html      — verbatim (head/body/tail)
//   js        — <script>…</script> + "\n"            (one whole script block)
//   js-open   — <script> + content, no close         (first part of a split block)
//   js-part   — content only                          (middle part of a split block)
//   js-close  — content + </script> + "\n"           (last part of a split block)
//   js-data   — like js, for one-line data scripts (WASM b64)
//   json-data — like js, inside <script type="application/json" …>
//   css       — <style>…</style> + "\n"
// A script block split across js-open/js-part/js-close fragments still
// assembles to exactly one <script>…</script> pair, so a split step stays
// byte-identical to the baseline. (Step 2: B8 split into splash-data.js +
// block08 remainder.)
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const orderPath = path.join(root, 'build', 'order.json');
const outPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html');

const order = JSON.parse(fs.readFileSync(orderPath, 'utf8'));

const parts = [];
for (const e of order.fragments) {
  const file = path.join(root, e.file);
  const content = fs.readFileSync(file); // Buffer — exact bytes, no encoding loss
  if (e.wrap === 'html') {
    parts.push(content);
  } else if (e.wrap === 'js' || e.wrap === 'js-data' || e.wrap === 'json-data' || e.wrap === 'css') {
    parts.push(Buffer.from(e.open, 'utf8'));
    parts.push(content);
    parts.push(Buffer.from(e.close, 'utf8'));
    parts.push(Buffer.from('\n', 'utf8'));
    if (e.after) parts.push(Buffer.from(e.after, 'latin1'));
  } else if (e.wrap === 'js-open') {
    parts.push(Buffer.from(e.open, 'utf8'));
    parts.push(content);
  } else if (e.wrap === 'js-part') {
    parts.push(content);
  } else if (e.wrap === 'js-close') {
    parts.push(content);
    parts.push(Buffer.from(e.close, 'utf8'));
    parts.push(Buffer.from('\n', 'utf8'));
    if (e.after) parts.push(Buffer.from(e.after, 'latin1'));
  } else {
    throw new Error(`unknown wrap ${JSON.stringify(e.wrap)} for ${e.file}`);
  }
}

const out = Buffer.concat(parts);
fs.writeFileSync(outPath, out);
console.log(`assembled ${out.length} bytes -> ${outPath}`);
