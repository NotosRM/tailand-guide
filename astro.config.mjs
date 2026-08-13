// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// The guide ships as ONE self-contained HTML file that must work from file://.
// Everything here exists to make that possible; see docs/MIGRATION-PLAN.md (V1-V5).
export default defineConfig({
  // V2: default 'auto' only inlines stylesheets under 4kb. Ours is far bigger.
  build: { inlineStylesheets: 'always' },

  // V4: pinned explicitly so the Stage-4 text diffs are reproducible.
  compressHTML: true,

  vite: {
    plugins: [tailwindcss()],
    build: {
      // Never emit data: URIs or auto-inlined scripts. Whatever ends up in the
      // page must be inlined by scripts/inline.mjs, which is the one place that
      // enforces the offline guarantee. Rollup output options are deliberately
      // untouched here: this config also drives Astro's multi-entry SSR build.
      assetsInlineLimit: 0,
    },
  },
});
