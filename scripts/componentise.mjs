/**
 * Rewrites the raw markup in src/sections into component usage.
 *
 * Deliberately conservative: every transform matches an exact shape, and
 * anything that does not match is left untouched and reported. The codemod
 * never guessed — the content diff that ran alongside the migration was the
 * proof that it changed form and not content, and it could only prove that
 * because the tool refused to improvise. That gate has since been retired;
 * see docs/MIGRATION-PLAN.md.
 *
 * Usage: node scripts/componentise.mjs [--dry]
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SECTIONS = path.join(ROOT, 'src', 'sections');
const dry = process.argv.includes('--dry');

const skipped = [];

/**
 * Find the close tag matching the element that starts at `from`.
 * Returns the index range of the closing tag, or null if unbalanced.
 */
function findClose(src, from, tag) {
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  re.lastIndex = from;
  let depth = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m[0][1] === '/') {
      depth--;
      if (depth === 0) return { start: m.index, end: re.lastIndex };
    } else {
      depth++;
    }
  }
  return null;
}

/**
 * Replace every element whose opening tag matches `open` with a component.
 * `build(attrs, body)` returns the replacement, or null to leave it alone.
 */
function rewrite(src, tag, open, build, label) {
  let out = src;
  let cursor = 0;
  for (;;) {
    open.lastIndex = cursor;
    const m = open.exec(out);
    if (!m) return out;

    const close = findClose(out, m.index, tag);
    if (!close) {
      skipped.push(`${label}: unbalanced <${tag}> at offset ${m.index}`);
      cursor = m.index + m[0].length;
      continue;
    }

    const body = out.slice(m.index + m[0].length, close.start);
    const replacement = build(m, body);
    if (replacement === null) {
      skipped.push(`${label}: unexpected shape at offset ${m.index}`);
      cursor = m.index + m[0].length;
      continue;
    }

    out = out.slice(0, m.index) + replacement + out.slice(close.end);
    cursor = m.index + 1;
  }
}

/** Split a card or day body into its leading <h4> title and the rest. */
function splitHeading(body) {
  const m = /^<h4>([\s\S]*?)<\/h4>/.exec(body);
  return m ? { title: m[1], rest: body.slice(m[0].length) } : null;
}

const used = new Set();
const mark = (name) => used.add(name);

