/**
 * The reading-progress strip under the top bar.
 */
export function initProgress(): void {
  const bar = document.querySelector<HTMLElement>('#prog');
  if (!bar) return;

  const update = (): void => {
    const root = document.documentElement;
    // Guard the divisor: a page shorter than the viewport has nothing to scroll.
    const scrollable = root.scrollHeight - root.clientHeight || 1;
    const ratio = root.scrollTop / scrollable;
    bar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
  };

  document.addEventListener('scroll', update, { passive: true });
  update();
}
