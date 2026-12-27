import type { Part } from "../part.ts";
import type { Hooks } from "../walk.ts";
import { Feature, type RegexFeature } from "../regexFeatures.ts";
import type { TruncationProbe } from "../../hitEnd/truncationProbe.ts";
import type { RawLookarounds } from "../rawLookaroundInfo.ts";
import execFrom from "../execFrom.ts";

export const gaveUpError = () =>
  new RangeError("The engine gave up before finding a match");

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
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-conversion -- exec() coerces its argument, which a caller outside TypeScript can pass as a non-string
      (regex.global && start > String(input).length)
    );
  }

  exec(partial: RegExp, input: string): RegExpExecArray | null {
    const { regex } = this;
    const match = execFrom(regex, input, partial.lastIndex);
    if (match === null && this.alwaysMatches(input, partial.lastIndex))
      throw gaveUpError();
    if (this.honoursLastIndex) partial.lastIndex = regex.lastIndex;
    return match;
  }
}
