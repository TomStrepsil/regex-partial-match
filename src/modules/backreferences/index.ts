import type { Module } from "../../partialMatchRegExp/opaqueModule.ts";
import {
  BACKREFERENCES_MODULE,
  defineModule
} from "../../partialMatchRegExp/moduleHooks.ts";
import backreferenceRecorder from "./backreferenceRecorder.ts";
import compilerWith from "./compileBackreferences.ts";
import probeBackreference from "./probeBackreference.ts";
import scopeWithModifiers from "../scopeWithModifiers.ts";

export interface BackreferencesOptions {
  /**
   * How far into its group's capture a backreference can run out of input
   * before `exec()` has to search again. That finds the match, or throws a
   * `RangeError` where it can't tell whether there is one, which takes more
   * than 512 characters that repeat at the end of the input. Each
   * backreference that fails to match reads up to this many characters
   * ahead, so a larger value costs more on long input, and a smaller one
   * searches again more often. The `backreferences` module, which the default
   * `PartialMatchRegExp` binds, uses 64.
   */
  readonly longestPartial: number;
}

const configured = new Map<number, Module>();

/**
 * The backreferences module with another `longestPartial` than the 64 the
 * `backreferences` module uses.
 *
 * The same options return the same module, so `withModules` returns the same
 * class for them.
 *
 * @param options - The options to apply
 * @returns The backreferences module for `withModules`
 * @throws `RangeError` if `longestPartial` isn't a whole number from 0 to
 * `Number.MAX_SAFE_INTEGER`
 */
export function backreferencesWith({
  longestPartial
}: BackreferencesOptions): Module {
  if (!Number.isSafeInteger(longestPartial) || longestPartial < 0)
    throw new RangeError(
      "longestPartial must be a whole number from 0 to Number.MAX_SAFE_INTEGER"
    );
  let module = configured.get(longestPartial);
  if (module === undefined) {
    module = defineModule({
      bit: BACKREFERENCES_MODULE,
      backreference: Object.freeze({
        record: backreferenceRecorder,
        compile: compilerWith(longestPartial),
        probe: probeBackreference
      }),
      modifiers: scopeWithModifiers
    });
    configured.set(longestPartial, module);
  }
  return module;
}

/**
 * The module that matches a backreference against the text its group
 * captured, for `withModules` from `regex-partial-match/core`. `exec()` throws
 * a `RangeError` where a backreference may run out of input more than 512
 * characters into its capture and it can't tell; `backreferencesWith` sets
 * how far one search looks before it searches again.
 *
 * Without it, the `core` class throws a `TypeError` for a pattern whose
 * backreference can only be resolved at match time.
 */
const backreferences = backreferencesWith({ longestPartial: 64 });

export default backreferences;
