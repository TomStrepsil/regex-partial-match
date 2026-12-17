import {
  ALTERNATION,
  DISJUNCTION_TO_END_OF_INPUT,
  END_ANCHOR,
  GROUP_CLOSING,
  LOOKAHEAD_OPENING,
  OPTIONAL_ATOM_OPENING,
  closesGroup,
  isOptionalAtom,
  isRawLookaround,
  opensGroup
} from "../../partialMatchRegExp/atomSyntax.ts";
import {
  groupsOpenedBefore,
  isCapturingGroupOpening,
  shiftForGroupOf
} from "../../partialMatchRegExp/groupNumbering.ts";
import {
  isBackreference,
  isNumericBackreference,
  type Backreference,
  type Part
} from "../../partialMatchRegExp/part.ts";
import execFrom from "../../partialMatchRegExp/execFrom.ts";
import {
  KLEENE_STAR,
  isQuantifier
} from "../../partialMatchRegExp/quantifier.ts";
import type { RawLookarounds } from "../../partialMatchRegExp/rawLookaroundInfo.ts";
import renumberRawBackreferences, {
  renumberedToken
} from "../../partialMatchRegExp/renumberRawBackreferences.ts";
import { minimumOf } from "../quantifierBounds.ts";
import { decodeGroupName, groupNameOf } from "./groupName.ts";
import { withoutHiddenGroups } from "./hiddenGroups.ts";
import oneUnitPerCharacter from "./oneUnitPerCharacter.ts";
import renderBackreference, {
  RUN_OUT_BRANCH_GROUPS
} from "./renderBackreference.ts";

export type LimitDetector = (
  input: string,
  start: number
) => RegExpExecArray | null | undefined;

const startsIgnoringCase = (
  capture: string,
  rest: string,
  isUnicode: boolean
) =>
  new RegExp(
    "^([\\s\\S]{" +
      String(oneUnitPerCharacter(rest, isUnicode).length) +
      "})\\n\\1",
    isUnicode ? "iu" : "i"
  ).test(rest + "\n" + capture);

const isRequiredTwice = (parts: readonly Part[], index: number) => {
  const quantifier = parts[index + 1];
  return isQuantifier(quantifier) && minimumOf(quantifier) > 1;
};

function isInsideLookahead(parts: readonly Part[], index: number) {
  let closed = 0;
  for (let before = index - 1; before >= 0; before--) {
    const part = parts[before];
    if (isBackreference(part)) continue;
    if (closesGroup(part)) closed++;
    else if (opensGroup(part)) {
      if (closed > 0) closed--;
      else if (part === LOOKAHEAD_OPENING) return true;
    }
  }
  return false;
}

const holdsAtEndOfInput = (parts: readonly Part[], index: number) => {
  const part = parts[index];
  return (
    isBackreference(part) ||
    isOptionalAtom(part) ||
    isQuantifier(part) ||
    part === END_ANCHOR ||
    parts[index + 1] === KLEENE_STAR
  );
};

function canFailAfter(parts: readonly Part[], index: number) {
  let opened = 0;
  let inLaterAlternative = false;
  for (let after = index + 1; after < parts.length; after++) {
    const part = parts[after];
    if (part === ALTERNATION) {
      if (opened === 0) inLaterAlternative = true;
    } else if (part === GROUP_CLOSING || part === DISJUNCTION_TO_END_OF_INPUT) {
      if (opened > 0) {
        opened--;
        continue;
      }
      inLaterAlternative = false;
      if (isRequiredTwice(parts, after)) return true;
    } else if (!isBackreference(part) && opensGroup(part)) opened++;
    else if (!inLaterAlternative && !holdsAtEndOfInput(parts, after))
      return true;
  }
  return false;
}

const canRunOutThenFail = (parts: readonly Part[], index: number) =>
  isInsideLookahead(parts, index) ||
  isRequiredTwice(parts, index) ||
  canFailAfter(parts, index);

const LONGEST_UNROLLED = 64;

function upToOnePast(limit: number) {
  const unrolled = Math.min(limit, LONGEST_UNROLLED);
  return (
    "[\\s\\S]".repeat(unrolled + 1) +
    "[\\s\\S]{0," +
    String(limit - unrolled) +
    "}|[\\s\\S]{0," +
    String(unrolled) +
    "}"
  );
}

