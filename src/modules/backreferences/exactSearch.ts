import execFrom from "../../partialMatchRegExp/execFrom.ts";
import type { Expansion } from "./expandBackreferences.ts";
import { withoutHiddenGroups } from "./hiddenGroups.ts";
import { RUN_OUT_BRANCH_GROUPS } from "./renderBackreference.ts";

const FARTHEST_LIMIT = 512;

export function lowestExactLimit(
  limit: number,
  longestPrefix: number,
  canHideMatch: (limit: number) => boolean
) {
  if (longestPrefix > FARTHEST_LIMIT && canHideMatch(FARTHEST_LIMIT))
    throw new RangeError(
      "A backreference may run out of input more than " +
        String(Math.max(limit, FARTHEST_LIMIT)) +
        " characters into its capture"
    );
  let tooLow = limit;
  let enough = Math.min(longestPrefix, FARTHEST_LIMIT);
  while (enough - tooLow > 1) {
    const middle = (tooLow + enough) >> 1;
    if (canHideMatch(middle)) tooLow = middle;
    else enough = middle;
  }
  return enough;
}

export default function exactSearchOf(
  limit: number,
  expandWith: (limit: number) => Expansion
) {
  let expansion: Expansion | undefined;
  let expandedLimit: number | undefined;

  return function searchExactly(
    exactLimit: number,
    input: string,
    start: number
  ) {
    if (expansion === undefined || exactLimit !== expandedLimit) {
      expansion = expandWith(exactLimit);
      expandedLimit = exactLimit;
    }
    const { regex, hiddenGroups } = expansion;
    const match = execFrom(regex, input, start);
    const ranOutPastLimit =
      match !== null &&
      hiddenGroups.some(
        (restGroup) =>
          ((match[restGroup] as string | undefined) ?? "").length > limit
      );
    return {
      match: withoutHiddenGroups(match, hiddenGroups, RUN_OUT_BRANCH_GROUPS),
      ranOutPastLimit
    };
  };
}

export type ExactSearch = ReturnType<typeof exactSearchOf>;
