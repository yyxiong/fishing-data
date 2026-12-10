import { mnSeasonWindows } from "../src/mn/dates";

for (const year of [2026, 2027]) {
  console.log(year, mnSeasonWindows(year));
}