export default function buildLimitDetector(
  parts: readonly Part[],
  rawLookarounds: RawLookarounds,
  flags: string,
  limit: number,
  partialLengths: readonly number[],
  backreferences: readonly Backreference[]
): LimitDetector | null {
  if (
    backreferences.some((backreference) =>
      canRunOutThenFail(parts, parts.indexOf(backreference))
    )
  )
    return null;
  const groupsBefore = groupsOpenedBefore(parts, rawLookarounds);
  const beginningGroups = new Map<number, number>();
  const openingsRead = new Map<Part, readonly number[]>();
  for (const backreference of backreferences) {
    const isGroupRead = isNumericBackreference(backreference)
      ? (_: string, index: number) =>
          groupsBefore[index] + 1 === backreference.ref
      : (opening: string) =>
          opening !== "(" &&
          decodeGroupName(groupNameOf(opening)) ===
            decodeGroupName(backreference.ref);
    const openings: number[] = [];
    parts.forEach((part, index) => {
      if (
        !isBackreference(part) &&
        isCapturingGroupOpening(part) &&
        isGroupRead(part, index)
      ) {
        openings.push(index);
        beginningGroups.set(index, 0);
      }
    });
    openingsRead.set(backreference, openings);
  }

  const runOutGroupsAt = (index: number) =>
    partialLengths[index] > 0 ? RUN_OUT_BRANCH_GROUPS : 0;
  const shiftForGroup = shiftForGroupOf(
    groupsBefore,
    (index) =>
      runOutGroupsAt(index) +
      (openingsRead.has(parts[index]) || beginningGroups.has(index) ? 1 : 0)
  );

  const hiddenGroups: number[] = [];
  const restGroups: [number, Backreference][] = [];
  const recordsBeginning: boolean[] = [];
  let rawLookaroundCount = 0;
  const source = parts.map((part, index) => {
    const hide = () => {
      const group = groupsBefore[index + 1] + hiddenGroups.length + 1;
      hiddenGroups.push(group);
      return group;
    };
    if (isBackreference(part)) {
      const token = renumberedToken(part, shiftForGroup);
      const firstGroup = groupsBefore[index + 1] + hiddenGroups.length + 1;
      for (let count = runOutGroupsAt(index); count > 0; count--) hide();
      const openings = openingsRead.get(part);
      let pastLimit = "";
      if (openings !== undefined) {
        const restGroup = hide();
        restGroups.push([restGroup, part]);
        pastLimit =
          "(?!" +
          token +
          ")" +
          openings
            .map(
              (opening) =>
                "(?=\\" + String(beginningGroups.get(opening)) + ")"
            )
            .join("") +
          "(?=([\\s\\S]{" +
          String(limit + 1) +
          "}[\\s\\S]*))\\" +
          String(restGroup) +
          "|";
      }
      return renderBackreference(
        token,
        partialLengths[index],
        () => firstGroup,
        () => "",
        pastLimit
      );
    }
    if (isRawLookaround(part)) {
      const info = rawLookarounds[rawLookaroundCount++];
      return info
        ? renumberRawBackreferences(part, info, shiftForGroup)
        : part;
    }
    if (closesGroup(part))
      return (recordsBeginning.pop() ? GROUP_CLOSING : "") + part;
    if (!opensGroup(part)) return part;
    const recorded = beginningGroups.has(index);
    recordsBeginning.push(recorded);
    if (!recorded) return part;
    beginningGroups.set(index, hide());
    return part + "(?=(" + upToOnePast(limit) + "))" + OPTIONAL_ATOM_OPENING;
  });
  const regex = new RegExp(source.join(""), flags);

  return (input, start) => {
    const match = execFrom(regex, input, start);
    if (match === null) return undefined;
    const passed = restGroups.find(([group]) => match[group]);
    if (passed === undefined) return undefined;
    const [restGroup, backreference] = passed;
    const rest = match[restGroup];
    const capture = (isNumericBackreference(backreference)
      ? match[backreference.ref + shiftForGroup[backreference.ref]]
      : match.groups?.[decodeGroupName(backreference.ref)]) as string;
    const startsWithRest =
      capture.length > rest.length &&
      (backreference.caseInsensitive
        ? startsIgnoringCase(
            capture,
            rest,
            regex.unicode || regex.unicodeSets
          )
        : capture.startsWith(rest));
    return startsWithRest ? withoutHiddenGroups(match, hiddenGroups, 1) : null;
  };
}
