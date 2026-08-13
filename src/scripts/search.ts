/**
 * Section filter and the expand-all toggle.
 *
 * Matching is over each section's visible text plus its data-t synonyms, which
 * is how "вейп" finds the laws section. Every query word must match, and words
 * longer than four characters also match on their stem — Russian inflection
 * means a reader typing "паромы" should still find "паром".
 */
const STEM_MIN_LENGTH = 4;

function matches(haystack: string, words: string[]): boolean {
  return words.every(
    (word) =>
      haystack.includes(word) ||
      (word.length > STEM_MIN_LENGTH && haystack.includes(word.slice(0, -2)))
  );
}

export function initSearch(): void {
  const query = document.querySelector<HTMLInputElement>('#q');
  const sections = [...document.querySelectorAll<HTMLElement>('section')];

  query?.addEventListener('input', () => {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const section of sections) {
      if (!words.length) {
        section.classList.remove('hidden');
        continue;
      }
      const haystack = `${section.dataset.t ?? ''} ${section.textContent ?? ''}`.toLowerCase();
      section.classList.toggle('hidden', !matches(haystack, words));
    }
  });
}

export function initExpandAll(): void {
  const button = document.querySelector<HTMLButtonElement>('#expand');

  button?.addEventListener('click', () => {
    const all = [...document.querySelectorAll('details')];
    // If anything is still closed, open everything; otherwise collapse.
    const anyClosed = all.some((d) => !d.open);
    for (const d of all) d.open = anyClosed;
    button.textContent = anyClosed ? 'Свернуть' : 'Всё раскрыть';
  });
}
