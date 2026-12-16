import longestCaptureOf from "./longestCaptures.ts";
import {
  isBackreference,
  type Backreference,
  type Part
} from "../../partialMatchRegExp/part.ts";
import { Feature } from "../../partialMatchRegExp/regexFeatures.ts";
import type { Hooks } from "../../partialMatchRegExp/walk.ts";
import type { RawLookarounds } from "../../partialMatchRegExp/rawLookaroundInfo.ts";
import exactSearchOf from "./exactSearch.ts";
import expandBackreferences from "./expandBackreferences.ts";
import { CompiledBackreferences } from "./compiledBackreferences.ts";
import limitCheckOf from "./limitCheck.ts";
import buildLimitDetector from "./limitDetector.ts";
import { Compiled } from "../../partialMatchRegExp/compilePartial/compiled.ts";

const MODIFIERS = Feature.modifierGroup | Feature.modifierGroupWithRemoval;

let lookbehindSupported: boolean | undefined;

function lookbehindParses() {
  try {
    new RegExp("(?<=a)");
    return true;
  } catch {
    return false;
  }
}

export default function compilerWith(longestPartial: number) {
  return function compileBackreferences(
    parts: readonly Part[],
    flags: string,
    featureMask: number,
    hooks: Hooks,
    rawLookarounds: RawLookarounds,
    groupCount: number
  ) {
    const longestCapture = longestCaptureOf(flags.indexOf("v") !== -1);
    const canRunOut = (lookbehindSupported ??= lookbehindParses());
    const longestPrefixes = parts.map((part) =>
      isBackreference(part) && part.capture !== undefined && canRunOut
        ? longestCapture(part) - 1
        : 0
    );
    const expandWith = (limit: number) =>
      expandBackreferences(
        parts,
        flags,
        rawLookarounds,
        groupCount,
        longestPrefixes,
        limit
      );
    const { regex, hiddenGroups, partialLengths } = expandWith(longestPartial);
    const pastLimit = parts.filter(
      (part, index): part is Backreference =>
        longestPrefixes[index] > longestPartial
    );
    const nativeMayStartEarlier =
      (featureMask & Feature.lookaroundCapture) !== 0;
    const nativeWinsAtSameStart = parts.some(
      (part) =>
        isBackreference(part) && part.capture?.readsLookaheadCapture === true
    );
    const limitCheck =
      pastLimit.length > 0
        ? limitCheckOf(
            regex,
            longestPartial,
            longestPrefixes.reduce((longest, prefix) =>
              Math.max(longest, prefix)
            ),
            pastLimit,
            (featureMask & MODIFIERS) !== 0,
            () =>
              buildLimitDetector(
                parts,
                rawLookarounds,
                flags,
                longestPartial,
                partialLengths,
                pastLimit
              ),
            exactSearchOf(longestPartial, expandWith)
          )
        : undefined;
    return hiddenGroups.length === 0 && !nativeMayStartEarlier && !limitCheck
      ? new Compiled(regex, parts, featureMask, hooks)
      : new CompiledBackreferences(
          regex,
          hiddenGroups,
          partialLengths,
          nativeMayStartEarlier,
          nativeWinsAtSameStart,
          limitCheck,
          parts,
          featureMask,
          hooks
        );
  };
}
