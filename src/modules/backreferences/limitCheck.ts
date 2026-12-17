import type {
  Backreference,
  CaptureRead,
  Part
} from "../../partialMatchRegExp/part.ts";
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

interface Reader {
  readonly body: readonly Part[] | undefined;
  readonly longestPrefix: number;
  readonly readsAs: string;
  readonly capturesEnd: CapturesEnd;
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
  backreferences: readonly Backreference[],
  longestOfBody: (body: readonly Part[] | undefined) => number,
  hasModifiers: boolean,
  buildDetector: () => LimitDetector | null,
  searchExactly: ExactSearch
): LimitCheck {
  const honoursLastIndex = regex.global || regex.sticky;
  const isUnicode = regex.unicode || regex.unicodeSets;
  const readers: Reader[] = [];
  for (const { capture, caseInsensitive } of backreferences)
    for (const body of (capture as CaptureRead).groupBodies) {
      const longestPrefix = longestOfBody(body) - 1;
      const readsAs = (caseInsensitive ? "i" : "") + (isUnicode ? "u" : "");
      if (
        longestPrefix > limit &&
        !readers.some(
          (reader) => reader.body === body && reader.readsAs === readsAs
        )
      )
        readers.push({
          body,
          longestPrefix,
          readsAs,
          capturesEnd: capturesEndOf(hasModifiers ? undefined : body, regex.flags)
        });
    }
  let detect: LimitDetector | null | undefined;
  let checkedInput: string | undefined;
  let endCanHide: boolean | undefined;
  let exactLimit: number | undefined;

  function lengthOfLast(characters: number, input: string) {
    if (!isUnicode) return Math.min(characters, input.length);
    let start = input.length;
    for (let counted = 0; counted < characters && start > 0; counted++)
      start -= (input.codePointAt(start - 2) ?? 0) > LAST_SINGLE_UNIT ? 2 : 1;
    return input.length - start;
  }

  function occursEarlier(length: number, input: string, readsAs: string) {
    const end = input.slice(-length);
    const first = readsAs
      ? input.search(literal(end, readsAs))
      : input.indexOf(end);
    return first < input.length - length;
  }

  function canHideLast(characters: number, input: string) {
    const length = lengthOfLast(characters, input);
    return readers.some(
      (reader) =>
        reader.longestPrefix >= characters &&
        reader.capturesEnd(length, input) &&
        occursEarlier(length, input, reader.readsAs)
    );
  }

  const canHideEndOf = (input: string) =>
    (endCanHide ??= canHideLast(limit + 1, input));

  function settleExactly(
    match: RegExpExecArray | null,
    input: string,
    start: number
  ) {
    const exact = searchExactly(
      (exactLimit ??= lowestExactLimit(limit, (tried) =>
        canHideLast(tried + 1, input)
      )),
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
      endCanHide = undefined;
      exactLimit = undefined;
      checkedInput = honoursLastIndex ? input : undefined;
    }
    const checksEndFirst =
      match === null || start > 0 || endCanHide !== undefined;
    if (checksEndFirst && !canHideEndOf(input)) return undefined;
    if (detect === undefined) detect = buildDetector();
    const detection = detect && detect(input, start);
    if (
      detection === undefined ||
      (!checksEndFirst && !canHideEndOf(input))
    )
      return undefined;
    return detection ?? settleExactly(match, input, start);
  }

  return (match, input, start) =>
    input.length - start <= limit ||
    !readers.some((reader) => reader.capturesEnd(limit + 1, input))
      ? undefined
      : settle(match, input, start);
}
