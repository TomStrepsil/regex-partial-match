import {
  ALTERNATION,
  START_ANCHOR,
  closesGroup,
  isRawLookaround,
  isWordBoundaryAtom,
  opensGroup
} from "../../partialMatchRegExp/atomSyntax.ts";
import {
  FLAGS_IRRELEVANT_TO_REBUILD,
  MAY_MATCH_A_STRING
} from "../../partialMatchRegExp/constants.ts";
import {
  isBackreference,
  type Backreference,
  type CaptureRead
} from "../../partialMatchRegExp/part.ts";
import { isQuantifier } from "../../partialMatchRegExp/quantifier.ts";

export type CapturesEnd = (length: number, input: string) => boolean;

const LOW_SURROGATE = "[\\udc00-\\udfff]";
const ASCII_CODES = 128;

function uncapturableCharacter(
  backreferences: readonly Backreference[],
  flags: string
) {
  const capturable = new Set([LOW_SURROGATE]);
  for (const { capture } of backreferences)
    for (const body of (capture as CaptureRead).groupBodies) {
      if (body === undefined) return null;
      for (const part of body) {
        if (
          isBackreference(part) ||
          (flags.indexOf("v") !== -1 && MAY_MATCH_A_STRING.test(part))
        )
          return null;
        if (
          !opensGroup(part) &&
          !isRawLookaround(part) &&
          !closesGroup(part) &&
          !isQuantifier(part) &&
          !isWordBoundaryAtom(part) &&
          part !== ALTERNATION &&
          part !== START_ANCHOR
        )
          capturable.add(part);
      }
    }
  return new RegExp(
    "(?!" + Array.from(capturable).join("|") + ")[\\s\\S]",
    flags.replace(FLAGS_IRRELEVANT_TO_REBUILD, "")
  );
}

export default function capturesEndOf(
  backreferences: readonly Backreference[],
  flags: string
): CapturesEnd | null {
  const uncapturable = uncapturableCharacter(backreferences, flags);
  if (uncapturable === null) return null;
  const capturableAscii: (boolean | undefined)[] = [];
  return (length, input) => {
    const end = Math.max(0, input.length - length);
    for (let index = input.length - 1; index >= end; index--) {
      const code = input.charCodeAt(index);
      if (code >= ASCII_CODES)
        return !uncapturable.test(input.slice(end, index + 1));
      const capturable = (capturableAscii[code] ??= !uncapturable.test(
        input[index]
      ));
      if (!capturable) return false;
    }
    return true;
  };
}
