/**
 * When Ramadan falls, and the nights inside it the page needs to name.
 *
 * The dates are Diyanet's, which is what the association and its Turkish
 * donors go by. A lunar month's start is confirmed by sighting, so the
 * published calendar can still move by a day; Diyanet announces each year's
 * well in advance and the rows below should be checked against it rather than
 * trusted indefinitely.
 *
 * 1448 is taken from Diyanet's 2027 religious-days calendar: the first fast on
 * 8 February 2027, the last on 8 March, and Laylat al-Qadr on the night of
 * 5 March — which the table below reproduces from the start date alone, and
 * the tests check against that published date.
 */
export type RamadanYear = {
  /** Hijri year. */
  hijri: number;
  /** First day of fasting, as a calendar date in Türkiye. */
  startsOn: string;
  /** Days in the month: 29 or 30. */
  days: number;
  /** false where the row is an expectation rather than a published calendar. */
  published: boolean;
};

export const RAMADAN_YEARS: RamadanYear[] = [
  { hijri: 1448, startsOn: "2027-02-08", days: 29, published: true },
  // Expected, by the usual 10–11 day drift. Replace each with Diyanet's own
  // dates when they are published, and set published to true.
  { hijri: 1449, startsOn: "2028-01-28", days: 30, published: false },
  { hijri: 1450, startsOn: "2029-01-16", days: 30, published: false },
];

const DAY_MS = 86_400_000;

function parseDay(iso: string): Date {
  // Midnight UTC: these are calendar dates, and anchoring them to a timezone
  // would make the countdown wrong for donors reading from another one.
  return new Date(`${iso}T00:00:00Z`);
}

function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The Ramadan a given moment falls in or next leads to, or null past the table. */
export function ramadanFor(now: Date): RamadanYear | null {
  for (const year of RAMADAN_YEARS) {
    // Still listed through its last day, so the page does not jump to next
    // year's countdown while people are still fasting this one.
    const endsAfter = addDays(parseDay(year.startsOn), year.days);
    if (now.getTime() < endsAfter.getTime()) return year;
  }
  return null;
}

/** Milliseconds until the first fast; 0 once it has begun. */
export function msUntilStart(year: RamadanYear, now: Date): number {
  return Math.max(0, parseDay(year.startsOn).getTime() - now.getTime());
}

/** Which day of the month it is (1…days), or null outside it. */
export function dayOfRamadan(year: RamadanYear, now: Date): number | null {
  const start = parseDay(year.startsOn).getTime();
  if (now.getTime() < start) return null;
  const day = Math.floor((now.getTime() - start) / DAY_MS) + 1;
  return day >= 1 && day <= year.days ? day : null;
}

/**
 * The date a numbered night begins on.
 *
 * A night precedes its day: the 27th night is the evening before the 27th day.
 * This is why Diyanet lists Laylat al-Qadr on 5 March 2027 while the 27th day
 * of a month beginning on 8 February is 6 March.
 */
export function nightStartsOn(year: RamadanYear, night: number): string {
  return isoDay(addDays(parseDay(year.startsOn), night - 2));
}

/** The odd nights of the last ten, the ones Laylat al-Qadr is sought in. */
export function isOddNight(night: number): boolean {
  return night % 2 === 1;
}

/**
 * The last ten nights, 21 upward. A 29-day month has nine of them by number
 * and the page says so rather than inventing a 30th.
 */
export function lastTenNights(year: RamadanYear): { night: number; startsOn: string; odd: boolean }[] {
  const nights: { night: number; startsOn: string; odd: boolean }[] = [];
  for (let night = 21; night <= year.days; night += 1) {
    nights.push({ night, startsOn: nightStartsOn(year, night), odd: isOddNight(night) });
  }
  return nights;
}

/** The night Laylat al-Qadr is most often marked on: the 27th. */
export const QADR_NIGHT = 27;
