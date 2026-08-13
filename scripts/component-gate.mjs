/**
 * Stage 3 gate: prove each component emits the markup the original guide used.
 *
 * The expected strings below are lifted from thailand-guide.html, with the
 * content replaced by sentinels. Comparison collapses whitespace between tags —
 * indentation is not what the CSS selectors or the client scripts key on, so
 * byte equality would fail on formatting alone and tell us nothing.
 *
 * Run after `astro build`.
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = path.join(ROOT, 'dist', 'component-gate', 'index.html');

/** Collapse insignificant whitespace so indentation differences do not fail the gate. */
const normalise = (s) =>
  s
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();

const EXPECTED = {
  'price-single': '<span class="thb" data-b="12000"></span>',
  'price-range': '<span class="thb" data-b="1600-2600"></span>',

  'card-plain': '<div class="card">X</div>',
  'card-go': '<div class="card go"><h4>T <span class="ok">V</span></h4>X</div>',
  'card-warn': '<div class="card warn"><h4>T</h4>X</div>',
  'card-styled': '<div class="card" style="margin-top:18px"><h4>T</h4>X</div>',

  'call-plain': '<div class="call">X</div>',
  'call-risk': '<div class="call risk">📅 <b>B</b> X</div>',
  'call-tip': '<div class="call tip">X</div>',

  'fold-faq': '<details class="faq"><summary>S</summary><p>X</p></details>',
  'fold-plain': '<details><summary>S</summary>X</details>',
  'fold-open': '<details open><summary>S</summary>X</details>',

  table: '<div class="tw"><table><tr><td>X</td></tr></table></div>',
  grid2: '<div class="grid g2">X</div>',
  grid4: '<div class="grid g4">X</div>',

  day: '<div class="day"><div class="when">8–10 янв</div><div class="what"><h4>T</h4><p>X</p></div></div>',

  checklist:
    '<div class="cl-head"><h3 style="margin:0">За 4–5 месяцев · сентябрь 2026</h3>' +
    '<span class="cnt" data-cnt="p1"></span></div>' +
    '<div class="check" data-group="p1">' +
    '<label><input type="checkbox"><span>A</span></label>' +
    '<label><input type="checkbox"><span class="crit">B <b>C</b></span></label>' +
    '</div>',

  'checklist-crit':
    '<div class="cl-head"><h3 style="margin:0" class="crit">Не берём никогда</h3>' +
    '<span class="cnt" data-cnt="k3"></span></div>' +
    '<div class="check" data-group="k3">' +
    '<label><input type="checkbox"><span>A</span></label>' +
    '</div>',

  section:
    '<section id="budget" data-t="бюджет смета деньги">' +
    '<div class="eyebrow"><span class="n">03</span> Бюджет <span class="rule"></span> честная арифметика</div>' +
    'X</section>',
};

if (!existsSync(PAGE)) {
  console.error('[gate] dist/component-gate/index.html missing — run `astro build` first.');
  process.exit(1);
}

const html = await readFile(PAGE, 'utf8');
let failed = 0;

for (const [id, expected] of Object.entries(EXPECTED)) {
  // Grab the wrapper div's inner HTML by balancing nothing: each probe wrapper
  // is the only element with that id and its content ends at the next probe.
  const open = html.indexOf(`<div id="${id}">`);
  if (open === -1) {
    console.error(`[gate] FAIL ${id}: probe not found in page`);
    failed++;
    continue;
  }
  const start = open + `<div id="${id}">`.length;
  const nextProbe = html.indexOf('<div id="', start);
  const end = nextProbe === -1 ? html.indexOf('</body>', start) : nextProbe;
  const actual = normalise(html.slice(start, end).replace(/<\/div>\s*$/, ''));
  const want = normalise(expected);

  if (actual === want) {
    console.log(`[gate] ok   ${id}`);
  } else {
    failed++;
    console.error(`[gate] FAIL ${id}`);
    console.error(`         want: ${want}`);
    console.error(`         got:  ${actual}`);
  }
}

console.log(`\n[gate] ${Object.keys(EXPECTED).length - failed}/${Object.keys(EXPECTED).length} components match the original markup`);
process.exit(failed ? 1 : 0);
