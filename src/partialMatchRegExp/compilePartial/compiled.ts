import type { Part } from "../part.ts";
import type { Hooks } from "../walk.ts";
import { Feature, type RegexFeature } from "../regexFeatures.ts";
import type { TruncationProbe } from "../../hitEnd/truncationProbe.ts";
import type { RawLookarounds } from "../rawLookaroundInfo.ts";
import execFrom from "../execFrom.ts";

export const gaveUpError = () =>
  new RangeError("The engine gave up before finding a match");

export function startFrom(lastIndex: number) {
  const start = Math.floor(lastIndex);
  return start > 0 ? start : 0;
}

export class Compiled {
  features?: ReadonlySet<RegexFeature>;
  probe?: TruncationProbe;
  declare rawLookarounds?: RawLookarounds;
  readonly honoursLastIndex: boolean;

  constructor(
    readonly regex: RegExp,
    readonly parts: readonly Part[],
    readonly featureMask: number,
    readonly hooks: Hooks
  ) {
    this.honoursLastIndex = regex.global || regex.sticky;
  }

  readEndPastLimit?(match: RegExpExecArray): boolean;

  protected alwaysMatches(input: string, start: number) {
    const { regex, featureMask } = this;
    return !(
      regex.sticky ||
      featureMask & Feature.startAnchor ||
      (regex.global && start > input.length)
    );
  }

  exec(partial: RegExp, input: string): RegExpExecArray | null {
    const text = "".concat(input);
    const { regex, honoursLastIndex } = this;
    const offset = startFrom(partial.lastIndex);
    const start = honoursLastIndex ? offset : 0;
    const match = execFrom(regex, text, start);
    if (match === null && this.alwaysMatches(text, start)) throw gaveUpError();
    if (honoursLastIndex) partial.lastIndex = regex.lastIndex;
    return match;
  }
}
