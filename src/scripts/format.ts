/**
 * Number formatting for money.
 *
 * Anything from 10 000 up is rounded to the nearest hundred: these are planning
 * estimates, and "182 100 ₽" reads as an estimate while "182 137 ₽" reads as a
 * quote. Thousands are separated by a plain space, matching Russian typography.
 */
export function fmt(value: number): string {
  let n = Math.round(value);
  if (n >= 10000) n = Math.round(n / 100) * 100;
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
