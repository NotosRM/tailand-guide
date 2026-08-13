/**
 * Client entry point.
 *
 * Order matters: the calculator registers its rate listener before initRate
 * runs, so the first price render also produces the first total — the same
 * sequence the original inline script used.
 *
 * Everything here is bundled into a single import-free chunk and inlined into
 * the page by scripts/inline.mjs; see docs/MIGRATION-PLAN.md (V1).
 */
import { initCalc } from './calc';
import { initChecklists } from './checklist';
import { initProgress } from './progress';
import { initRate } from './rate';
import { initExpandAll, initSearch } from './search';

initCalc();
initRate();
initChecklists();
initSearch();
initExpandAll();
initProgress();
