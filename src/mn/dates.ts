const DAY_MS = 24 * 60 * 60 * 1000;

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  nth: number,
): Date {
  const first = utc(year, month, 1);
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return utc(year, month, 1 + offset + (nth - 1) * 7);
}

export function lastWeekdayOfMonth(year: number, month: number, weekday: number): Date {
  const last = utc(year, month + 1, 0);
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return addDays(last, -offset);
}

export function lastDayOfFebruary(year: number): Date {
  return utc(year, 3, 0);
}

export interface MnSeasonWindows {
  licenseYearStart: string;
  licenseYearEnd: string;
  memorialDay: string;
  bassHarvestZone1Start: string;
  bassHarvestZone2Start: string;
  smallmouthHarvestEnd: string;
  pikeWalleyeStart: string;
  muskieStart: string;
  flatheadStart: string;
  seasonEnd: string;
  nextCatchAndReleaseStart: string;
}

export function mnSeasonWindows(licenseYearStart: number): MnSeasonWindows {
  const memorial = lastWeekdayOfMonth(licenseYearStart, 5, 1);
  const memorialSaturday = addDays(memorial, -2);
  const bassHarvestZone1Start = addDays(memorialSaturday, -14);
  const smallmouthHarvestEnd = nthWeekdayOfMonth(licenseYearStart, 9, 0, 2);
  const seasonEnd = lastWeekdayOfMonth(licenseYearStart + 1, 2, 0);
  const nextCatchAndReleaseStart = addDays(seasonEnd, 1);
  return {
    licenseYearStart: iso(utc(licenseYearStart, 3, 1)),
    licenseYearEnd: iso(lastDayOfFebruary(licenseYearStart + 1)),
    memorialDay: iso(memorial),
    bassHarvestZone1Start: iso(bassHarvestZone1Start),
    bassHarvestZone2Start: iso(memorialSaturday),
    smallmouthHarvestEnd: iso(smallmouthHarvestEnd),
    pikeWalleyeStart: iso(bassHarvestZone1Start),
    muskieStart: iso(nthWeekdayOfMonth(licenseYearStart, 6, 6, 1)),
    flatheadStart: iso(utc(licenseYearStart, 4, 1)),
    seasonEnd: iso(seasonEnd),
    nextCatchAndReleaseStart: iso(nextCatchAndReleaseStart),
  };
}
