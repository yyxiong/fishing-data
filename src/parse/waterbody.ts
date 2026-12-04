import type { ParseWaterbodyResult, WaterbodyParseContext } from "./waterbody-complete";
import { parseWaterbodyComplete } from "./waterbody-complete";

export type { ParseWaterbodyResult, WaterbodyParseContext };

export function parseWaterbody(
  html: string,
  ctx: WaterbodyParseContext,
): ParseWaterbodyResult {
  return parseWaterbodyComplete(html, ctx);
}
