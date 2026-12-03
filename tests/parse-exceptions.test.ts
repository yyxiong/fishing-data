import { describe, expect, it } from "vitest";
import { parseExceptions } from "../src/parse/exceptions";

const HTML = `
<ul>
  <li><a href="https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0433">Fork</a></li>
  <li><a href="https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0433">Lake Fork duplicate</a></li>
  <li><a href="/fishboat/fish/action/fishregs2.php?water=cfl0">Community Pond</a></li>
</ul>
`;

describe("parseExceptions", () => {
  it("dedupes official ids and resolves relative links", () => {
    const result = parseExceptions(HTML, {
      state: "TX",
      baseUrl: "https://tpwd.texas.gov/regulations/outdoor-annual/",
    });

    expect(result.warnings).toEqual([]);
    expect(result.waterbodies).toHaveLength(2);
    expect(result.waterbodies[0]).toMatchObject({
      id: "tx-fork",
      name: "Fork",
      official_water_id: "0433",
      type: "unknown",
      url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0433",
    });
    expect(result.waterbodies[1]).toMatchObject({
      id: "tx-community-pond",
      type: "community",
    });
  });
});
