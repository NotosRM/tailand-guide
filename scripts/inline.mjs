/**
 * Folds the Astro build into ONE self-contained HTML file.
 *
 * The guide is read from a phone, offline, opened by double-click. That makes
 * "no external references" a correctness property, not an optimisation — so
 * every step here is asserted and the build fails loudly rather than shipping
 * a page that silently breaks from file://.
 *
 * See docs/MIGRATION-PLAN.md, Stage 0.
 */
import { readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SRC = path.join(DIST, 'index.html');

// The deliverable, at the path readers and links already expect. The
// pre-migration version of this file is frozen at legacy/thailand-guide.html
// and is what scripts/text-diff.mjs compares against.
const OUT = path.join(ROOT, 'thailand-guide.html');

function fail(message) {
  console.error(`\n[inline] BUILD FAILED: ${message}\n`);
  process.exit(1);
}

/**
 * An inline <script type="module"> executes from file://, but any `import` it
 * contains is fetched under an opaque origin and dies on CORS. Rollup currently
 * flattens our modules into one import-free chunk; if that ever changes we must
 * hear about it here instead of in a hotel with no wifi.
 */
function assertSelfContainedChunk(code, file) {
  const statements = [
    [/(?:^|[;}\s])import\s*[({'"]/, 'static or dynamic `import`'],
    [/(?:^|[;}\s])export\s[\s{*]/, '`export` statement'],
    [/\bfrom\s*["'][./]/, '`from "./..."` module reference'],
  ];
  for (const [pattern, what] of statements) {
    if (pattern.test(code)) {
      fail(
        `chunk ${file} contains ${what}, so it is not self-contained.\n` +
          `  The bundle got code-split. Force a single chunk, or bundle the client\n` +
          `  entry separately with esbuild in IIFE format (plan item V1).`
      );
    }
  }
}

async function readAsset(href) {
  const file = path.join(DIST, href.replace(/^\//, ''));
  if (!existsSync(file)) fail(`referenced asset not found in dist: ${href}`);
  return { file, code: await readFile(file, 'utf8') };
}

if (!existsSync(SRC)) fail('dist/index.html missing — run `astro build` first.');

let html = await readFile(SRC, 'utf8');
const consumed = [];

// --- stylesheets ------------------------------------------------------------
// build.inlineStylesheets: 'always' should have handled these already; this is
// the backstop for anything Astro decided to leave external.
const linkRe = /<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi;
for (const tag of html.match(linkRe) ?? []) {
  const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
  if (!href || /^https?:/i.test(href)) fail(`external stylesheet cannot be inlined: ${tag}`);
  const { file, code } = await readAsset(href);
  consumed.push(file);
  html = html.replace(tag, () => `<style>${code}</style>`);
}

// --- scripts ----------------------------------------------------------------
const scriptRe = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*><\/script>/gi;
let inlinedScripts = 0;
for (const [tag, src] of [...html.matchAll(scriptRe)]) {
  if (/^https?:/i.test(src)) fail(`external script cannot be inlined: ${tag}`);
  const { file, code } = await readAsset(src);
  assertSelfContainedChunk(code, path.basename(file));
  consumed.push(file);
  // A literal </script> inside the bundle would close the tag early.
  const safe = code.replace(/<\/script/gi, '<\\/script');
  const isModule = /\btype=["']module["']/i.test(tag);
  html = html.replace(tag, () => `<script${isModule ? ' type="module"' : ''}>${safe}</script>`);
  inlinedScripts++;
}

// --- final guarantee --------------------------------------------------------
// Anything the browser would have to fetch. <a href> is deliberately absent:
// links to the outside world are the point of the sources section, they just
// must not be needed to render the page.
const RESOURCE_TAGS = 'img|script|iframe|video|audio|source|embed|object|link|track|input';
const leaks = [
  [new RegExp(`<(?:${RESOURCE_TAGS})\\b[^>]*\\b(?:src|href|data|poster)=["']https?:`, 'i'), 'external resource URL'],
  [new RegExp(`<(?:${RESOURCE_TAGS})\\b[^>]*\\b(?:src|href|data|poster)=["']//`, 'i'), 'protocol-relative resource URL'],
  [new RegExp(`<(?:${RESOURCE_TAGS})\\b[^>]*\\b(?:src|href|data|poster)=["']/(?!/)`, 'i'), 'root-relative resource URL'],
  [/<link\b[^>]*\bhref=/i, '<link href=...>'],
  [/<script\b[^>]*\bsrc=/i, '<script src=...>'],
  [/@import\s+(?:url\()?["']/i, 'CSS @import'],
  [/url\(\s*["']?(?:https?:)?\/\//i, 'url() pointing outside the document'],
];
for (const [pattern, what] of leaks) {
  if (pattern.test(html)) fail(`output still references an external resource: ${what}`);
}

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, html, 'utf8');
await Promise.all(consumed.map((file) => rm(file, { force: true })));

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[inline] ${path.relative(ROOT, OUT)} — ${kb} KB, ${inlinedScripts} script(s) inlined, 0 external refs`);
