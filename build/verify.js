// PF3D Studio — build/verify.js
// Runs after every assembly. Checks:
//   (1) node --check on every js / js-data fragment (classic-script semantics;
//       no import/export allowed); JSON.parse on the font JSON fragment.
//   (2) byte + md5 compare of the assembled output against build/baseline/.
//       At Step 1 the output MUST be byte-identical to shipped v4.7.
//   (3) marker greps: every RENDER.<app> assignment, all 21 APPS ids,
//       function render, openApp, logEvent, syncSnapshot, csStart.
//   (4) headless smoke list: NOT runnable from here (no live browser in this
//       environment) — the live md5 check after push stays the final gate.
//
// Usage: node build/verify.js [assembled-path]
//   Default assembled path: <split-root>/index.html
// Exit 0 only when every check passes.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const os = require('os');

const root = path.resolve(__dirname, '..');
const assembledPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html');
const order = JSON.parse(fs.readFileSync(path.join(root, 'build', 'order.json'), 'utf8'));
const baselinePath = path.join(root, 'build', 'baseline', 'index.html');

const failures = [];
const notes = [];
function fail(msg) { failures.push(msg); console.error('FAIL: ' + msg); }
function ok(msg) { console.log('ok: ' + msg); }

// (1) syntax checks
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf3d-verify-'));
let jsChecked = 0;
try {
  for (const e of order.fragments) {
    const file = path.join(root, e.file);
    if (e.wrap === 'js' || e.wrap === 'js-data' || e.wrap === 'js-open' || e.wrap === 'js-part' || e.wrap === 'js-close') {
      // node --check needs a .js file; the .b64 data file is checked as JS too
      jsChecked++;
      const tmp = path.join(tmpDir, path.basename(e.file).replace(/[^A-Za-z0-9._-]/g, '_') + '.js');
      fs.copyFileSync(file, tmp);
      try {
        execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
      } catch (err) {
        fail(`node --check failed for ${e.file}: ${(err.stderr || err.stdout || err).toString().trim().slice(0, 500)}`);
      }
    } else if (e.wrap === 'json-data') {
      try {
        JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (err) {
        fail(`JSON.parse failed for ${e.file}: ${err.message}`);
      }
    }
  }
  if (!failures.length) ok(`node --check passed on all ${jsChecked} js/js-data fragments; JSON valid`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// (2) byte + md5 compare vs baseline
const assembled = fs.readFileSync(assembledPath);
const baseline = fs.readFileSync(baselinePath);
const md5a = crypto.createHash('md5').update(assembled).digest('hex');
const md5b = crypto.createHash('md5').update(baseline).digest('hex');
console.log(`assembled: ${assembled.length} bytes md5 ${md5a}`);
console.log(`baseline : ${baseline.length} bytes md5 ${md5b}`);
if (!assembled.equals(baseline)) {
  fail(`assembled output is NOT byte-identical to baseline (${assembled.length} vs ${baseline.length} bytes, md5 ${md5a} vs ${md5b})`);
  // locate first differing byte to help fix the assembler
  const n = Math.min(assembled.length, baseline.length);
  for (let i = 0; i < n; i++) {
    if (assembled[i] !== baseline[i]) {
      console.error(`first diff at byte ${i}: assembled ${JSON.stringify(assembled.slice(Math.max(0, i - 60), i + 60).toString('latin1'))}`);
      console.error(`                        baseline  ${JSON.stringify(baseline.slice(Math.max(0, i - 60), i + 60).toString('latin1'))}`);
      break;
    }
  }
} else {
  ok(`byte-identical to baseline (md5 ${md5a})`);
}

// (3) marker greps on the assembled output
const text = assembled.toString('latin1');

const expectedRender = ['platform', 'vault', 'project', 'materials', 'control',
  'reverse', 'split', 'mesh', 'repair', 'convert',
  'print', 'cnc', 'manufacture', 'mold', 'texture',
  'generate', 'optimise', 'stress', 'inspect', 'design'];
for (const app of expectedRender) {
  if (!new RegExp(`RENDER\\.${app}\\s*=`).test(text)) fail(`missing RENDER.${app} assignment`);
}
ok(`all ${expectedRender.length} RENDER.<app> assignments present`);

const appIds = ['studio', 'design', 'generate', 'materials', 'mold', 'print',
  'manufacture', 'project', 'convert', 'cnc', 'optimise', 'repair', 'reverse',
  'split', 'texture', 'mesh', 'inspect', 'vault', 'platform', 'stress', 'control'];
for (const id of appIds) {
  if (!text.includes(`id:'${id}'`)) fail(`missing APPS id '${id}'`);
}
ok(`all ${appIds.length} APPS ids present`);

for (const marker of ['function render', 'openApp', 'logEvent', 'syncSnapshot', 'csStart']) {
  if (!text.includes(marker)) fail(`missing marker: ${marker}`);
}
ok('markers present: function render, openApp, logEvent, syncSnapshot, csStart');

// order.json sanity: fragment bytes on disk match the recorded sizes
for (const e of order.fragments) {
  const actual = fs.statSync(path.join(root, e.file)).size;
  if (actual !== e.bytes) fail(`size mismatch ${e.file}: order.json says ${e.bytes}, disk has ${actual}`);
}
ok('order.json fragment sizes match disk');

if (failures.length) {
  console.error(`\nVERIFY FAILED: ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nVERIFY PASSED');
