import { describe, expect, it } from "vitest";
import {
  lastDayOfFebruary,
  lastWeekdayOfMonth,
  mnSeasonWindows,
  nthWeekdayOfMonth,
} from "../src/mn/dates";

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

describe("Minnesota season dates", () => {
  it("computes the 2026-27 license year windows", () => {
    expect(mnSeasonWindows(2026)).toEqual({
      licenseYearStart: "2026-03-01",
      licenseYearEnd: "2027-02-28",
      memorialDay: "2026-05-25",
      bassHarvestZone1Start: "2026-05-09",
      bassHarvestZone2Start: "2026-05-23",
      smallmouthHarvestEnd: "2026-09-13",
      pikeWalleyeStart: "2026-05-09",
      muskieStart: "2026-06-06",
      flatheadStart: "2026-04-01",
      seasonEnd: "2027-02-28",
      nextCatchAndReleaseStart: "2027-03-01",
    });
  });

  it("honors leap years for the last day of February", () => {
    expect(iso(lastDayOfFebruary(2028))).toBe("2028-02-29");
    expect(iso(lastDayOfFebruary(2027))).toBe("2027-02-28");
  });

  it("finds nth and last weekdays within a month", () => {
    expect(iso(nthWeekdayOfMonth(2026, 5, 1, 1))).toBe("2026-05-04");
    expect(iso(lastWeekdayOfMonth(2026, 5, 1))).toBe("2026-05-25");
    expect(iso(nthWeekdayOfMonth(2026, 9, 0, 2))).toBe("2026-09-13");
    expect(iso(lastWeekdayOfMonth(2027, 2, 0))).toBe("2027-02-28");
  });
});
