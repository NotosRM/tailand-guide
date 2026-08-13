/**
 * The budget calculator.
 *
 * Seven sliders, one verdict: does this trip fit inside 200 000 ₽ per person.
 * Positions persist, so a reader can come back to the numbers they settled on.
 *
 * The arithmetic mirrors the written estimate in the budget section and must
 * stay in step with it — if the tables there change, these constants change too.
 */
import { fmt } from './format';
import { getRate, onRateChange } from './rate';
import { read, write } from './storage';

/** Per-person ceiling the whole guide is written against. */
const BUDGET = 200000;

/** Insurance, ₽ per day: a mid-market policy with motorbike and diving cover. */
const INSURANCE_PER_DAY = 150;

/** Connectivity for the trip, ฿: eSIM plus a local SIM. */
const CONNECTIVITY = 600;

/** Slider ids, in the order they appear in the section. */
const FIELDS = ['n', 'f', 'h', 'e', 'a', 't', 'r'] as const;
type Field = (typeof FIELDS)[number];

const inputs = new Map<Field, HTMLInputElement>();
const outputs = new Map<Field, HTMLElement>();

const value = (field: Field): number => Number(inputs.get(field)?.value ?? 0);
const setText = (field: Field, text: string): void => {
  const el = outputs.get(field);
  if (el) el.textContent = text;
};

function calculate(): void {
  if (inputs.size !== FIELDS.length) return;

  const perBaht = getRate() / 100;
  const nights = value('n');
  const flight = value('f');
  const hotel = value('h');
  const food = value('e');
  const activities = value('a');
  const transport = value('t');
  const reservePct = value('r');

  const insurance = Math.round(INSURANCE_PER_DAY * nights);
  // Food is charged per day, and a trip of N nights spans N+1 days.
  const onSiteBaht = hotel * nights + food * (nights + 1) + activities + transport + CONNECTIVITY;
  const beforeReserve = flight + insurance + onSiteBaht * perBaht;
  const total = beforeReserve * (1 + reservePct / 100);

  setText('n', `${nights} ноч.`);
  setText('f', `${fmt(flight)} ₽`);
  setText('h', `${fmt(hotel)} ฿`);
  setText('e', `${fmt(food)} ฿`);
  setText('a', `${fmt(activities)} ฿`);
  setText('t', `${fmt(transport)} ฿`);
  setText('r', `${reservePct}%`);

  const totalEl = document.getElementById('o-total');
  if (totalEl) totalEl.textContent = `${fmt(total)} ₽`;

  const dayEl = document.getElementById('o-day');
  if (dayEl) {
    dayEl.textContent =
      `на человека · ${fmt(total / (nights + 1))} ₽ в день · на месте ${fmt(onSiteBaht)} ฿`;
  }

  const verdict = document.getElementById('o-verdict');
  if (verdict) {
    const fits = total <= BUDGET;
    verdict.textContent = fits
      ? `в бюджет, запас ${fmt(BUDGET - total)} ₽`
      : `мимо бюджета на ${fmt(total - BUDGET)} ₽`;
    verdict.className = fits ? 'verdict good' : 'verdict bad';
  }
}

export function initCalc(): void {
  for (const field of FIELDS) {
    const input = document.querySelector<HTMLInputElement>(`#c-${field}`);
    const output = document.querySelector<HTMLElement>(`#o-${field}`);
    if (!input || !output) return;

    inputs.set(field, input);
    outputs.set(field, output);

    const saved = read(`c-${field}`);
    if (saved !== null) input.value = saved;

    input.addEventListener('input', () => {
      write(`c-${field}`, input.value);
      calculate();
    });
  }

  // The totals are in roubles, so they have to follow the exchange rate too.
  onRateChange(calculate);
}
