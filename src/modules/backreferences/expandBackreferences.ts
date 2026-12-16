import { isRawLookaround } from "../../partialMatchRegExp/atomSyntax.ts";
import {
  isBackreference,
  type Part
} from "../../partialMatchRegExp/part.ts";
import type { RawLookarounds } from "../../partialMatchRegExp/rawLookaroundInfo.ts";
import renumberRawBackreferences, {
  renumberedToken
} from "../../partialMatchRegExp/renumberRawBackreferences.ts";
import renderBackreference, {
  RUN_OUT_BRANCH_GROUPS
} from "./renderBackreference.ts";

export interface Expansion {
  readonly regex: RegExp;
  readonly hiddenGroups: readonly number[];
  readonly partialLengths: readonly number[];
}

export default function expandBackreferences(
  parts: readonly Part[],
  flags: string,
  rawLookarounds: RawLookarounds,
  groupCount: number,
  longestPrefixes: readonly number[],
  longestPartial: number
): Expansion {
  const groupsBeforeRunningOut: number[] = [];
  const partialLengths = parts.map((part, index) => {
    const longest = Math.min(longestPartial, longestPrefixes[index]);
    if (longest > 0 && isBackreference(part) && part.capture !== undefined)
      groupsBeforeRunningOut.push(part.capture.groupsBefore);
    return longest;
  });
  const shiftForGroup = [0];
  let runningOutBefore = 0;
  for (let group = 1; group <= groupCount; group++) {
    while (groupsBeforeRunningOut[runningOutBefore] < group) runningOutBefore++;
    shiftForGroup.push(runningOutBefore * RUN_OUT_BRANCH_GROUPS);
  }

  const hiddenGroups: number[] = [];
  let source = "";
  let rawLookaroundCount = 0;
  parts.forEach((part, index) => {
    if (isBackreference(part)) {
      source += renderBackreference(
        renumberedToken(part, shiftForGroup),
        partialLengths[index],
        () => {
          const hiddenGroup =
            groupsBeforeRunningOut[hiddenGroups.length] +
            hiddenGroups.length * RUN_OUT_BRANCH_GROUPS +
            1;
          hiddenGroups.push(hiddenGroup);
          return hiddenGroup;
        },
        () => ""
      );
    } else if (isRawLookaround(part)) {
      const info = rawLookarounds[rawLookaroundCount++];
      source += info
        ? renumberRawBackreferences(part, info, shiftForGroup)
        : part;
    } else {
      source += part;
    }
  });

  return { regex: new RegExp(source, flags), hiddenGroups, partialLengths };
}
