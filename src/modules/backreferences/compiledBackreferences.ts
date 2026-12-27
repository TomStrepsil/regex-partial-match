import {
  Compiled,
  gaveUpError,
  startFrom
} from "../../partialMatchRegExp/compilePartial/compiled.ts";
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
    const settled = limitCheck && limitCheck(match, input, start);
    if (settled === undefined) return match;
    if (settled === null) regex.lastIndex = 0;
    else {
      regex.lastIndex = settled.index + settled[0].length;
      this.foundPastLimit.add(settled);
    }
    return settled;
  }

  override exec(partial: RegExp, input: string) {
    const text = "".concat(input);
    const { regex, honoursLastIndex } = this;
    const { lastIndex } = partial;
    const offset = startFrom(lastIndex);
    const start = honoursLastIndex ? offset : 0;
    const match = this.search(text, start);
    const gaveUp = match === null && this.alwaysMatches(text, start);
    const earliest = match ? match.index : gaveUp ? start : Infinity;
    const { nativeWinsAtSameStart, nativeMayStartEarlier } = this;
    if (nativeMayStartEarlier && (earliest > start || nativeWinsAtSameStart)) {
      if (honoursLastIndex) partial.lastIndex = start;
      const nativeMatch = RegExp.prototype.exec.call(partial, text);
      if (
        nativeMatch !== null &&
        (nativeMatch.index < earliest ||
          (nativeWinsAtSameStart && nativeMatch.index === earliest))
      ) {
        if (gaveUp || (match !== null && this.readEndPastLimit(match)))
          this.foundPastLimit.add(nativeMatch);
        return nativeMatch;
      }
      if (honoursLastIndex) partial.lastIndex = lastIndex;
    }
    if (gaveUp) throw gaveUpError();
    if (honoursLastIndex) partial.lastIndex = regex.lastIndex;
    return match;
  }
}