function transform(source, file) {
  let s = source;

  // --- Section: the file-level wrapper plus its eyebrow -------------------
  s = s.replace(
    /^<section id="([^"]+)" data-t="([^"]+)">\s*<div class="eyebrow"><span class="n">([^<]+)<\/span> ([^<]+?) <span class="rule"><\/span> ([^<]*)<\/div>/,
    (_all, id, tags, n, label, tail) => {
      mark('Section');
      return `<Section id="${id}" n="${n}" label="${label}" tail="${tail}" tags="${tags}">`;
    }
  );
  if (used.has('Section') && s.startsWith('<Section ')) {
    s = s.replace(/<\/section>\s*$/, '</Section>\n');
  }

  // --- Grid ---------------------------------------------------------------
  s = rewrite(
    s,
    'div',
    /<div class="grid g([234])">/g,
    (m, body) => {
      mark('Grid');
      return `<Grid cols={${m[1]}}>${body}</Grid>`;
    },
    `${file} Grid`
  );

  // --- Card ---------------------------------------------------------------
  s = rewrite(
    s,
    'div',
    /<div class="card(?: (go|warn))?"(?: style="([^"]*)")?>/g,
    (m, body) => {
      const split = splitHeading(body);
      if (!split) return null;
      mark('Card');
      const variant = m[1] ? ` variant="${m[1]}"` : '';
      const style = m[2] ? ` style="${m[2]}"` : '';
      return `<Card${variant}${style}><Fragment slot="title">${split.title}</Fragment>${split.rest}</Card>`;
    },
    `${file} Card`
  );

  // --- Call ---------------------------------------------------------------
  s = rewrite(
    s,
    'div',
    /<div class="call(?: (risk|tip))?">/g,
    (m, body) => {
      mark('Call');
      const variant = m[1] ? ` variant="${m[1]}"` : '';
      return `<Call${variant}>${body}</Call>`;
    },
    `${file} Call`
  );

  // --- Day ----------------------------------------------------------------
  s = rewrite(
    s,
    'div',
    /<div class="day"><div class="when">([^<]*)<\/div><div class="what">/g,
    (m, body) => {
      // body ends before the .day close, so the .what close is still inside it
      const inner = body.replace(/<\/div>\s*$/, '');
      const split = splitHeading(inner);
      if (!split) return null;
      mark('Day');
      return `<Day when="${m[1]}"><Fragment slot="title">${split.title}</Fragment>${split.rest}</Day>`;
    },
    `${file} Day`
  );

  // --- Checklist: the heading and the list are one component --------------
  // Handled separately from rewrite() because the opening tag spans two
  // sibling divs — the heading and the list — that collapse into one element.
  const head =
    /<div class="cl-head"><h3 style="margin:0"( class="crit")?>([^<]*)<\/h3><span class="cnt" data-cnt="([^"]+)"><\/span><\/div>\s*<div class="check" data-group="\3">/g;
  for (;;) {
    head.lastIndex = 0;
    const m = head.exec(s);
    if (!m) break;

    const listStart = s.indexOf('<div class="check"', m.index);
    const close = findClose(s, listStart, 'div');
    if (!close) {
      skipped.push(`${file} Checklist: unbalanced .check list at offset ${m.index}`);
      break;
    }

    mark('Checklist');
    const [, crit, title, group] = m;
    const items = s.slice(m.index + m[0].length, close.start);
    s =
      s.slice(0, m.index) +
      `<Checklist group="${group}" title="${title}"${crit ? ' crit' : ''}>${items}</Checklist>` +
      s.slice(close.end);
  }

  // --- CheckItem ----------------------------------------------------------
  s = s.replace(
    /<label><input type="checkbox"><span( class="crit")?>([\s\S]*?)<\/span><\/label>/g,
    (_all, crit, body) => {
      mark('CheckItem');
      return `<CheckItem${crit ? ' crit' : ''}>${body}</CheckItem>`;
    }
  );

  // --- DataTable ----------------------------------------------------------
  s = s.replace(/<div class="tw"><table>([\s\S]*?)<\/table><\/div>/g, (_all, body) => {
    mark('DataTable');
    return `<DataTable>${body}</DataTable>`;
  });

  // --- Foldable -----------------------------------------------------------
  s = rewrite(
    s,
    'details',
    /<details(?: class="(faq)")?(?: (open))?>\s*<summary>([\s\S]*?)<\/summary>/g,
    (m, body) => {
      mark('Foldable');
      const props = `${m[1] ? ' faq' : ''}${m[2] ? ' open' : ''}`;
      return `<Foldable${props}><Fragment slot="summary">${m[3]}</Fragment>${body}</Foldable>`;
    },
    `${file} Foldable`
  );

  // --- Price (no nesting, safe as a plain replace) -------------------------
  s = s.replace(/<span class="thb" data-b="([^"]+)"><\/span>/g, (_all, b) => {
    mark('Price');
    return `<Price b="${b}" />`;
  });

  return s;
}

const files = (await readdir(SECTIONS)).filter((f) => f.endsWith('.astro')).sort();
let changed = 0;

for (const file of files) {
  const full = path.join(SECTIONS, file);
  const source = await readFile(full, 'utf8');
  used.clear();

  const body = transform(source, file);
  if (body === source) continue;

  const imports = [...used]
    .sort()
    .map((name) => `import ${name} from '../components/${name}.astro';`)
    .join('\n');
  const output = `---\n${imports}\n---\n\n${body.trim()}\n`;

  if (!dry) await writeFile(full, output, 'utf8');
  changed++;
  console.log(`[codemod] ${file} — ${[...used].sort().join(', ')}`);
}

console.log(`\n[codemod] ${changed}/${files.length} sections rewritten${dry ? ' (dry run)' : ''}`);
if (skipped.length) {
  console.log(`[codemod] ${skipped.length} construct(s) left as raw markup:`);
  for (const s of skipped.slice(0, 20)) console.log(`           ${s}`);
}
