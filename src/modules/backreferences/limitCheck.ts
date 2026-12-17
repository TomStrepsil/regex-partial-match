import type { Backreference } from "../../partialMatchRegExp/part.ts";
import capturesEndOf, { type CapturesEnd } from "./capturesEnd.ts";
import { lowestExactLimit, type ExactSearch } from "./exactSearch.ts";
import type { LimitDetector } from "./limitDetector.ts";
import literal from "./literal.ts";

export type LimitCheck = (
  match: RegExpExecArray | null,
  input: string,
  start: number
) => RegExpExecArray | null | undefined;

const LAST_SINGLE_UNIT = 0xffff;

const isSameMatch = (
  match: RegExpExecArray | null,
  other: RegExpExecArray | null
) =>
  match === null || other === null
    ? match === other
    : match.index === other.index &&
      match.every((text, group) => text === other[group]);

export default function limitCheckOf(
  regex: RegExp,
  limit: number,
  longestPrefix: number,
  backreferences: readonly Backreference[],
  hasModifiers: boolean,
  buildDetector: () => LimitDetector | null,
  searchExactly: ExactSearch
): LimitCheck {
  const ignoresCase = backreferences.some(
    ({ caseInsensitive }) => caseInsensitive
  );
  const honoursLastIndex = regex.global || regex.sticky;
  const isUnicode = regex.unicode || regex.unicodeSets;
  const readsAs = (ignoresCase ? "i" : "") + (isUnicode ? "u" : "");
  let capturesEnd: CapturesEnd | null | undefined;
  let detect: LimitDetector | null | undefined;
  let checkedInput: string | undefined;
  let endOccursEarlier: boolean | undefined;
  let exactLimit: number | undefined;

  function lengthOfLast(characters: number, input: string) {
    if (!isUnicode) return Math.min(characters, input.length);
    let start = input.length;
    for (let counted = 0; counted < characters && start > 0; counted++)
      start -=
        start > 1 && (input.codePointAt(start - 2) as number) > LAST_SINGLE_UNIT
          ? 2
          : 1;
    return input.length - start;
  }

  function occursEarlier(length: number, input: string) {
    const end = input.slice(-length);
    const first = readsAs
      ? input.search(literal(end, readsAs))
      : input.indexOf(end);
    return first < input.length - length;
  }

  function canCaptureLast(length: number, input: string) {
    if (capturesEnd === undefined)
      capturesEnd = hasModifiers
        ? null
        : capturesEndOf(backreferences, regex.flags);
    return capturesEnd === null || capturesEnd(length, input);
  }

  const endOccursEarlierIn = (input: string) =>
    (endOccursEarlier ??= occursEarlier(lengthOfLast(limit + 1, input), input));

  function exactLimitFor(input: string) {
    return lowestExactLimit(limit, longestPrefix, (tried) => {
      const length = lengthOfLast(tried + 1, input);
      return occursEarlier(length, input) && canCaptureLast(length, input);
    });
  }

  function settleExactly(
    match: RegExpExecArray | null,
    input: string,
    start: number
  ) {
    const exact = searchExactly(
      (exactLimit ??= exactLimitFor(input)),
      input,
      start
    );
    return exact.ranOutPastLimit || !isSameMatch(exact.match, match)
      ? exact.match
      : undefined;
  }

  function settle(
    match: RegExpExecArray | null,
    input: string,
    start: number
  ) {
    if (input !== checkedInput) {
      endOccursEarlier = undefined;
      exactLimit = undefined;
      checkedInput = honoursLastIndex ? input : undefined;
    }
    const checksEndFirst =
      match === null || start > 0 || endOccursEarlier !== undefined;
    if (checksEndFirst && !endOccursEarlierIn(input)) return undefined;
    if (detect === undefined) detect = buildDetector();
    const detection = detect && detect(input, start);
    if (
      detection === undefined ||
      (!checksEndFirst && !endOccursEarlierIn(input))
    )
      return undefined;
    return detection ?? settleExactly(match, input, start);
  }

  return (match, input, start) =>
    input.length - start <= limit || !canCaptureLast(limit + 1, input)
      ? undefined
      : settle(match, input, start);
}
