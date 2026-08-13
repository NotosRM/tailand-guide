/**
 * Stage 4/6 gate: prove the migrated build says exactly what the original says.
 *
 * A plain text diff is not enough. The numbers readers care about live in
 * attributes — every price is an empty <span data-b="12000"> that the rate
 * script fills at runtime — so a dropped price would be invisible to a text
 * comparison. Search relies on data-t, anchors rely on section ids, and the
 * checklist storage keys are positional. All of that is compared too.
 *
 * Usage: node scripts/text-diff.mjs
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The pre-migration monolith, frozen. It cannot be the built file's own path:
 * the build now writes thailand-guide.html, and comparing that against itself
 * would pass unconditionally.
 *
 * This gate has a defined lifetime. It proves the migration changed form and
 * not content. The first deliberate edit to a section will make it fail, and at
 * that point it has done its job — refresh the baseline or retire the gate,
 * but do not weaken it to keep it green.
 */
const ORIGINAL = path.join(ROOT, 'legacy', 'thailand-guide.html');
const BUILT = path.join(ROOT, 'thailand-guide.html');

for (const file of [ORIGINAL, BUILT]) {
  if (!existsSync(file)) {
    console.error(`[diff] missing ${path.relative(ROOT, file)} — run \`npm run build\` first.`);
    process.exit(1);
  }
}

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

function words(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e] ?? e)
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Attribute checks must run on markup only. The original's inline script builds
 * selectors from strings like `.cnt[data-cnt="` + group + `"]`, which a naive
 * scan counts as a real attribute.
 */
const markup = (html) =>
  html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');

const all = (html, re) => [...html.matchAll(re)].map((m) => m[1]);

/** Checklist state keys are `group:index`, so both the group and its size matter. */
function checkboxGroups(html) {
  const out = {};
  for (const m of html.matchAll(/<div class="check" data-group="([^"]+)">([\s\S]*?)<\/div>/g)) {
    out[m[1]] = (m[2].match(/<input type="checkbox"/g) ?? []).length;
  }
  return out;
}

const original = await readFile(ORIGINAL, 'utf8');
const built = await readFile(BUILT, 'utf8');
const originalMarkup = markup(original);
const builtMarkup = markup(built);

let failed = 0;

// --- prose ------------------------------------------------------------------
const a = words(original);
const b = words(built);
if (a.length === b.length && a.every((w, i) => w === b[i])) {
  console.log(`[diff] ok   text — ${a.length} words identical`);
} else {
  failed++;
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  console.error(`[diff] FAIL text — ${a.length} words in original, ${b.length} in build`);
  console.error(`         first divergence at word ${i}`);
  console.error(`         before:   ...${a.slice(Math.max(0, i - 12), i).join(' ')}`);
  console.error(`         original: ${a.slice(i, i + 14).join(' ')}`);
  console.error(`         build:    ${b.slice(i, i + 14).join(' ')}`);
}

// --- attribute-borne content ------------------------------------------------
const CHECKS = [
  ['prices (data-b)', /\bdata-b="([^"]+)"/g],
  ['search tags (data-t)', /\bdata-t="([^"]+)"/g],
  ['section ids', /<section\b[^>]*\bid="([^"]+)"/g],
  ['links (href)', /\bhref="([^"]+)"/g],
  ['checklist counters', /\bdata-cnt="([^"]+)"/g],
];

for (const [label, re] of CHECKS) {
  const x = all(originalMarkup, re);
  const y = all(builtMarkup, re);
  if (x.length === y.length && x.every((v, i) => v === y[i])) {
    console.log(`[diff] ok   ${label} — ${x.length} identical`);
    continue;
  }
  failed++;
  console.error(`[diff] FAIL ${label} — ${x.length} in original, ${y.length} in build`);
  const missing = x.filter((v) => !y.includes(v)).slice(0, 8);
  const extra = y.filter((v) => !x.includes(v)).slice(0, 8);
  if (missing.length) console.error(`         missing: ${missing.join(', ')}`);
  if (extra.length) console.error(`         extra:   ${extra.join(', ')}`);
}

// --- checklist groups -------------------------------------------------------
const ga = checkboxGroups(originalMarkup);
const gb = checkboxGroups(builtMarkup);
const groups = [...new Set([...Object.keys(ga), ...Object.keys(gb)])];
const badGroups = groups.filter((g) => ga[g] !== gb[g]);
if (!badGroups.length) {
  console.log(`[diff] ok   checklist groups — ${groups.length} groups, sizes match`);
} else {
  failed++;
  console.error('[diff] FAIL checklist groups — reordering or resizing resets saved ticks');
  for (const g of badGroups) console.error(`         ${g}: original ${ga[g] ?? 'absent'}, build ${gb[g] ?? 'absent'}`);
}

console.log(
  failed
    ? `\n[diff] ${failed} check(s) failed`
    : '\n[diff] build is content-identical to the original'
);
process.exit(failed ? 1 : 0);
