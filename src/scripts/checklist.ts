/**
 * Checklists with persisted ticks and a "3 / 8" counter per group.
 *
 * State is keyed by group and by the checkbox's position within that group, so
 * inserting an item in the middle shifts every tick after it. That is the
 * trade-off the original made and it is kept: the alternative — ids on every
 * checkbox — would have invalidated everything already saved.
 */
import { read, write } from './storage';

function updateCounters(): void {
  for (const group of document.querySelectorAll<HTMLElement>('.check[data-group]')) {
    const name = group.dataset.group;
    if (!name) continue;
    const boxes = group.querySelectorAll('input[type=checkbox]');
    const done = group.querySelectorAll('input[type=checkbox]:checked').length;
    const badge = document.querySelector<HTMLElement>(`.cnt[data-cnt="${name}"]`);
    if (badge) badge.textContent = `${done} / ${boxes.length}`;
  }
}

export function initChecklists(): void {
  for (const group of document.querySelectorAll<HTMLElement>('.check[data-group]')) {
    const name = group.dataset.group;
    if (!name) continue;

    group.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((box, index) => {
      const key = `${name}:${index}`;
      if (read(key) === '1') box.checked = true;
      box.addEventListener('change', () => {
        write(key, box.checked ? '1' : '0');
        updateCounters();
      });
    });
  }

  updateCounters();
}
