import type { Backreference } from "../../partialMatchRegExp/part.ts";
import capturesEndOf, { type CapturesEnd } from "./capturesEnd.ts";
import { lowestExactLimit, type ExactSearch } from "./exactSearch.ts";
import type { LimitDetector } from "./limitDetector.ts";

export type LimitCheck = (
  match: RegExpExecArray | null,
  input: string,
  start: number
) => RegExpExecArray | undefined;

const NON_SURROGATES = /[^\ud800-\udfff]+/g;

const foldCase = (text: string) => text.toLowerCase().toUpperCase();

function occursEarlier(length: number, searched: string) {
  const end = searched.slice(-length);
  return searched.indexOf(end) < searched.length - end.length;
}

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
  let capturesEnd: CapturesEnd | null | undefined;
  let detect: LimitDetector | null | undefined;
  let checkedInput: string | undefined;
  let canCaptureEnd = false;
  let endOccursEarlier: boolean | undefined;
  let exactLimit: number | undefined;

  function folded(input: string) {
    if (!ignoresCase) return input;
    return regex.unicode || regex.unicodeSets
      ? foldCase(input)
      : input.replace(NON_SURROGATES, foldCase);
  }

  function canCaptureLast(length: number, input: string) {
    if (capturesEnd === undefined)
      capturesEnd = hasModifiers
        ? null
        : capturesEndOf(backreferences, regex.flags);
    return capturesEnd === null || capturesEnd(length, input);
  }

  function checkEndOf(input: string) {
    if (input === checkedInput) return;
    canCaptureEnd = canCaptureLast(limit + 1, input);
    endOccursEarlier = undefined;
    exactLimit = undefined;
    if (honoursLastIndex) checkedInput = input;
  }

  const endOccursEarlierIn = (input: string) =>
    (endOccursEarlier ??= occursEarlier(limit + 1, folded(input)));

  function exactLimitFor(input: string) {
    const searched = folded(input);
    return lowestExactLimit(
      limit,
      longestPrefix,
      (tried) =>
        occursEarlier(tried + 1, searched) && canCaptureLast(tried + 1, input)
    );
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
      : null;
  }

  return (match, input, start) => {
    if (input.length < limit + 2) return undefined;
    checkEndOf(input);
    if (!canCaptureEnd) return undefined;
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
    return (detection ?? settleExactly(match, input, start)) || undefined;
  };
}
