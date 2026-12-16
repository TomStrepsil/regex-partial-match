import { Compiled } from "../../partialMatchRegExp/compilePartial/compiled.ts";
import type { Part } from "../../partialMatchRegExp/part.ts";
import type { Hooks } from "../../partialMatchRegExp/walk.ts";
import { RUN_OUT_BRANCH_GROUPS } from "./renderBackreference.ts";
import { withoutHiddenGroups } from "./hiddenGroups.ts";
import type { LimitCheck } from "./limitCheck.ts";

export class CompiledBackreferences extends Compiled {
  private readonly foundPastLimit = new WeakSet<RegExpExecArray>();

  constructor(
    regex: RegExp,
    readonly hiddenGroups: readonly number[],
    readonly partialLengths: readonly number[],
    readonly nativeMayStartEarlier: boolean,
    readonly nativeWinsAtSameStart: boolean,
    readonly limitCheck: LimitCheck | undefined,
    parts: readonly Part[],
    featureMask: number,
    hooks: Hooks
  ) {
    super(regex, parts, featureMask, hooks);
  }

  override readEndPastLimit(match: RegExpExecArray) {
    return this.foundPastLimit.has(match);
  }

  private search(input: string, start: number) {
    const { regex, limitCheck } = this;
    regex.lastIndex = start;
    const match = withoutHiddenGroups(
      regex.exec(input),
      this.hiddenGroups,
      RUN_OUT_BRANCH_GROUPS
    );
    const hidden = limitCheck && limitCheck(match, input, start);
    if (hidden === undefined) return match;
    regex.lastIndex = hidden.index + hidden[0].length;
    this.foundPastLimit.add(hidden);
    return hidden;
  }

  override exec(partial: RegExp, input: string) {
    const text = "".concat(input);
    const { regex, honoursLastIndex } = this;
    const start = honoursLastIndex ? partial.lastIndex : 0;
    const match = this.search(text, start);
    const { nativeWinsAtSameStart, nativeMayStartEarlier } = this;
    if (
      nativeMayStartEarlier &&
      (match === null || match.index > start || nativeWinsAtSameStart)
    ) {
      const nativeMatch = RegExp.prototype.exec.call(partial, text);
      if (
        nativeMatch !== null &&
        (match === null ||
          nativeMatch.index < match.index ||
          (nativeWinsAtSameStart && nativeMatch.index === match.index))
      ) {
        if (match !== null && this.readEndPastLimit(match))
          this.foundPastLimit.add(nativeMatch);
        return nativeMatch;
      }
    }
    if (honoursLastIndex) partial.lastIndex = regex.lastIndex;
    return match;
  }
}
