/**
 * Exchange rate, and every price on the page.
 *
 * Prices are authored once, in baht, as <span class="thb" data-b="12000"> or
 * data-b="8000-12000". This module renders both currencies from that single
 * source, so changing the rate in the budget section updates all 417 figures at
 * once — including the one quoted in the footer.
 *
 * The rate is deliberately editable: the guide is written months before the
 * trip and the reader is told to correct it before leaving.
 */
import { fmt } from './format';
import { read, write } from './storage';

/** The rate the guide's own budget was computed at, in ₽ per 100 ฿. */
const DEFAULT_RATE = 236.6;

/** En dash, as used throughout the guide for ranges. */
const RANGE_SEPARATOR = '–';

const listeners: Array<() => void> = [];

let rateInput: HTMLInputElement | null = null;

export function getRate(): number {
  return parseFloat(rateInput?.value ?? '') || DEFAULT_RATE;
}

/** Register a callback to re-run whenever the rate changes. */
export function onRateChange(fn: () => void): void {
  listeners.push(fn);
}

function renderPrices(): void {
  const rate = getRate();
  const perBaht = rate / 100;

  const footRate = document.getElementById('foot-rate');
  if (footRate) footRate.textContent = String(rate).replace('.', ',');

  for (const el of document.querySelectorAll<HTMLElement>('.thb')) {
    const raw = el.dataset.b;
    if (!raw) continue;
    const parts = raw.split('-').map(Number);
    const baht = parts.map(fmt).join(RANGE_SEPARATOR);
    const roubles = parts.map((v) => fmt(v * perBaht)).join(RANGE_SEPARATOR);
    el.innerHTML = `<b>${baht} ฿</b> <span style="opacity:.72">≈ ${roubles} ₽</span>`;
  }

  for (const fn of listeners) fn();
}

export function initRate(): void {
  rateInput = document.querySelector<HTMLInputElement>('#rate');

  // Empty string is treated as "nothing saved", matching the original — an
  // empty input would otherwise stick and read back as the default anyway.
  const saved = read('rate');
  if (saved && rateInput) rateInput.value = saved;

  rateInput?.addEventListener('input', () => {
    write('rate', rateInput?.value ?? '');
    renderPrices();
  });

  renderPrices();
}
