import type { Backreference } from "../../partialMatchRegExp/part.ts";
import capturesEndOf, { type CapturesEnd } from "./capturesEnd.ts";
import { lowestExactLimit, type ExactSearch } from "./exactSearch.ts";
import type { LimitDetector } from "./limitDetector.ts";
import oneUnitPerCharacter from "./oneUnitPerCharacter.ts";

export type LimitCheck = (
  match: RegExpExecArray | null,
  input: string,
  start: number
) => RegExpExecArray | null | undefined;

const NON_SURROGATES = /[^\ud800-\udfff]+/g;
const EACH_CHARACTER = /[\s\S]/gu;

function foldCharacter(character: string) {
  const folded = character.toLowerCase().toUpperCase();
  if (folded.length === character.length) return folded;
  const lower = character.toLowerCase();
  return lower.length === character.length ? lower : character;
}

function foldCase(text: string) {
  const folded = text.toLowerCase().toUpperCase();
  return folded.length === text.length
    ? folded
    : text.replace(EACH_CHARACTER, foldCharacter);
}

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
  const isUnicode = regex.unicode || regex.unicodeSets;
  let capturesEnd: CapturesEnd | null | undefined;
  let detect: LimitDetector | null | undefined;
  let checkedInput: string | undefined;
  let endOccursEarlier: boolean | undefined;
  let exactLimit: number | undefined;

  function folded(input: string) {
    if (!ignoresCase) return input;
    return isUnicode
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

  const endOccursEarlierIn = (input: string) =>
    (endOccursEarlier ??= occursEarlier(limit + 1, folded(input)));

  function exactLimitFor(input: string) {
    const searched = oneUnitPerCharacter(folded(input), isUnicode);
    const captured = oneUnitPerCharacter(input, isUnicode);
    return lowestExactLimit(
      limit,
      longestPrefix,
      (tried) =>
        occursEarlier(tried + 1, searched) &&
        canCaptureLast(tried + 1, captured)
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
    input.length - start < limit + 2 || !canCaptureLast(limit + 1, input)
      ? undefined
      : settle(match, input, start);
}
