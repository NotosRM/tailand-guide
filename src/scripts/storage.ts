/**
 * localStorage behind a fixed prefix.
 *
 * The prefix and every key built on it are a compatibility contract: readers
 * already have exchange rates, calculator positions and ticked checklist items
 * saved under these exact names. Changing any of them silently wipes what
 * someone recorded while planning the trip.
 *
 * Storage can also be denied outright — some browsers refuse it for file://
 * documents, which is exactly how this guide is opened. Every call degrades to
 * "no saved state" rather than throwing, because the guide must still render.
 */
const PREFIX = 'th-guide-2027';

export function read(key: string): string | null {
  try {
    return localStorage.getItem(`${PREFIX}:${key}`);
  } catch {
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(`${PREFIX}:${key}`, value);
  } catch {
    /* read-only storage is survivable — state just will not persist */
  }
}
