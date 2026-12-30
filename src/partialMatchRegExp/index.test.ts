import { describe, it, expect } from "vitest";
import PartialMatchRegExp from "./index.ts";
import features from "../features/index.ts";
import hitEnd from "../hitEnd/index.ts";
import { compiledOf } from "./partialMatchInternals.ts";

describe("PartialMatchRegExp", () => {
  it("is an instance of RegExp", () => {
    expect(new PartialMatchRegExp(/abc/)).toBeInstanceOf(RegExp);
  });

  it("keeps its name and the multiline caret rules through Symbol.species", () => {
    const partial = new PartialMatchRegExp(/^b/gm);
    expect(PartialMatchRegExp.name).toBe("PartialMatchRegExp");
    expect("a\nb".split(partial)).toEqual(["a\n", ""]);
    expect(
      [..."a\nb\nab\n".matchAll(partial)].map((match) => match.index)
    ).toEqual([2, 7]);
  });

  it("passes flags through from a RegExp argument", () => {
    expect(new PartialMatchRegExp(/abc/d).hasIndices).toBe(true);
    expect(new PartialMatchRegExp(/abc/g).global).toBe(true);
    expect(new PartialMatchRegExp(/abc/i).ignoreCase).toBe(true);
    expect(new PartialMatchRegExp(/abc/m).multiline).toBe(true);
    expect(new PartialMatchRegExp(/abc/s).dotAll).toBe(true);
    expect(new PartialMatchRegExp(/abc/u).unicode).toBe(true);
    expect(new PartialMatchRegExp(/abc/v).unicodeSets).toBe(true);
    expect(new PartialMatchRegExp(/abc/y).sticky).toBe(true);
    expect(new PartialMatchRegExp(/abc/gi).global).toBe(true);
    expect(new PartialMatchRegExp(/abc/gi).ignoreCase).toBe(true);
    expect(new PartialMatchRegExp(/abc/i, "m").ignoreCase).toBe(false);
    expect(new PartialMatchRegExp(/abc/i, "m").multiline).toBe(true);
  });

  it("applies the flags argument when pattern is a string", () => {
    expect(new PartialMatchRegExp("abc").ignoreCase).toBe(false);
    expect(new PartialMatchRegExp("abc", "d").hasIndices).toBe(true);
    expect(new PartialMatchRegExp("abc", "i").ignoreCase).toBe(true);
    expect(new PartialMatchRegExp("abc", "m").multiline).toBe(true);
    expect(new PartialMatchRegExp("abc", "s").dotAll).toBe(true);
    expect(new PartialMatchRegExp("abc", "u").unicode).toBe(true);
    expect(new PartialMatchRegExp("abc", "v").unicodeSets).toBe(true);
    expect(new PartialMatchRegExp("abc", "y").sticky).toBe(true);
    expect(new PartialMatchRegExp("abc", "g").global).toBe(true);
    expect(new PartialMatchRegExp("abc", "gi").global).toBe(true);
    expect(new PartialMatchRegExp("abc", "gi").ignoreCase).toBe(true);
  });

  describe("features", () => {
    it("returns the same set on every call for an instance", () => {
      const partial = new PartialMatchRegExp(/^a/);
      expect(features(partial)).toBe(features(partial));
    });

    it("names the features of a frozen instance", () => {
      const partial = Object.freeze(new PartialMatchRegExp(/^a/));
      expect(features(partial)).toEqual(
        new Set(["patternCharacter", "startAnchor"])
      );
      expect(features(partial)).toBe(features(partial));
    });

    it("reports only 'patternCharacter' for a plain literal pattern", () => {
      expect(features(new PartialMatchRegExp(/foo/))).toEqual(
        new Set(["patternCharacter"])
      );
    });

    it("detects a top-level ^ as a start anchor", () => {
      expect(features(new PartialMatchRegExp(/^foo/))).toContain("startAnchor");
    });

    it("detects a top-level $ as an end anchor", () => {
      expect(features(new PartialMatchRegExp(/foo$/))).toContain("endAnchor");
    });

    it("does not mistake a character class's ^/$ for an anchor", () => {
      const reported = features(new PartialMatchRegExp(/[^a$bc]/));
      expect(reported).not.toContain("startAnchor");
      expect(reported).not.toContain("endAnchor");
    });

    it("does not mistake nested v-flag character classes for a closed class", () => {
      const dollar = features(new PartialMatchRegExp(/[[a-z]$]/v));
      expect(dollar).not.toContain("endAnchor");
      const caret = features(new PartialMatchRegExp(/[[a-z]^]/v));
      expect(caret).not.toContain("startAnchor");
    });

    it("detects a ^ that isn't at the start of the pattern", () => {
      expect(features(new PartialMatchRegExp(/foo^bar/))).toContain(
        "startAnchor"
      );
    });

    it("detects a $ that isn't at the end of the pattern", () => {
      expect(features(new PartialMatchRegExp(/foo$bar/))).toContain("endAnchor");
    });

    it("detects a ^ inside an alternation branch, a realistic multiline-style shape", () => {
      expect(features(new PartialMatchRegExp(/foo|^bar/))).toContain(
        "startAnchor"
      );
    });

    it("detects a ^ inside a non-capturing group used as a line-start alternative", () => {
      expect(features(new PartialMatchRegExp(/(?:^|\n)ERROR/))).toContain(
        "startAnchor"
      );
    });

    it("detects a top-level \\b as a word boundary", () => {
      expect(features(new PartialMatchRegExp(/\bfoo/))).toContain(
        "wordBoundary"
      );
    });

    it("detects a top-level \\B as a non-word-boundary", () => {
      expect(features(new PartialMatchRegExp(/foo\B/))).toContain(
        "nonWordBoundary"
      );
    });

    it("does not mistake a [\\b] backspace character class for a word boundary", () => {
      const reported = features(new PartialMatchRegExp(/[\b]/));
      expect(reported).not.toContain("wordBoundary");
      expect(reported).not.toContain("nonWordBoundary");
    });

    it("detects a positive lookahead", () => {
      expect(features(new PartialMatchRegExp(/foo(?=bar)/))).toContain(
        "lookahead"
      );
    });

    it("detects a negative lookahead", () => {
      expect(features(new PartialMatchRegExp(/foo(?!bar)/))).toContain(
        "negativeLookahead"
      );
    });

    it("does not mistake a positive lookahead for a negative one", () => {
      expect(features(new PartialMatchRegExp(/foo(?=bar)/))).not.toContain(
        "negativeLookahead"
      );
    });

    it("detects a positive lookbehind", () => {
      expect(features(new PartialMatchRegExp(/(?<=foo)bar/))).toContain(
        "lookbehind"
      );
    });

    it("detects a negative lookbehind", () => {
      expect(features(new PartialMatchRegExp(/(?<!foo)bar/))).toContain(
        "negativeLookbehind"
      );
    });

    it("does not mistake a positive lookbehind for a negative one", () => {
      expect(features(new PartialMatchRegExp(/(?<=foo)bar/))).not.toContain(
        "negativeLookbehind"
      );
    });

    it("detects a named capturing group as both namedGroup and capturingGroup", () => {
      const reported = features(new PartialMatchRegExp(/(?<name>foo)/));
      expect(reported).toContain("namedGroup");
      expect(reported).toContain("capturingGroup");
      expect(reported).not.toContain("lookbehind");
      expect(reported).not.toContain("negativeLookbehind");
    });

    it("detects a plain capturing group, without namedGroup", () => {
      const reported = features(new PartialMatchRegExp(/(foo)/));
      expect(reported).toContain("capturingGroup");
      expect(reported).not.toContain("namedGroup");
    });

    it("gives every feature outside unicode sets its own bit", () => {
      const everyFeatureOutsideUnicodeSets =
        /^(?<name>a)\k<name>(b)\1o+[c-d]\d\n\cA\x41\u0041q\.(?:e)(?i:f)(?i-s:g)\bh\Bi(?=j)(?!(k))(?<=l)(?<!m)|n$/;

      expect(
        features(new PartialMatchRegExp(everyFeatureOutsideUnicodeSets))
      ).toEqual(
        new Set([
          "patternCharacter",
          "startAnchor",
          "endAnchor",
          "wordBoundary",
          "nonWordBoundary",
          "lookahead",
          "negativeLookahead",
          "lookbehind",
          "negativeLookbehind",
          "backreference",
          "namedBackreference",
          "namedGroup",
          "capturingGroup",
          "lookaroundCapture",
          "nonCapturingGroup",
          "modifierGroup",
          "modifierGroupWithRemoval",
          "characterClass",
          "disjunction",
          "quantifier",
          "characterClassEscape",
          "controlEscape",
          "controlLetterEscape",
          "hexEscapeSequence",
          "unicodeEscapeSequence",
          "otherEscape"
        ])
      );
    });

    it("gives every unicode sets feature its own bit", () => {
      const everyUnicodeSetsFeature =
        /[[a-z]&&[b-c]][\p{ASCII}--\p{Lowercase}]\p{Letter}/v;

      expect(features(new PartialMatchRegExp(everyUnicodeSetsFeature))).toEqual(
        new Set([
          "characterClass",
          "nestedCharacterClass",
          "classIntersection",
          "classSubtraction",
          "unicodePropertyEscape"
        ])
      );
    });

    it("detects a capturing group inside a positive lookahead", () => {
      expect(features(new PartialMatchRegExp(/a(?=(b))/))).toContain(
        "lookaroundCapture"
      );
    });

    it("detects a capturing group nested deeper inside a lookahead", () => {
      expect(
        features(new PartialMatchRegExp(/a(?=(?:b(?:x|(c))d|b))/))
      ).toContain("lookaroundCapture");
    });

    it("detects a capturing group inside a negative lookahead", () => {
      expect(features(new PartialMatchRegExp(/a(?!(b))/))).toContain(
        "lookaroundCapture"
      );
    });

    it("detects a capturing group inside a positive lookbehind", () => {
      expect(features(new PartialMatchRegExp(/(?<=(a))b/))).toContain(
        "lookaroundCapture"
      );
    });

    it("detects a capturing group inside a negative lookbehind", () => {
      expect(features(new PartialMatchRegExp(/(?<!(a))b/))).toContain(
        "lookaroundCapture"
      );
    });

    it("detects a named capturing group inside a lookaround", () => {
      const reported = features(new PartialMatchRegExp(/(?=(?<name>a))/));
      expect(reported).toContain("lookaroundCapture");
      expect(reported).toContain("namedGroup");
      expect(reported).toContain("capturingGroup");
    });

    it("detects a capturing group inside a modifier group inside a lookaround", () => {
      expect(features(new PartialMatchRegExp(/(?=(?i:(a)))/))).toContain(
        "lookaroundCapture"
      );
    });

    it("detects a capturing group inside a lookaround nested in a lookaround", () => {
      expect(features(new PartialMatchRegExp(/(?=(?<!(a))b)/))).toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group that precedes a lookaround", () => {
      expect(features(new PartialMatchRegExp(/(\w+)(?= END)/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group that follows a lookaround", () => {
      expect(features(new PartialMatchRegExp(/(?=a)(b)/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group that follows a nested lookaround", () => {
      expect(features(new PartialMatchRegExp(/(?:(?=a)(b))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a lookaround nested inside a capturing group", () => {
      expect(features(new PartialMatchRegExp(/(a(?=b))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a lookaround containing only a non-capturing group", () => {
      const reported = features(new PartialMatchRegExp(/(?=(?:x))/));
      expect(reported).toContain("nonCapturingGroup");
      expect(reported).not.toContain("lookaroundCapture");
    });

    it("does not report a capturing group without any lookaround", () => {
      expect(features(new PartialMatchRegExp(/(a)/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group inside a modifier group", () => {
      expect(features(new PartialMatchRegExp(/(?i:(a))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group inside a remove-only modifier group", () => {
      expect(features(new PartialMatchRegExp(/(?-s:(a))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group nested inside a named group", () => {
      expect(features(new PartialMatchRegExp(/(?<name>(a))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a named group nested inside a named group", () => {
      expect(
        features(new PartialMatchRegExp(/(?<outer>x(?<inner>y))/))
      ).not.toContain("lookaroundCapture");
    });

    it("does not report a capturing group nested inside a non-capturing group", () => {
      expect(features(new PartialMatchRegExp(/(?:(a))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not report a capturing group nested inside a capturing group", () => {
      expect(features(new PartialMatchRegExp(/((a))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not mistake a lookaround's character class ( for a capturing group", () => {
      expect(features(new PartialMatchRegExp(/(?=[(])/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("does not mistake a lookaround's escaped ( for a capturing group", () => {
      expect(features(new PartialMatchRegExp(/(?=\(a\))/))).not.toContain(
        "lookaroundCapture"
      );
    });

    it("detects a non-capturing group", () => {
      expect(features(new PartialMatchRegExp(/(?:foo)/))).toContain(
        "nonCapturingGroup"
      );
    });

    it("detects an add-only modifier group", () => {
      expect(features(new PartialMatchRegExp(/(?i:foo)/))).toContain(
        "modifierGroup"
      );
    });

    it("detects an add-and-remove modifier group, distinct from add-only", () => {
      const reported = features(new PartialMatchRegExp(/(?i-s:foo)/));
      expect(reported).toContain("modifierGroupWithRemoval");
      expect(reported).not.toContain("modifierGroup");
    });

    it("detects a modifier group with an empty removal list as add-only", () => {
      const reported = features(new PartialMatchRegExp(new RegExp("(?i-:foo)")));
      expect(reported).toContain("modifierGroup");
      expect(reported).not.toContain("modifierGroupWithRemoval");
    });

    it("detects a remove-only modifier group as add-and-remove", () => {
      expect(features(new PartialMatchRegExp(/(?-s:foo)/))).toContain(
        "modifierGroupWithRemoval"
      );
    });

    it("detects a character class", () => {
      expect(features(new PartialMatchRegExp(/[a-z]/))).toContain(
        "characterClass"
      );
    });

    it("detects a nested character class under the v flag", () => {
      expect(features(new PartialMatchRegExp(/[[a-z]$]/v))).toContain(
        "nestedCharacterClass"
      );
    });

    it("does not report a nested character class without the v flag", () => {
      expect(features(new PartialMatchRegExp(/[a-z]/))).not.toContain(
        "nestedCharacterClass"
      );
    });

    it("detects the && intersection operator under the v flag", () => {
      expect(
        features(new PartialMatchRegExp(/[\p{Lowercase}&&\p{Script=Greek}]/v))
      ).toContain("classIntersection");
    });

    it("detects the -- subtraction operator under the v flag", () => {
      expect(
        features(new PartialMatchRegExp(/[\p{Lowercase}--\p{ASCII}]/v))
      ).toContain("classSubtraction");
    });

    it("does not mistake a plain range's single - for a subtraction operator", () => {
      expect(features(new PartialMatchRegExp(/[a-z]/v))).not.toContain(
        "classSubtraction"
      );
    });

    it("does not mistake an escaped & or - for a set operator", () => {
      const ampersand = features(new PartialMatchRegExp(/[\&\&]/v));
      expect(ampersand).not.toContain("classIntersection");
      const dash = features(new PartialMatchRegExp(/[\-\-]/v));
      expect(dash).not.toContain("classSubtraction");
    });

    it("does not report a set operator without the v flag", () => {
      expect(features(new PartialMatchRegExp(/[a&&b]/))).not.toContain(
        "classIntersection"
      );
    });

    it("detects disjunction", () => {
      expect(features(new PartialMatchRegExp(/foo|bar/))).toContain(
        "disjunction"
      );
    });

    it("detects quantifiers, both symbolic and bounded", () => {
      expect(features(new PartialMatchRegExp(/a+/))).toContain("quantifier");
      expect(features(new PartialMatchRegExp(/a*/))).toContain("quantifier");
      expect(features(new PartialMatchRegExp(/a{2}/))).toContain("quantifier");
      expect(features(new PartialMatchRegExp(/a{2,}/))).toContain("quantifier");
      expect(features(new PartialMatchRegExp(/a{2,4}/))).toContain("quantifier");
    });

    it("does not mistake a literal, unclosed { for a quantifier", () => {
      expect(features(new PartialMatchRegExp(/a{/))).not.toContain("quantifier");
      expect(features(new PartialMatchRegExp(/a{2/))).not.toContain(
        "quantifier"
      );
      expect(features(new PartialMatchRegExp(/a{2,4/))).not.toContain(
        "quantifier"
      );
    });

    it("detects a numbered backreference, distinct from a named one", () => {
      const reported = features(new PartialMatchRegExp(/(a)\1/));
      expect(reported).toContain("backreference");
      expect(reported).not.toContain("namedBackreference");
    });

    it("detects a named backreference, distinct from a numbered one", () => {
      const reported = features(new PartialMatchRegExp(/(?<a>x)\k<a>/));
      expect(reported).toContain("namedBackreference");
      expect(reported).not.toContain("backreference");
    });

    it("does not mistake an unresolvable \\k for a backreference", () => {
      const reported = features(new PartialMatchRegExp(/\k/));
      expect(reported).not.toContain("backreference");
      expect(reported).not.toContain("namedBackreference");
    });

    it("detects unicode property escapes under the u/v flags", () => {
      expect(features(new PartialMatchRegExp(/\p{Letter}/u))).toContain(
        "unicodePropertyEscape"
      );
    });

    it("does not mistake \\p for a property escape without the u/v flag", () => {
      expect(features(new PartialMatchRegExp(/\p/))).not.toContain(
        "unicodePropertyEscape"
      );
    });

    it("detects a control letter escape (\\cX), distinct from controlEscape", () => {
      const reported = features(new PartialMatchRegExp(/\cA/));
      expect(reported).toContain("controlLetterEscape");
      expect(reported).not.toContain("controlEscape");
    });

    it("detects control escapes (\\f\\n\\r\\t\\v), distinct from \\cX", () => {
      for (const source of ["\\f", "\\n", "\\r", "\\t", "\\v"]) {
        const reported = features(new PartialMatchRegExp(new RegExp(source)));
        expect(reported).toContain("controlEscape");
        expect(reported).not.toContain("controlLetterEscape");
        expect(reported).not.toContain("otherEscape");
      }
    });

    it("detects a hex escape sequence", () => {
      expect(features(new PartialMatchRegExp(/\x41/))).toContain(
        "hexEscapeSequence"
      );
    });

    it("detects a unicode escape sequence", () => {
      const pattern = /\u0041/;
      expect(features(new PartialMatchRegExp(pattern))).toContain(
        "unicodeEscapeSequence"
      );
    });

    it("detects character class escapes, distinct from other escapes", () => {
      for (const source of ["\\d", "\\D", "\\w", "\\W", "\\s", "\\S"]) {
        const reported = features(new PartialMatchRegExp(new RegExp(source)));
        expect(reported).toContain("characterClassEscape");
        expect(reported).not.toContain("otherEscape");
      }
    });

    it("detects any other escape as otherEscape", () => {
      expect(features(new PartialMatchRegExp(/\./))).toContain("otherEscape");
    });

    it("detects a plain literal character", () => {
      expect(features(new PartialMatchRegExp(/foo/))).toContain(
        "patternCharacter"
      );
    });

    it("does not mistake escaped, literal lookaround-shaped text for real syntax", () => {
      expect(features(new PartialMatchRegExp(/\(\?!\)/))).not.toContain(
        "negativeLookahead"
      );
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/flags
  describe("supporting flags", () => {
    it("should preserve the flags of the original regex", () => {
      let input = /hello world/dgimsuy;
      let partial = new PartialMatchRegExp(input);
      expect(partial.flags).toEqual(input.flags);

      input = /hello world/dgimsvy;
      partial = new PartialMatchRegExp(input);
      expect(partial.flags).toEqual(input.flags);
    });

    it("should advance lastIndex past the match when the sticky flag is set", () => {
      const partial = new PartialMatchRegExp(/ab/y);
      expect(partial.exec("abcd")).toMatchAt({ match: "ab", index: 0 });
      expect(partial.lastIndex).toBe(2);
    });

    it("should respect an externally set lastIndex when the global flag is set", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      partial.lastIndex = 0;
      expect(partial.exec("abxyab")).toMatchAt({ match: "ab", index: 0 });
      expect(partial.lastIndex).toBe(2);
    });

    it("should respect an externally set lastIndex when the sticky flag is set", () => {
      const partial = new PartialMatchRegExp(/ab/y);
      partial.lastIndex = 4;
      expect(partial.exec("abxyab")).toMatchAt({ match: "ab", index: 4 });
      expect(partial.lastIndex).toBe(6);
    });

    it("should support combining the global and sticky flags", () => {
      const partial = new PartialMatchRegExp(/ab/gy);
      expect(partial.global).toBe(true);
      expect(partial.sticky).toBe(true);
      expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
    });
  });

  describe("lastIndex, and a frozen instance, as native RegExp treats them", () => {
    it.each([
      ["ab", "", "xab"],
      ["ab", "", "xa"],
      ["^ab", "", "x"],
      ["ab", "i", "XAB"],
      ["^ab", "m", "x"],
      ["ab", "d", "xab"],
      ["(a)\\1", "", "a"],
      ["^(a)\\1", "", "x"]
    ])("leaves lastIndex 5 alone for /%s/%s on %j", (source, flags, input) => {
      const partial = new PartialMatchRegExp(source, flags);
      const native = new RegExp(source, flags);
      partial.lastIndex = native.lastIndex = 5;
      partial.exec(input);
      native.exec(input);
      expect(partial.lastIndex).toBe(native.lastIndex);
    });

    it.each<[string, string, { match: string; index: number } | null, boolean]>([
      ["ab", "xab", { match: "ab", index: 1 }, false],
      ["ab", "xa", { match: "a", index: 1 }, true],
      ["^ab", "x", null, false],
      ["(a)\\1", "a", { match: "a", index: 0 }, true]
    ])(
      "runs exec() and hitEnd() on a frozen instance of /%s/ on %j",
      (source, input, expected, readEnd) => {
        const partial = Object.freeze(new PartialMatchRegExp(source));
        const match = partial.exec(input);
        if (expected === null) expect(match).toBeNull();
        else expect(match).toMatchAt(expected);
        expect(match !== null && hitEnd(partial, match)).toBe(readEnd);
      }
    );

    it.each([
      ["ab", "g", "xab"],
      ["ab", "y", "ab"],
      ["^ab", "g", "x"],
      ["(a)\\1", "g", "a"]
    ])(
      "throws as native RegExp does on a frozen instance of /%s/%s",
      (source, flags, input) => {
        const native = Object.freeze(new RegExp(source, flags));
        expect(() => native.exec(input)).toThrow(TypeError);
        const partial = Object.freeze(new PartialMatchRegExp(source, flags));
        expect(() => partial.exec(input)).toThrow(TypeError);
      }
    );
  });

  describe("an engine that gives up and returns null, as JavaScriptCore does past its backtracking limit", () => {
    const givingUp = (source: string, flags = "") => {
      const partial = new PartialMatchRegExp(source, flags);
      const compiled = compiledOf(partial);
      compiled.regex.exec = () => null;
      return partial;
    };

    it.each([
      ["ab", ""],
      ["ab", "g"],
      ["ab", "m"],
      ["(a)\\1+", ""],
      ["(a)\\1+(?<=b)", ""],
      ["(?=(y))\\1z", ""],
      ["(?=(x))(x)\\2?y", ""],
      ["a(?=b)|\\b|$", ""]
    ])(
      "throws a RangeError from /%s/%s, which matches at least the end of the input",
      (source, flags) => {
        const partial = givingUp(source, flags);
        expect(() => partial.exec("xyz")).toThrow(RangeError);
        expect(() => partial.test("xyz")).toThrow(RangeError);
        expect(() => "xyz".match(partial)).toThrow(RangeError);
        expect(() => "xyz".replace(partial, "-")).toThrow(RangeError);
      }
    );

    it.each([
      ["", 0, "ab", ["ab", "a"], 0],
      ["g", 2, "abab", ["ab", "a"], 4],
      ["g", -1, "abab", ["ab", "a"], 2]
    ])(
      "returns a native match where the search starts and a backreference reads a lookahead's capture, with flags %j from %i in %j",
      (flags, start, input, expected, lastIndex) => {
        const partial = givingUp("(?=(a))\\1b", flags);
        partial.lastIndex = start;
        const match = partial.exec(input);
        expect(match && Array.from(match)).toEqual(expected);
        expect(match?.index).toBe(Math.max(0, start));
        expect(partial.lastIndex).toBe(lastIndex);
      }
    );

    it.each([
      ["finds a later match", "xab"],
      ["finds nothing", "xyz"]
    ])(
      "throws, and leaves lastIndex where it was, where the native pattern %s",
      (_, input) => {
        const partial = givingUp("(?=(a))\\1b", "g");
        partial.lastIndex = -1;
        expect(() => partial.exec(input)).toThrow(RangeError);
        expect(partial.lastIndex).toBe(-1);
      }
    );

    it("throws once lastIndex reaches the end of the input under g", () => {
      const partial = givingUp("ab", "g");
      partial.lastIndex = 3;
      expect(() => partial.exec("xyz")).toThrow(RangeError);
    });

    it.each([
      ["^ab", ""],
      ["^ab", "m"],
      ["a(?=^)", ""],
      ["(?<!^)a", ""],
      ["ab", "y"],
      ["ab", "gy"]
    ])(
      "returns null from /%s/%s, which can fail before the end of the input",
      (source, flags) => {
        expect(givingUp(source, flags).exec("xyz")).toBeNull();
      }
    );

    it("returns null where lastIndex is past the end of the input under g", () => {
      const partial = givingUp("ab", "g");
      partial.lastIndex = 4;
      expect(partial.exec("xyz")).toBeNull();
    });

    it("leaves lastIndex where it was when it throws, as V8 does when its stack overflows", () => {
      const partial = givingUp("ab", "g");
      partial.lastIndex = 2;
      expect(() => partial.exec("xyz")).toThrow(RangeError);
      expect(partial.lastIndex).toBe(2);
    });

    it("throws where lastIndex is past the end of the input without g, which ignores it", () => {
      const partial = givingUp("ab");
      partial.lastIndex = 4;
      expect(() => partial.exec("xyz")).toThrow(RangeError);
    });

    it("measures a number passed as the input as the text it's read as", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      partial.lastIndex = 6;
      expect(partial.exec(12345 as unknown as string)).toBeNull();
    });

    it("reads the input as text once, so a match that isn't there isn't taken for giving up", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      partial.lastIndex = 2;
      const texts = ["x", "xxxx"];
      const input = { toString: () => texts.shift() };
      expect(partial.exec(input as unknown as string)).toBeNull();
      expect(texts).toEqual(["xxxx"]);
    });

    it("reads lastIndex as a number once, so a match that isn't there isn't taken for giving up", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      const starts = [4, 0];
      partial.lastIndex = {
        valueOf: () => starts.shift()
      } as unknown as number;
      expect(partial.exec("xyz")).toBeNull();
      expect(starts).toEqual([0]);
    });

    it("throws where a fractional lastIndex rounds down to the end of the input under g", () => {
      const partial = givingUp("ab", "g");
      partial.lastIndex = 3.9;
      expect(() => partial.exec("xyz")).toThrow(RangeError);
      expect(partial.lastIndex).toBe(3.9);
    });

    it.each([
      ["ab", ""],
      ["ab", "g"],
      ["(ab)\\1+", ""],
      ["(ab)\\1+", "g"]
    ])(
      "converts lastIndex to a number as native does, throwing where it can't, from /%s/%s",
      (source, flags) => {
        for (const regex of [
          new RegExp(source, flags),
          new PartialMatchRegExp(source, flags)
        ]) {
          regex.lastIndex = Symbol() as unknown as number;
          expect(() => regex.exec("abab")).toThrow(TypeError);
        }
      }
    );

    it.each([
      ["ab", ""],
      ["ab", "g"],
      ["(ab)\\1+", ""],
      ["(ab)\\1+", "g"]
    ])(
      "throws a RangeError from a frozen /%s/%s, whose lastIndex can't be written",
      (source, flags) => {
        const partial = Object.freeze(givingUp(source, flags));
        expect(() => partial.exec("xyz")).toThrow(RangeError);
      }
    );

    it("splits as native does, through a sticky copy that fails at every other place", () => {
      expect("a,b,".split(new PartialMatchRegExp(/,/))).toEqual(
        "a,b,".split(/,/)
      );
    });

    it.each([
      ["a(b^)", "a"],
      ["(?:a|b){3}^", "x"],
      ["a(?=^)", "a"],
      ["^ab", "x"]
    ])(
      "keeps the null a pattern with a caret returns where nothing gave up, /%s/ on %j",
      (source, input) => {
        expect(new PartialMatchRegExp(source).exec(input)).toBeNull();
      }
    );
  });

  describe("validation via test()", () => {
    it("should return false from test() for a string that is not a viable prefix", () => {
      const partial = new PartialMatchRegExp(/^foo/);
      expect(partial.test("bar")).toBe(false);
      expect(partial.test("xyz")).toBe(false);
    });

    it("should return true from test() for a viable prefix of the pattern", () => {
      const partial = new PartialMatchRegExp(/^foobar/);
      expect(partial.test("f")).toBe(true);
      expect(partial.test("foo")).toBe(true);
      expect(partial.test("foobar")).toBe(true);
    });

    it("should return true from test('') when the original pattern matches empty", () => {
      expect(new PartialMatchRegExp(/^a*/).test("")).toBe(true);
      expect(new PartialMatchRegExp(/^x?$/).test("")).toBe(true);
      expect(new PartialMatchRegExp(/^$/).test("")).toBe(true);
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Literal_character
  describe("literal character expressions", () => {
    const string = "hello world";
    const input = new RegExp(string);
    const partial = new PartialMatchRegExp(input);

    it("should support partial matching of literal character expressions", () => {
      expect(partial).toMatchPartially({ characters: string.split("") });
    });

    it("should support a complete match with extra literal character content as a suffix", () => {
      const result = partial.exec(string + " more");
      expect(result).toMatchAt({ match: string, index: 0 });
    });

    it("should support a complete match with extra literal character content as a prefix", () => {
      const result = partial.exec("more " + string);
      expect(result).toMatchAt({ match: string, index: "more ".length });
    });

    it("should not match with inputs that are not a prefix of the expression", () => {
      expect(partial.exec("ello world")).toNotMatch();
    });

    it("should support open brace that does not form part of an occurrences quantifier", () => {
      const string = "hello{world";
      const partial = new PartialMatchRegExp(new RegExp(string));
      const result = partial.exec(string);
      expect(result).toMatchAt({ match: string, index: 0 });
    });

    it("should partially match an open brace when an occurrences quantifier appears later", () => {
      const input = /a{b}c{1}/;
      const partial = new PartialMatchRegExp(input);
      expect(partial.exec("a{")).toMatchAt({
        match: "a{",
        index: 0
      });
    });

    it("should support partial matching of grapheme clusters", () => {
      const input = /ásuffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "́", ..."suffix".split("")]
      });
    });

    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Literal_character
    describe("astral plane characters", () => {
      it("should support partial matching of literal astral plane characters in unicode mode (with caveat that surrogate pairs do not match independently)", () => {
        const input = /😀suffix/u;
        const partial = new PartialMatchRegExp(input);
        expect(partial).toMatchPartially({
          characters: ["😀", ..."suffix".split("")] // "😀".length === 2
        });
      });

      it("should support partial matching of literal astral plane characters in unicodeSets mode (with caveat that surrogate pairs do not match independently)", () => {
        const input = /😀suffix/v;
        const partial = new PartialMatchRegExp(input);
        expect(partial).toMatchPartially({
          characters: ["😀", ..."suffix".split("")]
        });
      });

      it("should support partial matching of individual surrogate code units of literal astral plane characters, in non-unicode mode", () => {
        const input = /😀suffix/;
        const partial = new PartialMatchRegExp(input);
        expect(partial).toMatchPartially({
          characters: [..."😀".split(""), ..."suffix".split("")]
        });
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Wildcard
  describe("wildcard expressions", () => {
    it("should support partial matching of wildcards", () => {
      const input = /a.suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "x", ..."suffix".split("")]
      });

      expect(partial.exec("absuffix")).toMatchAt({
        match: "absuffix",
        index: 0
      });
      expect(partial.exec("a\nsuffix")).toNotMatch();
    });

    it("should support partial matching of utf-16 code units with wildcards, in non-unicode mode", () => {
      const input = /a..suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", ..."😄".split(""), ..."suffix".split("")]
      });
    });

    it("should support partial matching of unicode characters with wildcards, in unicode mode", () => {
      const input = /a.suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "😄", ..."suffix".split("")]
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Character_escape
  describe("character escape expressions", () => {
    it("should support partial matching of whitespace character escape expressions", () => {
      for (const character of ["\f", "\n", "\r", "\t", "\v"]) {
        const input = new RegExp(character + "+suffix");
        const partial = new PartialMatchRegExp(input);
        expect(partial).toMatchPartially({
          characters: [character, ..."suffix".split("")]
        });
      }
    });

    it("should support partial matching of control character escape expressions", () => {
      const input = /\cj\cMsuffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["\n", "\r", ..."suffix".split("")]
      });
    });

    it("should support partial matching of null character escape expressions", () => {
      const input = /\0suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["\0", ..."suffix".split("")]
      });
    });

    it("should support partial matching of hexadecimal character escape expressions", () => {
      const input = /\x61\x62\x63suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", ..."suffix".split("")]
      });
    });

    it("should support partial matching of utf-16 character escape expressions", () => {
      const input = /\u0061\u0062\u0063suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", ..."suffix".split("")]
      });
    });

    it("should support partial matching of unicode character escape expressions with braces", () => {
      const input = /\u{2622}suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["☢", ..."suffix".split("")]
      });
    });

    it("should support partial matching of astral plane character escape expressions with braces (with caveat that surrogate pairs do not match independently in unicode mode)", () => {
      const input = /\u{1F600}suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["😀", ..."suffix".split("")] // "😀".length === 2
      });
    });

    describe("surrogate escapes", () => {
      it.each(["u", "v"])(
        "should support partial matching of an astral plane character written as two utf-16 escapes, with the %s flag (with caveat that surrogate pairs do not match independently)",
        (flags) => {
          const partial = new PartialMatchRegExp("^\\ud83d\\ude00suffix", flags);
          expect(partial).toMatchPartially({
            characters: ["😀", ..."suffix".split("")]
          });
          expect(partial.exec("\ud83d")).toNotMatch();
        }
      );

      it("should support partial matching of individual surrogate code units of two utf-16 escapes, in non-unicode mode", () => {
        const partial = new PartialMatchRegExp("^\\ud83d\\ude00suffix");
        expect(partial).toMatchPartially({
          characters: [..."😀".split(""), ..."suffix".split("")]
        });
      });

      const sources = [
        "\\ud83d\\ude00",
        "\\uD83D\\uDE00",
        "\\ud800\\udc00",
        "\\udbff\\udfff",
        "\\ud83d\\ude00?",
        "\\ud83d\\ude00*",
        "\\ud83d\\ude00+",
        "\\ud83d\\ude00+?",
        "\\ud83d\\ude00{2}",
        "\\ud83d\\ude00{2,}",
        "(\\ud83d\\ude00)\\1",
        "(?=\\ud83d\\ude00).",
        "(?!\\ud83d\\ude00).",
        ".(?<=\\ud83d\\ude00)",
        "[\\ud83d\\ude00]",
        "\\ud83d\\u{de00}",
        "\\u{d83d}\\ude00",
        "\\ud83d\ude00",
        "\\ud83d",
        "\\ude00",
        "\\ud83d+",
        "\\ude00\\ud83d",
        "\\ud83d\\ud83d",
        "\\ud83d\\ud83d\\ude00",
        "\\ud83d\\ude00\\ude00",
        "\\ud83d\\u0061",
        "\\ud7ff\\udc00",
        "\\ud83d\\ue000",
        "\\\\ud83d\\ude00"
      ];
      const texts = [
        "😀",
        "😀😀",
        "😀😀😀",
        "\u{10000}",
        "\u{10ffff}",
        "\ud83d",
        "\ud83d\ud83d",
        "\ud83d😀",
        "😀\ude00",
        "\ude00",
        "\ude00\ude00",
        "\ude00\ud83d",
        "\ud83da",
        "\ud7ff\udc00",
        "\ud83d\ue000",
        "\\ud83d\ude00",
        "\ud83du{de00}",
        "u{d83d}\ude00",
        "a",
        ""
      ];

      it.each(
        ["", "i", "u", "iu", "v", "iv"].flatMap((flags) =>
          sources.map((source) => [source, flags] as const)
        )
      )("matches /^%s!/%s in full exactly where native RegExp does", (source, flags) => {
        const native = new RegExp(`^${source}!`, flags);
        const partial = new PartialMatchRegExp(native);
        for (const text of texts) {
          expect(partial.exec(text + "!?")).toEqual(native.exec(text + "!?"));
        }
      });

      it.each(["u", "v"])(
        "applies a quantifier to the whole pair of utf-16 escapes, with the %s flag",
        (flags) => {
          const partial = new PartialMatchRegExp("^\\ud83d\\ude00{3}!", flags);
          expect(partial).toMatchPartially({ characters: ["😀", "😀", "😀", "!"] });
          expect(partial.exec("😀!")).toNotMatch();
        }
      );

      it.each(["u", "v"])(
        "keeps a surrogate escape and a braced one as separate code points, with the %s flag",
        (flags) => {
          const partial = new PartialMatchRegExp("^\\ud83d\\u{de00}", flags);
          expect(partial).toMatchPartially({ characters: ["\ud83d"] });
          expect(partial.exec("😀")).toNotMatch();
        }
      );

      it("matches the characters of a braced escape after a surrogate one literally, in non-unicode mode", () => {
        const partial = new PartialMatchRegExp("^\\ud83d\\u{de00}");
        expect(partial).toMatchPartially({
          characters: ["\ud83d", ..."u{de00}".split("")]
        });
      });
    });

    it("should support partial matching of lone unicode property escape expressions", () => {
      const input = /\p{Lowercase_Letter}+suffix/u;
      const partial = new PartialMatchRegExp(input);
      const characters = [...Array<undefined>(26)].map((_, i) =>
        String.fromCharCode(97 + i)
      );
      expect(partial).toMatchPartially({
        characters: [...characters, ..."suffix".split("")]
      });
      expect(partial.exec("A")).toNotMatch();
    });

    it("should support partial matching of negated lone unicode property escape expressions", () => {
      const input = /\P{Uppercase_Letter}+suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["1", "a", "c", "-", "å", "ä", "ö", ..."suffix".split("")]
      });
      expect(partial.exec("A")).toNotMatch();
    });

    it("should support partial matching of unicode property escape expressions with key/value", () => {
      const input = /\p{General_Category=Letter}+suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "c", "å", "ä", "ö", ..."suffix".split("")]
      });
      expect(partial.exec("1")).toNotMatch();
    });

    it("should support partial matching of negated unicode property escape expressions with key/value", () => {
      const input = /\P{General_Category=Letter}+suffix/u;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["1", "_", "-", "!", "%", ..."suffix".split("")]
      });
      expect(partial.exec("A")).toNotMatch();
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions/Character_classes
  describe("character class expressions", () => {
    [
      {
        input: /[abc]suffix/,
        chars: ["a", "b", "c"]
      },
      {
        input: /[a-c]suffix/,
        chars: ["a", "b", "c"],
        suffix: " including ranges"
      },
      {
        input: /[.]suffix/,
        chars: ["."],
        suffix: " including literal dots"
      },
      {
        input: /[\u2000-\u2002]suffix/,
        chars: ["\u2000", "\u2001", "\u2002"],
        suffix: " including unicode ranges"
      },
      {
        input: /[ab\]]suffix/,
        chars: ["a", "b", "]"],
        suffix: " including escaped square brackets"
      },
      {
        input: /[a[b]suffix/,
        chars: ["a", "[", "b"],
        suffix: " including literal opening brackets, outside unicodeSets mode"
      },
      {
        input: /[ab\\]suffix/,
        chars: ["a", "b", "\\"],
        suffix: " including escaped backslashes"
      },
      {
        input: /[ab\d]suffix/,
        chars: ["a", "b", "1"],
        suffix: " including digit character class escapes"
      },
      {
        input: /[\D]suffix/,
        chars: ["x", "y", "z"],
        suffix: " including non-digit character class escapes"
      },
      {
        input: /[\w]suffix/,
        chars: ["a", "B", "1", "_"],
        suffix: " including word character class escapes"
      },
      {
        input: /[\W]suffix/,
        chars: ["å", "!", "%"],
        suffix: " including non-word character class escapes"
      },
      {
        input: /[\s]suffix/,
        chars: [
          "\f",
          "\n",
          "\r",
          "\t",
          "\v",
          "\u0020",
          "\u00a0",
          "\u1680",
          ...Array.from(Array(11).keys()).map((i) =>
            String.fromCharCode(0x2000 + i)
          ),
          "\u2028",
          "\u2029",
          "\u202f",
          "\u205f",
          "\u3000",
          "\ufeff"
        ],
        suffix: " including whitespace character class escapes"
      },
      {
        input: /[\S]suffix/,
        chars: ["å", "!", "%"],
        suffix: " including non-whitespace character class escapes"
      },
      {
        input: /[ab\t]suffix/,
        chars: ["a", "b", "\t"],
        suffix: " including horizontal tabs"
      },
      {
        input: /[ab\r]suffix/,
        chars: ["a", "b", "\r"],
        suffix: " including carriage returns"
      },
      {
        input: /[ab\n]suffix/,
        chars: ["a", "b", "\n"],
        suffix: " including linefeeds"
      },
      {
        input: /[ab\v]suffix/,
        chars: ["a", "b", "\v"],
        suffix: " including vertical tabs"
      },
      {
        input: /[ab\f]suffix/,
        chars: ["a", "b", "\f"],
        suffix: " including form-feeds"
      },
      {
        input: /[ab\b]suffix/,
        chars: ["a", "b", "\b"],
        suffix: " including backspaces"
      },
      {
        input: /[ab\0]suffix/,
        chars: ["a", "b", "\0"],
        suffix: " including null characters"
      },
      {
        input: /[ab\cM\cj]suffix/,
        chars: ["a", "b", "\r", "\n"],
        suffix:
          " including control character escapes expressed using caret notation"
      },
      {
        input: /[\x61\x62\x63]suffix/,
        chars: ["a", "b", "c"],
        suffix: " including characters expressed using two hexadecimal digits"
      },
      {
        input: /[\u0061\u0062\u0063]suffix/,
        chars: ["a", "b", "c"],
        suffix:
          " including utf-16 characters expressed using four hexadecimal digits"
      },
      {
        input: /[ab\u2622]suffix/,
        chars: ["a", "b", "☢"],
        suffix:
          " including emoji characters expressed using four hexadecimal digits"
      },
      {
        input: /[ab/\u{2622}]suffix/u,
        chars: ["a", "b", "☢"],
        suffix:
          " including characters expressed using four hexadecimal digits, braced, in unicode mode"
      },
      {
        input: /[\uD800-\uDBFF][\uDC00-\uDFFF]suffix/,
        chars: ["😄", "😑", "😛"],
        suffix:
          " including astral plane characters expressed using surrogate pair ranges"
      },
      {
        input: /[ab\u{1F600}]suffix/u,
        chars: ["a", "b", "😀"],
        suffix:
          " including characters expressed using five hexadecimal digits, braced, in unicode mode"
      },
      {
        input: /[a😑c]suffix/u,
        chars: ["a", "😑", "c"],
        suffix: " including astral plane characters, in unicode mode"
      },
      {
        input: /[😄-😛]suffix/u,
        chars: ["😄", "😑", "😛"],
        suffix: " including astral plane ranges, in unicode mode"
      },
      {
        input: /[1\p{Lowercase_Letter}2]suffix/u,
        chars: ["1", "a", "b", "c", "2"],
        suffix: " including lone property unicode character class escapes"
      },
      {
        input: /[1\P{Lowercase_Letter}2]suffix/u,
        chars: ["1", "A", "-", "*", "2"],
        suffix:
          " including negated lone property unicode character class escapes"
      },
      {
        input: /[1\p{General_Category=Letter}2]suffix/u,
        chars: ["1", "a", "b", "c", "2"],
        suffix: " including key/value unicode character class escapes"
      },
      {
        input: /[1\P{General_Category=Letter}2]suffix/u,
        chars: ["1", "$", "7", "*", "2"],
        suffix: " including negated key/value unicode character class escapes"
      },
      {
        input: /[a-cx-z]suffix/,
        chars: ["a", "b", "c", "x", "y", "z"],
        suffix: " including multiple ranges"
      },
      {
        input: /[a-c\dX-Z]suffix/,
        chars: ["a", "b", "c", "1", "X", "Y", "Z"],
        suffix: " including multiple ranges and escapes"
      },
      {
        input: /[^b-d]suffix/,
        chars: ["a", "e", "1", "%"],
        suffix: " including negated character classes"
      },
      {
        input: /[a\-c]suffix/,
        chars: ["a", "-", "c"],
        suffix: " including literal hyphens when escaped"
      },
      {
        input: /[ac-]suffix/,
        chars: ["a", "-", "c"],
        suffix: " including literal hyphens when at the end of the class"
      },
      {
        input: /[-ac]suffix/,
        chars: ["a", "-", "c"],
        suffix: " including literal hyphens when at the start of the class"
      },
      {
        input: /[--1]suffix/,
        chars: ["-", "0", "1"],
        suffix:
          " including literal hyphens when at the start of the class and as a range separator"
      },
      {
        input: /[a-c]suffix/i,
        chars: ["A", "B", "C"],
        suffix: " with ignore case flag"
      },
      {
        input: /[áàâäãåā]suffix/i,
        chars: ["Á", "À", "Â", "Ä", "Ã", "Å", "Ā"],
        suffix: " with ignore case flag and accented characters"
      }
    ].forEach(({ input, chars, suffix }) => {
      it(`should support partial matching of character class expressions${
        suffix ?? ""
      }`, () => {
        const partial = new PartialMatchRegExp(input);
        for (const char of chars) {
          const result = partial.exec(char + "suf");
          expect(result).toMatchAt({ match: char + "suf", index: 0 });
        }
      });
    });

    it("should not match with characters outside of the class expression", () => {
      const input = /[a-c]suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial.exec("dsuf")).toNotMatch();
    });

    it("should end the class at the first unescaped closing bracket outside unicodeSets mode, treating subsequent brackets as literal characters", () => {
      const input = /[a[b]c]/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "c", "]"]
      });
      expect(partial.exec("bc]")).toMatchAt({ match: "bc]", index: 0 });
      expect(partial.exec("[c]")).toMatchAt({ match: "[c]", index: 0 });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Disjunction
  describe("disjunctions", () => {
    it("should support partial matching of disjunctions", () => {
      const input = /cat|dog/;
      const partial = new PartialMatchRegExp(input);

      expect(partial).toMatchPartially({ characters: "cat".split("") });
      expect(partial).toMatchPartially({ characters: "dog".split("") });
    });

    it.each([
      [/(?:(a)|(b)){3}/, "ab", "aba", ["ab", "", undefined]],
      [/(?:(a)|(b)c){2}/, "ab", "abc", ["ab", undefined, "b"]],
      [/x(?:a|c*b)/, "xcc", "xccb", ["xcc"]],
      [/x(?:a|c{2}b)/, "xc", "xccb", ["xc"]],
      [/(?:(?<=x)a|b)c/, "z", "zbc", [""]],
      [/^a|b/, "x", "xb", [""]],
      [/(y)(?:a|\1b)/, "yy", "yyb", ["yy", "y"]],
      [/(?:a|bc)d/, "b", "bcd", ["b"]],
      [/(?:a|(b)|)c/, "b", "bc", ["b", "b"]],
      [/(a(?<=a)|c)b/, "b", "bcb", ["", ""]]
    ])(
      "matches %s on %j where %j completes it, through a later alternative of a group",
      (pattern, input, completion, expected) => {
        const partial = new PartialMatchRegExp(pattern);
        const match = partial.exec(input);

        expect(match?.index).toBe(pattern.exec(completion)?.index);
        expect(match && [...match]).toEqual(expected);
        expect(match && hitEnd(partial, match)).toBe(true);
      }
    );
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions/Quantifiers
  describe("quantifiers", () => {
    [
      {
        name: "zero-or-more greedy quantifiers",
        input: /ab*c/,
        testStrings: ["a", "ab", "abc", "abbc", "ac"]
      },
      {
        name: "zero-or-more non-greedy quantifiers",
        input: /ab*?c/,
        testStrings: ["a", "ab", "abc", "abbc", "ac"]
      },
      {
        name: "one-or-more greedy quantifiers",
        input: /ab+c/,
        testStrings: ["ab", "abc", "abbc", "abbbc"]
      },
      {
        name: "one-or-more non greedy quantifiers",
        input: /ab+?c/,
        testStrings: ["ab", "abc", "abbc", "abbbc"]
      },
      {
        name: "optional quantifiers",
        input: /ab?c/,
        testStrings: ["a", "ab", "ac", "abc"]
      },
      {
        name: "exactly-n quantifiers (greedy, but non-greedy irrelevant - see https://github.com/mdn/content/issues/42270)",
        input: /ab{2}c/,
        testStrings: ["ab", "abb", "abbc"],
        negativeCase: "abc"
      },
      {
        name: "exactly-n quantifiers with prior opening braces",
        input: /a{c{1}d/,
        testStrings: ["a", "a{", "a{c", "a{cd"],
        negativeCase: "a{ccd"
      },
      {
        name: "more-than-n greedy quantifiers",
        input: /ab{2,}c/,
        testStrings: ["ab", "abb", "abbbc"],
        negativeCase: "abc"
      },
      {
        name: "more-than-n greedy quantifiers with prior opening braces",
        input: /a{c{2,}d/,
        testStrings: ["a", "a{", "a{c", "a{cc", "a{ccc"],
        negativeCase: "a{cd"
      },
      {
        name: "more-than-n non-greedy quantifiers",
        input: /ab{2,}?c/,
        testStrings: ["ab", "abb", "abbbc"],
        negativeCase: "abc"
      },
      {
        name: "more-than-n non-greedy quantifiers with prior opening braces",
        input: /a{c{2,}?d/,
        testStrings: ["a", "a{", "a{c", "a{cc", "a{ccd"],
        negativeCase: "a{cd"
      },
      {
        name: "between-n-and-m greedy quantifiers",
        input: /a.{2,4}b/,
        testStrings: ["a", "aX", "aXX", "aXXX", "aXXXX", "aXXXXb"],
        negativeCase: "aXXXXXb"
      },
      {
        name: "between-n-and-m greedy quantifiers with prior opening braces",
        input: /a{c{1,2}d/,
        testStrings: ["a", "a{", "a{c", "a{cc", "a{ccd"],
        negativeCase: "a{ccc"
      },
      {
        name: "between-n-and-m non-greedy quantifiers",
        input: /a.{2,4}?b/,
        testStrings: ["a", "aX", "aXX", "aXXX", "aXXXX", "aXXXXb"],
        negativeCase: "aXXXXXb"
      },
      {
        name: "between-n-and-m non-greedy quantifiers with prior opening braces",
        input: /a{c{1,2}?d/,
        testStrings: ["a", "a{", "a{c", "a{cc", "a{ccd"],
        negativeCase: "a{cccd"
      }
    ].forEach(({ name, input, testStrings, negativeCase }) => {
      it(`should support partial matching of patterns with ${name}`, () => {
        const partial = new PartialMatchRegExp(input);
        for (const testString of testStrings) {
          const result = partial.exec(testString);
          expect(result).toMatchAt({ match: testString, index: 0 });
        }
        if (negativeCase) {
          expect(partial.exec(negativeCase)).toNotMatch();
        }
      });
    });

    it.each([
      ["an 8 MiB run of \\S+", /\S+/, "x".repeat(8 * 2 ** 20)],
      ["an 8 MiB run of \\w{2,}", /\w{2,}/, "x".repeat(8 * 2 ** 20)],
      [
        "an 8 MiB unclosed {{ with [^{}]*",
        /\{\{[^{}]*\}\}/,
        "{{" + "x".repeat(8 * 2 ** 20)
      ],
      [
        "an 8 MiB unclosed {{ with [\\s\\S]*?",
        /\{\{[\s\S]*?\}\}/,
        "{{" + "x".repeat(8 * 2 ** 20)
      ],
      [
        "an 8 MiB run through the backreference path",
        /(a)x+\1/,
        "a" + "x".repeat(8 * 2 ** 20)
      ],
      [
        "an 8 MiB run after a caret moved in front of its group",
        /(^\S+)/,
        "x".repeat(8 * 2 ** 20)
      ]
    ])("should match %s to the end of the input, without overflowing V8's backtrack stack in exec() or hitEnd()", (_, pattern, input) => {
      const partial = new PartialMatchRegExp(pattern);
      const match = partial.exec(input);
      expect(match?.index).toBe(0);
      expect(match?.[0].length).toBe(input.length);
      expect(match && hitEnd(partial, match)).toBe(true);
    });

    it("should construct a pattern whose minimum count is too large for a safe integer", () => {
      expect(
        () => new PartialMatchRegExp(/a{1000000000000000000000,}/u)
      ).not.toThrow();
    });

    describe("should match as the same atom repeated by a non-capturing group, which keeps the truncation branch in every repetition, with the same hitEnd()", () => {
      function expectSameAs(
        partial: InstanceType<typeof PartialMatchRegExp>,
        grouped: InstanceType<typeof PartialMatchRegExp>,
        inputs: readonly string[]
      ) {
        for (const input of inputs) {
          const match = partial.exec(input);
          const expected = grouped.exec(input);
          expect(match && [match.index, ...match]).toEqual(
            expected && [expected.index, ...expected]
          );
          if (match === null || expected === null) continue;
          expect(hitEnd(partial, match)).toBe(hitEnd(grouped, expected));
        }
      }

      const prefixesOf = (inputs: readonly string[]) =>
        inputs.flatMap((input) =>
          Array.from({ length: input.length + 1 }, (_, end) =>
            input.slice(0, end)
          )
        );

      it.each([
        [/(\S+)/, /((?:\S)+)/, ["ab cd", "abc", ""]],
        [/\w{2,}c/, /(?:\w){2,}c/, ["abc", "a", "ab", "a c"]],
        [/(a+?)(a*)/, /((?:a)+?)((?:a)*)/, ["aaa", "b"]],
        [/x\d{3,}?y/, /x(?:\d){3,}?y/, ["x12", "x123y", "x1234y"]],
        [/\{\{[^{}]*\}\}/, /\{\{(?:[^{}])*\}\}/, ["{{ab}}", "{{ab", "{"]],
        [/(?i:[ab]{2,})B/, /(?i:(?:[ab]){2,})B/, ["A", "aB", "abb"]],
        [/[\q{abc}]+d/v, /(?:[\q{abc}])+d/v, ["abcabcd", "abcab", "ab"]],
        [/\p{RGI_Emoji}+!/v, /(?:\p{RGI_Emoji})+!/v, ["👍🏽👍!", "👍🏽"]]
      ])("for %s", (pattern, grouped, inputs) => {
        expectSameAs(
          new PartialMatchRegExp(pattern),
          new PartialMatchRegExp(grouped),
          prefixesOf(inputs)
        );
      });

      const atoms = ["a", "[ab]", ".", "\\w", "[^b]", "[]"];
      const quantifiers = ["*", "+", "{0,}", "{1,}", "{2,}", "*?", "+?", "{2,}?"];
      const contexts = [
        (quantified: string) => quantified,
        (quantified: string) => "(" + quantified + ")c",
        (quantified: string) => "(?:" + quantified + "|b)c",
        (quantified: string) => "(?=" + quantified + "c)"
      ];
      const inputs = [""];
      for (let index = 0; inputs[index].length < 3; index++) {
        for (const character of ["a", "b", "c", "A", "\n"])
          inputs.push(inputs[index] + character);
      }

      it.each(
        atoms.flatMap((atom) =>
          quantifiers.map((quantifier) => [atom, quantifier])
        )
      )("for %s%s in each context", (atom, quantifier) => {
        for (const context of contexts) {
          for (const flags of ["", "i"]) {
            expectSameAs(
              new PartialMatchRegExp(context(atom + quantifier), flags),
              new PartialMatchRegExp(
                context("(?:" + atom + ")" + quantifier),
                flags
              ),
              inputs
            );
          }
        }
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/unicodeSets
  describe("unicode sets (extending features)", () => {
    it("should support partial matching of unicode set expressions", () => {
      const input = /[\p{Alphabetic}]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "あ", "c", ..."suffix".split("")]
      });
      expect(partial.exec("1")).toNotMatch();
    });

    it("should support partial matching of grapheme clusters / string properties (with caveat that individual code points do not match independently)", () => {
      const input = /[\p{RGI_Emoji_Flag_Sequence}]suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["🇺🇳", ..."suffix".split("")] // "🇺🇳".length === 4
      });
      expect(partial.exec("A")).toNotMatch();
    });

    it("should support partial matching of grapheme clusters / string properties including string subtraction (with caveat that individual code points do not match independently)", () => {
      const input = /[\p{RGI_Emoji_Flag_Sequence}--\q{🇺🇸|🇷🇺}]suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["🇺🇦", ..."suffix".split("")] // "🇺🇦".length === 4
      });
      expect(partial.exec("🇺🇸")).toNotMatch();
      expect(partial.exec("🇷🇺")).toNotMatch();
    });

    it("should support partial matching of unicode set expressions using key/value syntax", () => {
      const input = /[\p{Script=Hiragana}]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["あ", "い", "う", ..."suffix".split("")]
      });
      expect(partial.exec("A")).toNotMatch();
    });

    it("should support partial matching of negated unicode set expressions", () => {
      const input = /[\P{Script=Hiragana}]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "1", "_", "å", "ä", "ö", ..."suffix".split("")]
      });
      expect(partial.exec("あ")).toNotMatch();
    });

    it("should support partial matching of negated unicode set expressions using complement syntax", () => {
      const input = /[^\p{Script=Hiragana}]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "1", "_", "å", "ä", "ö", ..."suffix".split("")]
      });
      expect(partial.exec("あ")).toNotMatch();
    });

    it("should support empty sets as a non-match in unicode set character class expressions", () => {
      const input = /[[]]suffix/v;
      const partial = new PartialMatchRegExp(input);
      const result = partial.exec("a");
      expect(result).toNotMatch();
    });

    it("should support partial matching of negated empty sets in unicode set character class expressions", () => {
      const input = /[^]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "1", "-", "ä", "π", "α", ..."suffix".split("")]
      });
    });

    it("should support partial matching of subtraction in unicode set character class expressions", () => {
      const input = /[\p{Script_Extensions=Greek}--π]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["α", "β", "γ", "δ", "ε", ..."suffix".split("")]
      });
      expect(partial.exec("π")).toNotMatch();
    });

    it("should support partial matching of intersection in unicode set character class expressions", () => {
      const input = /[\p{Script_Extensions=Greek}&&[αβγδε]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["α", "β", "γ", "δ", "ε", ..."suffix".split("")]
      });
    });

    it("should support partial matching of union in unicode set character class expressions", () => {
      const input = /[[\p{Script_Extensions=Greek}][xyz]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["α", "γ", "δ", "ε", "x", "y", "z", ..."suffix".split("")]
      });
    });

    it("should support partial matching of negated subtraction in unicode set character class expressions", () => {
      const input = /[^\p{Script_Extensions=Greek}--π]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "1", "_", "ä", "ö", "π", ..."suffix".split("")]
      });
      expect(partial.exec("α")).toNotMatch();
    });

    it("should support partial matching of nested subtraction in unicode set character class expressions", () => {
      const input = /[\p{Script_Extensions=Greek}--[αβγ]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["δ", "ε", "ζ", "η", "θ", ..."suffix".split("")]
      });
    });

    it("should support partial matching of negated nested subtraction in unicode set character class expressions", () => {
      const input = /[^\p{Script_Extensions=Greek}--[αβγ]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "ä", "ö", "α", "γ", ..."suffix".split("")]
      });
      expect(partial.exec("δ")).toNotMatch();
    });

    it("should support partial matching of multiple nested subtraction in unicode set character class expressions", () => {
      const input = /^[[a-z]--[[aeiou]--[eo]]]+suffix/v; // i.e., [[a-z]--[[aeiou]--[eo]]] = [[a-z]--[aiu]] = [b-hj-tv-z]
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["b", "c", "g", "h", "j", "k", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["a", "i", "u", ..."suffix".split("")]
      });
    });

    it("should support partial matching of subtraction with property escapes in unicode set character class expressions", () => {
      const input = /^[\p{General_Category=Letter}--\p{Script=Greek}]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "c", "å", "ä", "ö", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["α", "β", "γ", "δ", "ε", ..."suffix".split("")]
      });
    });

    it("should support partial matching of nested subtraction resulting in empty set in unicode set character class expressions", () => {
      const input = /^[[a-z]--[[[aeiou]--[aeiou]]--[]]]+suffix/v; // i.e., [[a-z]--[[[aeiou]--[aeiou]]--[]]] = [[a-z]--[[]]] = [a-z]
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", "d", "e", "f", "g", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["[", "]", ..."suffix".split("")]
      });
    });

    it("should support partial matching of subtraction in unicode set character class expressions with escaped brackets", () => {
      const input = /^[[\[\]a-z]--[[\[]--[\[]]]suffix/v; // i.e., [[\[\]a-z]--[[\[]--[\[]]] = [[\[\]a-z]--[]] = [\[\]a-z]
      const partial = new PartialMatchRegExp(input);
      for (const character of ["[", "]", "a", "b", "c", "d", "e", "f", "g"]) {
        expect(partial).toMatchPartially({
          characters: [character, ..."suffix".split("")]
        });
      }
    });

    it("should support partial matching of property subtraction in unicode set character class expressions", () => {
      const input = /^[[\p{Letter}]--[\p{Mark}]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "é", "Ω", "Ж", "中", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["́", "̀", "̂", "̃", "̄", ..."suffix".split("")]
      });
    });

    it("should support partial matching of doubly-nested property subtraction in unicode set character class expressions", () => {
      const input = /^[[\p{Letter}]--[[\p{Script=Latin}]--[aeiou]]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "e", "Ω", "Ж", "中", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["b", "c", "z", ..."suffix".split("")]
      });
    });

    it("should support partial matching of triply-nested property subtraction with pathological overlapping subtraction in unicode set character class expressions", () => {
      const input =
        /^[[\p{Alphabetic}]--[[\p{Letter}]--[\p{Uppercase}]]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "Z", "Ω", "Ж", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["a", "z", "β", ..."suffix".split("")]
      });
    });

    it("should support numeric properties with nested subtraction in unicode set character class expressions", () => {
      const input = /^[[\p{Number}]--[[\p{Decimal_Number}]--[0-9]]]+suffix/v; //
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["Ⅷ", "Ⅸ", "Ⅰ", "½", "0", "9", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["६", "৭", "𑜹", ..."suffix".split("")]
      });
    });

    it("should support partial matching of emoji property with nested subtraction in unicode set character class expressions", () => {
      const input =
        /^[[\p{Emoji}]--[[\p{Emoji_Presentation}]--[😀😃😄]]]+suffix/v;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["⚙", "✂", "😀", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["💀", "💣", ..."suffix".split("")]
      });
    });

    it("should support partial matching of deeply-nested property subtraction in unicode set character class expressions", () => {
      const input =
        /^[[[[[[\p{Letter}]]]]--[[[[[aeiou]]]]--[[[ei]]]]]]+suffix/v; // i.e., [[[[[[\p{Letter}]]]]--[[[[[aeiou]]]]--[[[ei]]]]]] = [[[[[\p{Letter}]]]]--[[[aou]]]] = [[[ \p{Letter}]]--[aou]] = [\p{Letter}--[aou]]
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "f", "g", "h", "e", "i", ..."suffix".split("")]
      });
      expect(partial).toNotMatchPartially({
        characters: ["a", "o", "u", ..."suffix".split("")]
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Modifier
  describe("modifiers", () => {
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/ignoreCase
    it("should support partial matching of patterns with a case-insensitive modifier", () => {
      const input = /(?i:abc)suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "C", ..."suffix".split("")]
      });
      expect(partial.exec("ABCs")).toMatchAt({ match: "ABCs", index: 0 });
      expect(partial.exec("ABCs")).not.toMatchAt({ match: "ABCS", index: 0 });
    });

    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/dotAll
    it("should support partial matching of patterns with a dot-all modifier", () => {
      const input = /(?s:a.c)suf.ix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "\n", "c", ..."suffix".split("")]
      });
      expect(
        partial.exec(`abcsuf
ix`)
      ).not.toMatchAt({
        match: `abcsuf
ix`,
        index: 0
      });
    });

    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/multiline
    it("should support partial matching of patterns with a multiline modifier", () => {
      const input = /(?m:^abc$)\nsuffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", "\n", ..."suffix".split("")]
      });
    });

    it("should not treat a coincidental line boundary as end-of-input inside a multiline modifier group, even without a top-level multiline flag", () => {
      const input = /(?m:^foobar)/;
      const partial = new PartialMatchRegExp(input);
      expect(partial.exec("foo\nbaz")).toNotMatch();
      expect(partial.exec("foobar")).toMatchAt({ match: "foobar", index: 0 });
    });

    it("should support partial matching of patterns with multiple modifiers", () => {
      const input = /(?ism:^a.c$)\nsuffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "\n", "C", "\n", ..."suffix".split("")]
      });
      expect(partial.exec(`ABC\nS`)).not.toMatchAt({
        match: "ABC\nS",
        index: 0
      }); // s not modified to case-insensitive
      expect(
        new PartialMatchRegExp(/(?ism:^abc$).suffix/).exec(`ABC\nS`)
      ).not.toMatchAt({ match: "ABC\nS", index: 0 }); // . not modified to match newlines
      expect(
        new PartialMatchRegExp(/(?ism:^abc$)\n^suffix/).exec(`ABC\nS`)
      ).not.toMatchAt({ match: "ABC\ns", index: 0 }); // ^ not modified to multiline
    });

    it("should support partial matching of patterns with a negating case insensitive modifier", () => {
      const input = /(?-i:abc)suffix/i;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", ..."SuFfIx".split("")]
      });
      expect(partial.exec("A")).toNotMatch();
    });

    it("should support partial matching of patterns with a negating dot-all modifier", () => {
      const input = /(?-s:a.c)suffix/s;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c", ..."suffix".split("")]
      });
      expect(
        partial.exec(`a
c`)
      ).toNotMatch();
    });

    it("should prevent partial matching of patterns with a negating multiline modifier", () => {
      const input = /\n(?-m:^abc$)\nsuffix/m;
      const partial = new PartialMatchRegExp(input);
      expect(partial.exec(`\nabc\nsuffix`)).toNotMatch();
    });

    it("should support partial matching of patterns with multiple negating modifiers", () => {
      const input = /(?-ism:^a.c$)\nsuffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["a", "b", "c"]
      });
      expect(partial.exec(`abc\n`)).toNotMatch(); // multiline disabled
      expect(partial.exec(`Abc`)).toNotMatch(); // case-insensitive disabled
      expect(partial.exec(`a\nc`)).toNotMatch(); // dot-all disabled
    });

    it("should support partial matching of patterns with positive and negative modifiers combined", () => {
      const input = /(?i-s:a.c)suffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "C", ..."suffix".split("")]
      });
      expect(partial.exec(`A\nC`)).toNotMatch(); // dot-all disabled
    });

    it("should support partial matching of patterns with multiple positive and negative modifiers combined", () => {
      const input = /(?im-s:^a.c$)\nsuffix/;
      const partial = new PartialMatchRegExp(input);
      expect(partial).toMatchPartially({
        characters: ["A", "b", "C", "\n", ..."suffix".split("")]
      });
      expect(partial.exec(`ABC\nsuffix`)).toMatchAt({
        match: "ABC\nsuffix",
        index: 0
      });
      expect(partial.exec(`A\nC`)).toNotMatch(); // dot-all disabled
    });

    it.each([
      [/(?i:[ab]{2,})B/, "A", "A", 0],
      [/(?i:[ab]{3})B/, "A", "A", 0],
      [/(?i:[ab]{0,2}?)B/, "A", "A", 0],
      [/(?-i:[ab]{2,})b/i, "A", "", 1]
    ])("should keep the modifier's case setting on every repetition of a quantified atom, so %s against %j matches %j at %i", (pattern, input, match, index) => {
      expect(new PartialMatchRegExp(pattern).exec(input)).toMatchAt({
        match,
        index
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions/Groups_and_backreferences
  describe("groups", () => {
    [
      {
        name: "groups",
        input: /(ab)c/,
        testStrings: ["a", "ab", "abc"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 2) })
      },
      {
        name: "groups with disjunctions",
        input: /(ab|cd)e/,
        testStrings: ["a", "ab", "c", "cd", "abe", "cde"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 2) })
      },
      {
        name: "multiple groups",
        input: /(ab)(cd)e/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde"],
        expected: (str: string) => ({
          0: str,
          1: str.slice(0, 2),
          2: str.slice(2, 4)
        })
      },
      {
        name: "nested groups",
        input: /(ab(cd)e)f/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde", "abcdef"],
        expected: (str: string) => ({
          0: str,
          1: str.slice(0, 5),
          2: str.slice(2, 4)
        })
      },
      {
        name: "non-capturing groups",
        input: /(?:ab)c/,
        testStrings: ["a", "ab", "abc"],
        expected: (str: string) => ({ 0: str }),
        expectedNotToHave: { 1: expect.anything() as string }
      },
      {
        name: "nested non-capturing groups (non-match nested)",
        input: /(ab(?:cd)e)f/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde", "abcdef"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 5) }),
        expectedNotToHave: { 2: expect.anything() as string }
      },
      {
        name: "nested non-capturing groups (non-match outer)",
        input: /(?:ab(cd)e)f/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde", "abcdef"],
        expected: (str: string) => ({ 0: str, 1: str.slice(2, 4) }),
        notExpected: { 2: expect.anything() as string }
      },
      {
        name: "named capturing groups",
        input: /(?<first>ab)c/,
        testStrings: ["a", "ab", "abc"],
        expected: (str: string) => ({
          0: str,
          groups: { first: str.slice(0, 2) }
        })
      },
      {
        name: "nested named capturing groups",
        input: /(?<outer>ab(?<inner>cd)e)f/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde", "abcdef"],
        expected: (str: string) => ({
          0: str,
          groups: {
            outer: str.slice(0, 5),
            inner: str.slice(2, 4)
          }
        })
      },
      {
        name: "named and non-capturing groups",
        input: /(?<named>ab(?:cd)e)f/,
        testStrings: ["a", "ab", "abc", "abcd", "abcde", "abcdef"],
        expected: (str: string) => ({
          0: str,
          groups: { named: str.slice(0, 5) }
        }),
        expectedNotToHave: { 2: expect.anything() as string }
      },
      {
        name: "groups with indices",
        input: /(ab)c/d,
        testStrings: ["a", "ab", "abc"],
        expected: (str: string) => ({
          0: str,
          indices: { 0: [0, str.length], 1: [0, Math.min(2, str.length)] }
        })
      },
      {
        name: "named groups with indices",
        input: /(?<first>ab)c/d,
        testStrings: ["a", "ab", "abc"],
        expected: (str: string) => ({
          0: str,
          1: str.slice(0, 2),
          indices: {
            0: [0, str.length],
            1: [0, Math.min(2, str.length)],
            groups: {
              first: [0, Math.min(2, str.length)]
            }
          },
          groups: {
            first: str.slice(0, 2)
          }
        })
      }
    ].forEach(({ name, input, testStrings, expected, notExpected }) => {
      it(`should support partial matching of ${name}`, () => {
        const partial = new PartialMatchRegExp(input);
        for (const testString of testStrings) {
          const result = partial.exec(testString);
          expect(result).toMatchAt({ match: testString, index: 0 });
          expect(result).toMatchObject(expected(testString));
          if (notExpected) {
            expect(result).not.toMatchObject(notExpected);
          }
        }
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Lookahead_assertion
  describe("lookahead assertions", () => {
    it("should support partial matching of positive lookahead assertions", () => {
      const input = /foo(?=bar)/;
      const partial = new PartialMatchRegExp(input);
      const string = "foobar";

      for (let i = 1; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchAt({
          match: partialString.slice(0, 3),
          index: 0
        });
      }
    });

    it("should support partial matching of negative lookahead assertions", () => {
      const input = /foo(?!bar)/;
      const partial = new PartialMatchRegExp(input);
      const string = "foobaz";

      for (let i = 1; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchAt({
          match: partialString.slice(0, 3),
          index: 0
        });
      }

      expect(partial.exec("foobar")).toNotMatch();
    });

    it("should support partial matching of positive lookbehind assertions (with caveat that the lookbehind is not partially matched whilst forming)", () => {
      const input = /(?<=foo)bar/;
      const partial = new PartialMatchRegExp(input);
      const string = "fooba";

      for (let i = 3; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchAt({ match: partialString.slice(3), index: 3 });
      }
    });

    it("should support partial matching of negative lookbehind assertions", () => {
      const input = /(?<!foo)bar/;
      const partial = new PartialMatchRegExp(input);

      expect(partial).toMatchPartially({ characters: "ba".split("") });

      expect(partial.exec("fo")).toNotMatch();
      expect(partial.exec("foo")).toNotMatch();
      expect(partial.exec("foob")).toNotMatch();
    });

    it("should hold a lookbehind or negative lookahead at the end of the input, where a continuation decides it", () => {
      const pattern = /(?:\d|[a-f]){24}(?<![a-f])/;
      const partial = new PartialMatchRegExp(pattern);
      const match = partial.exec("abc");

      expect(pattern.exec("abc" + "0".repeat(21))?.index).toBe(0);
      expect(match).toMatchAt({ match: "abc", index: 0 });
      expect(match && hitEnd(partial, match)).toBe(true);
      expect(/a(?!$)/.exec("ab")?.index).toBe(0);
      expect(new PartialMatchRegExp(/a(?!$)/).exec("a")).toMatchAt({
        match: "a",
        index: 0
      });
    });

    it("should hold a lookbehind at the end of the input even where no continuation can satisfy it, and report that it read the end", () => {
      const partial = new PartialMatchRegExp(/abc(?<!c)/);
      const match = partial.exec("abc");

      expect(/abc(?<!c)/.exec("abcx")).toBeNull();
      expect(match).toMatchAt({ match: "abc", index: 0 });
      expect(match && hitEnd(partial, match)).toBe(true);
    });

    it("should support partial matching of lookbehind assertions with lookahead assertions (with caveat that the lookbehind is not partially matched whilst forming)", () => {
      const input = /(?<=foo)bar(?=baz)/;
      const partial = new PartialMatchRegExp(input);
      const string = "foobarba";

      for (let i = 3; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchAt({
          match: partialString.slice(3, 6),
          index: 3
        });
      }
    });

    it("should support partial matching of positive and negative lookahead assertions", () => {
      const input = /(?!.*#)(?=.*:)foo/;
      const partial = new PartialMatchRegExp(input);
      const testStrings = ["foobar", "foob:"];

      for (const string of testStrings) {
        for (let i = 1; i < string.length; i++) {
          const partialString = string.slice(0, i);
          const result = partial.exec(partialString);
          expect(result).toMatchAt({
            match: partialString.slice(0, 3),
            index: 0
          });
        }
      }

      expect(partial.exec("foob:#")).toNotMatch();
    });

    it("should support variable length lookbehind assertions", () => {
      const input = /(?<=([ab]+)([bc]+))suffix/;
      const partial = new PartialMatchRegExp(input);
      const string = "abcsuffix";
      for (let i = 2; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchObject({
          0: partialString.slice(3),
          1: "a",
          2: partialString.slice(1, 3)
        });
      }
    });

    it("should support nested lookahead assertions", () => {
      const input = /(?=(?:foo\w*(?=:A)|bar\w*(?=:B)))(?:foo\w*|bar\w*)/;
      const partial = new PartialMatchRegExp(input);
      const testStrings = ["fooXY:A", "barXYZ:B"];

      for (const string of testStrings) {
        for (let i = 1; i < string.length; i++) {
          const partialString = string.slice(0, i);
          const result = partial.exec(partialString);
          expect(result).toMatchAt({
            match: partialString.slice(0, string.indexOf(":")),
            index: 0
          });
        }
      }
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Input_boundary_assertion
  describe("input boundary assertions", () => {
    it("should support partial matching of start-of-input assertions", () => {
      const input = /^foo/;
      const partial = new PartialMatchRegExp(input);

      expect(partial).toMatchPartially({ characters: "foo".split("") });

      expect(partial.exec(" foo")).toNotMatch();
    });

    describe("a start anchor leading a group body", () => {
      const groups: [string, RegExp][] = [
        ["a capturing group", /(^x)/],
        ["a non-capturing group", /(?:^x)/],
        ["a named group", /(?<g>^x)/],
        ["a nested group", /((^x))/],
        ["a modifier group", /(?i:^x)/],
        ["a group whose every alternative is anchored", /(^y|^x)/],
        ["a group with an alternative anchored inside a nested group", /(^y|(^x))/],
        ["a quantified group", /(^x)+/],
        ["a quantified group whose every alternative is anchored", /(?:^y|^x)+/],
        ["a group whose body opens with a lookahead before the anchor", /((?!y)^x)/],
        [
          "a group whose body opens with a positive lookahead before the anchor",
          /((?=x)^x)/
        ],
        [
          "a group whose body opens with two lookaheads before the anchor",
          /((?=x)(?=x)^x)/
        ],
        [
          "a group whose body opens with a quantified lookahead before the anchor",
          /((?=x)*^x)/
        ],
        [
          "a group whose body opens with a quantified empty group before the anchor",
          /(()*^x)/
        ],
        ["a group whose body opens with a word boundary before the anchor", /(?:\b^x)/]
      ];

      it.each(groups)(
        "holds the start-anchor mitigation inside %s, as it does for the bare anchor",
        (_, pattern) => {
          const partial = new PartialMatchRegExp(pattern);

          expect(partial.exec("a")).toBeNull();
          expect(partial.exec("")).toMatchAt({ match: "", index: 0 });
          expect(partial.exec("x")).toMatchAt({ match: "x", index: 0 });
        }
      );

      it("looks past a quantified zero-width part before the anchor, which still consumes nothing", () => {
        expect(new PartialMatchRegExp(/((?=a)*?^x)/).exec("b")).toBeNull();
        expect(new PartialMatchRegExp(/((?=a)+^x)/).exec("b")).toBeNull();
        expect(new PartialMatchRegExp(/((?!a)*^x)/).exec("b")).toBeNull();
        expect(new PartialMatchRegExp(/((?:)*^x)/).exec("b")).toBeNull();
        expect(new PartialMatchRegExp(/\W((?=x)*^x)/m).exec("a")).toMatchAt({
          match: "",
          index: 1
        });
      });

      it("keeps a quantified group led by a start anchor optional after the part before it", () => {
        expect(new PartialMatchRegExp(/b(^a)?/).exec("b")).toMatchAt({
          match: "b",
          index: 0
        });
      });

      it("leaves a body with an unanchored alternative to that alternative", () => {
        expect(new PartialMatchRegExp(/(^x|y)/).exec("a")).toMatchAt({
          match: "",
          index: 1
        });
        expect(new PartialMatchRegExp(/(^x|$)/).exec("a")).toMatchAt({
          match: "",
          index: 1
        });
      });

      it("refuses a later repetition the anchor can never hold for", () => {
        expect(new PartialMatchRegExp(/(^x){2}/).exec("x")).toBeNull();
        expect(new PartialMatchRegExp(/(?:^y|^x){2}/).exec("x")).toBeNull();
        expect(new PartialMatchRegExp(/((^)x){2}/).exec("x")).toBeNull();
      });

      it("keeps a quantified group whose body cannot truncate by itself viable at the start", () => {
        expect(new PartialMatchRegExp(/(^a(?<=a))+/).exec("")).toMatchAt({
          match: "",
          index: 0
        });
      });

      it("refuses a group whose body an anchor after a consuming part makes unsatisfiable", () => {
        expect(new PartialMatchRegExp(/a(b^)/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/.(?<g>\w^)/).exec("a")).toBeNull();
      });

      it("counts a backreference or legacy escape opening a body as able to run out", () => {
        expect(new PartialMatchRegExp(/^(a)(\1^)/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/^(?<g>a)(\k<g>^)/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(new RegExp("a(\\8^)")).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/a(\k^)/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/a(b\k^)/).exec("a")).toBeNull();
      });

      it("counts a lookahead opening a body as able to run out, where its own body can", () => {
        expect(new PartialMatchRegExp(/a((?=b)c^)/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/(?:(?=^a)b|^c)/).exec("a")).toBeNull();
      });

      it("keeps such a body skippable where a continuation can still complete it", () => {
        expect(new PartialMatchRegExp(/^(a)(\1b)/).exec("a")).toMatchAt({
          match: "a",
          index: 0
        });
        expect(new PartialMatchRegExp(/a(\kb)/).exec("a")).toMatchAt({
          match: "a",
          index: 0
        });
        expect(new PartialMatchRegExp(/^(a)(\1^|c)/).exec("a")).toMatchAt({
          match: "a",
          index: 0
        });
      });

      it("refuses a group whose alternative is only an anchor that cannot hold", () => {
        expect(new PartialMatchRegExp(/\n(?<g>^|\w^)/).exec("\n")).toBeNull();
        expect(new PartialMatchRegExp(/((^|\s^)b){2}/).exec("b")).toBeNull();
      });

      it("keeps a group whose body ends in a lookbehind skippable at the end of the input", () => {
        expect(new PartialMatchRegExp(/(a(?<=a))b/).exec("b")).toMatchAt({
          match: "",
          index: 1
        });
        expect(new PartialMatchRegExp(/(?i:a(?<=a))b/).exec("b")).toMatchAt({
          match: "",
          index: 1
        });
        expect(new PartialMatchRegExp(/(?i:a(?<=a))b/).exec("")).toMatchAt({
          match: "",
          index: 0
        });
      });

      it("keeps the captures of the group", () => {
        expect(new PartialMatchRegExp(/(^x)/).exec("")?.[1]).toBe("");
        expect(new PartialMatchRegExp(/(^xy)/).exec("x")?.[1]).toBe("x");
        expect(new PartialMatchRegExp(/(?<g>^x)/).exec("x")?.groups?.g).toBe("x");
        expect(new PartialMatchRegExp(/(^a)+/).exec("a")?.[1]).toBe("a");
        expect(new PartialMatchRegExp(/(^y|^(x))/).exec("x")?.[2]).toBe("x");
      });
    });

    it("should support partial matching of end-of-input assertions", () => {
      const input = /foo$/;
      const partial = new PartialMatchRegExp(input);

      expect(partial).toMatchPartially({ characters: "foo".split("") });

      expect(partial.exec("foo ")).toNotMatch();
    });

    it("should support a bare end-of-input assertion, matching at the end of any string", () => {
      const partial = new PartialMatchRegExp(/$/);
      expect(partial.exec("abc")).toMatchAt({ match: "", index: 3 });
      expect(partial.exec("a")).toMatchAt({ match: "", index: 1 });
      expect(partial.exec("")).toMatchAt({ match: "", index: 0 });
    });

    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/multiline
    describe("multiline mode", () => {
      it("should support a bare end-of-input assertion at a line boundary in multiline mode", () => {
        const partial = new PartialMatchRegExp(/$/m);
        expect(partial.exec("abc\n")).toMatchAt({ match: "", index: 3 });
      });

      it("should not treat a coincidental line boundary as end-of-input when the pattern has no assertion there", () => {
        const partial = new PartialMatchRegExp(/^foobar/m);
        expect(partial.exec("foo\nbaz")).toNotMatch();
        expect(partial.exec("foo")).toMatchAt({ match: "foo", index: 0 });
        expect(partial.exec("foobar")).toMatchAt({ match: "foobar", index: 0 });
      });

      it("should support partial matching of lines in multiline mode", () => {
        const input = /^foo$/gm;
        const partial = new PartialMatchRegExp(input);
        const string = "foo\nfoo";

        for (let i = 1; i < string.length; i++) {
          const partialString = string.slice(0, i);
          const result = partial.exec(partialString);
          expect(result).toMatchAt({
            match: partialString.slice(0, 3), // always matches up to "foo", stripping newline, before wrapping to next line
            index: 0
          });
          partial.lastIndex = 0;
        }
      });

      it("should support partial matching of lines in multiline mode with dotAll flag", () => {
        const input = /^f.o$/gms;
        const partial = new PartialMatchRegExp(input);
        const string = "f\no\nf\no";

        for (let i = 1; i < string.length; i++) {
          const partialString = string.slice(0, i);
          const result = partial.exec(partialString);
          expect(result).toMatchAt({
            match: partialString.slice(0, 3), // matches the available prefix up to "f\no" without consuming the following line terminator
            index: 0
          });
          partial.lastIndex = 0;
        }
      });

      it("should leave a leading caret verbatim, so the start anchor still suppresses the empty match at end of input", () => {
        const partial = new PartialMatchRegExp(/^x/m);

        expect(partial.test("")).toBe(true);
        expect(partial.test("x")).toBe(true);
        expect(partial.test("a")).toBe(false);
        expect(partial.test("a\nb")).toBe(false);
        expect(partial.test("a\n")).toBe(true);
      });

      it("should keep a viable prefix where a caret is judged at a truncated end, which a line terminator still to arrive would satisfy", () => {
        const partial = new PartialMatchRegExp(/\W^/m);

        expect(partial.exec("a")).toMatchAt({ match: "", index: 1 });
        expect(/\W^/m.exec("a\n")).toMatchAt({ match: "\n", index: 1 });
      });

      it("should refuse a caret no continuation can reach once the multiline flag is absent", () => {
        expect(new PartialMatchRegExp(/\W^/).exec("a")).toBeNull();
        expect(new PartialMatchRegExp(/\n(?=^b)/).exec("\nb")).toBeNull();
      });

      it("should hold the start-anchor mitigation for a caret opening a later alternative, where nothing on its own branch consumed first", () => {
        expect(new PartialMatchRegExp(/^a|^b/m).test("c")).toBe(false);
        expect(new PartialMatchRegExp(/^foo$|^bar$/m).test("x\ny")).toBe(false);
      });

      it("should hold the start-anchor mitigation for a caret preceded only by a lookaround, which consumes nothing", () => {
        expect(new PartialMatchRegExp(/(?!a)^x/m).test("a\nb")).toBe(false);
        expect(new PartialMatchRegExp(/(?=\w)^x/m).test("a\nb")).toBe(false);
      });

      it("should refuse a caret whose preceding atom consumed a character that is not a line terminator", () => {
        expect(new PartialMatchRegExp(/\W^/m).exec("-")).toMatchAt({
          match: "",
          index: 1
        });
        expect(new PartialMatchRegExp(/\s^#/m).exec("x ")).toNotMatch();
        expect(new PartialMatchRegExp(/[^]^x/m).exec("ab")).toNotMatch();
        expect(new PartialMatchRegExp(/(?:a|\n)^b/m).exec("a")).toNotMatch();
      });

      it("should treat a legacy octal escape before a caret as the line terminator it encodes", () => {
        const matchOf = (pattern: RegExp) =>
          new PartialMatchRegExp(pattern).exec("a");
        const emptyAtEndOfInput = { match: "", index: 1 };

        expect(matchOf(/\n^/m)).toMatchAt(emptyAtEndOfInput);
        expect(matchOf(new RegExp("\\12^", "m"))).toMatchAt(emptyAtEndOfInput);
        expect(matchOf(new RegExp("\\012^", "m"))).toMatchAt(emptyAtEndOfInput);

        expect(matchOf(/\r^/m)).toMatchAt(emptyAtEndOfInput);
        expect(matchOf(new RegExp("\\15^", "m"))).toMatchAt(emptyAtEndOfInput);
        expect(matchOf(new RegExp("\\015^", "m"))).toMatchAt(emptyAtEndOfInput);
      });

      it("should treat a legacy \\k escape before a caret as the literal k it encodes", () => {
        expect(new PartialMatchRegExp(/k^/m).exec("a")).toBeNull();
        expect(
          new PartialMatchRegExp(new RegExp("\\k^", "m")).exec("a")
        ).toBeNull();
      });

      describe("a caret is judged by the part directly before it on its own path", () => {
        const consumingParts: [string, RegExp][] = [
          ["a character class escape", /\W^/m],
          ["a literal", /\n^/m],
          ["a character class", /[^]^/m],
          ["a legacy octal escape", new RegExp("\\12^", "m")],
          ["a non-capturing group", /(?:-|\n)^/m],
          ["a capturing group", /(-|\n)^/m],
          ["a named group", /(?<t>-|\n)^/m],
          ["a modifier group", /(?i:-|\n)^/m],
          ["a group with an alternative that runs out inside it", /(?:-x|\n)^/m],
          ["a group whose alternative ends in an atom that can end a line", /(?:b|\W)^/m]
        ];

        it.each(consumingParts)(
          "after %s is taken against a character that is not a line terminator, the caret is refused and only the empty match at the end survives",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
          }
        );

        it.each(consumingParts)(
          "after %s is taken against a line terminator, the caret holds",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
          }
        );

        it.each(consumingParts)(
          "after %s, the caret is judged at each position the part is taken, not once for the pattern",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("-\n")).toMatchAt({
              match: "\n",
              index: 1
            });
          }
        );

        it("treats a v-mode class string as able to end a line, since it can consume more than one character", () => {
          expect(new PartialMatchRegExp(/[\q{a\n}]^x/mv).exec("a\n")).toMatchAt({
            match: "a\n",
            index: 0
          });
        });

        describe("captures on a partial match are the closest to what a full match reports", () => {
          it("keeps the captures of a group whose body the caret is folded into", () => {
            const capturing = new PartialMatchRegExp(/(-|\n)^/m);
            const named = new PartialMatchRegExp(/(?<t>-|\n)^/m);

            expect(capturing.exec("\n")?.[1]).toBe("\n");
            expect(named.exec("\n")?.groups?.t).toBe("\n");
          });

          it("reports an empty capture for a group the caret wraps, where the input ran out before the group consumed anything", () => {
            const capturing = new PartialMatchRegExp(/(\n)^/m).exec("a");

            expect(capturing).toMatchAt({ match: "", index: 1 });
            expect(capturing?.[1]).toBe("");
            expect(
              new PartialMatchRegExp(/(?<t>\n)^/m).exec("a")?.groups?.t
            ).toBe("");
          });

          it("keeps the capture of a group that consumes nothing when a second caret is judged behind it", () => {
            const partial = new PartialMatchRegExp(/\W*(\b)^^/m);

            expect(partial.exec("-")).toMatchAt({ match: "-", index: 0 });
            expect(partial.exec("-")?.[1]).toBe("");
          });
        });

        it("refuses the caret where an alternative of the group before it ran out of input", () => {
          expect(new PartialMatchRegExp(/(?:-x|\n)^/m).exec("-x")).toMatchAt({
            match: "",
            index: 2
          });
        });

        it("folds the caret into the last atom of the group before it, keeping a group that ran out part way viable", () => {
          expect(new PartialMatchRegExp(/([a]\D)^/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
          expect(new PartialMatchRegExp(/([a]\D)^/m).exec("ab")).toMatchAt({
            match: "",
            index: 2
          });
          expect(new PartialMatchRegExp(/(a\n)^b/m).exec("a\nb")?.[1]).toBe("a\n");
        });

        it("judges the caret by the end of each alternative of the group before it", () => {
          expect(new PartialMatchRegExp(/(^a\n|^b)^/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
          expect(new PartialMatchRegExp(/(a|\n)^/m).exec("a")).toMatchAt({
            match: "",
            index: 1
          });
          expect(new PartialMatchRegExp(/\W(?:a|b)^/m).exec("-")).toBeNull();
          expect(new PartialMatchRegExp(/(a|\n+)(?=b)^b/m).exec("\n\n")).toMatchAt({
            match: "\n\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/(a|\n+)^b/m).exec("a")).toMatchAt({
            match: "",
            index: 1
          });
        });

        it("refuses a further caret after one no alternative of the group before it could hold", () => {
          expect(new PartialMatchRegExp(/^(a|b)^^x/m).exec("")).toBeNull();
          expect(new PartialMatchRegExp(/(a|b)^^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/(a)^^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/(a|\n)^^x/m).exec("a")).toMatchAt({
            match: "",
            index: 1
          });
          expect(new PartialMatchRegExp(/(a\n|b\n)^^x/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
        });

        it.each([/(a|b|c)^^x/m, /(a|b|c)^^/m, /(a|b|c|d)^^/m])(
          "keeps every alternative refused for a further caret, however many alternatives the group has, in %s",
          (pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("a")).toBeNull();
          }
        );

        it.each([
          [/(?:\s*a?|b)^^/m, "a"],
          [/(?:\s*a?|b)^^/m, " a"],
          [/(?:\s*a*|b)^^/m, "a"],
          [/(?:\s*a{0}|b)^^/m, "a"],
          [/(?:\n*a?|b)^^/m, "a"],
          [/(?:(\n)*a?|b)^^/m, "a"],
          [/(()*a{0}|b)^^/m, "a"],
          [/(()*a{0}|b)^^/m, " a"]
        ])(
          "leaves an atom the first caret refused optional for a further caret, in %s on %j",
          (pattern, input) => {
            expect(new PartialMatchRegExp(pattern).exec(input)).toMatchAt({
              match: "",
              index: 0
            });
          }
        );

        it("still sees the lookaheads of a group's alternatives after the first caret inserts into them", () => {
          expect(
            new PartialMatchRegExp(/(?:\s*a?(?=x)|b)^^/m).exec("a")
          ).toMatchAt({ match: "", index: 1 });
          expect(
            new PartialMatchRegExp(/(?:\s*a?|b(?=c))^^/m).exec("b")
          ).toMatchAt({ match: "", index: 0 });
        });

        it.each([/((?:a)\s*(?=x))^^/m, /((a)\1(?=x))^^/m])(
          "still sees the lookaheads of a group without alternatives after the first caret inserts into it, in %s",
          (pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
          }
        );

        it("looks through a lookahead ending the group before it, to the atom that decides the caret", () => {
          expect(new PartialMatchRegExp(/(a(?=b))^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/(a(?=b)|c)^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/^-(a(?=b)|c(?=d))^x/m).exec("-")).toBeNull();
          expect(new PartialMatchRegExp(/(^a(?=b))^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/(^a(?=b)|^c)^x/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/(a\n(?=b))^x/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
        });

        it("gives the caret a branch of its own after a quantifier ending the group before it", () => {
          expect(new PartialMatchRegExp(/([a]\D?)^/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
          expect(new PartialMatchRegExp(/(\D{2})^|/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
        });

        describe("a group the input runs out inside, whose body ends in a nested group or can match nothing", () => {
          it.each([
            [/((a\n))^/m, "a", "a", 0],
            [/(a(\n))^/m, "a", "a", 0],
            [/(a(\n|b))^/m, "a", "a", 0],
            [/(?:(?:a\n))^/m, "a", "a", 0],
            [/(a\n|)^/m, "a", "a", 0],
            [/(a\n|)$^/m, "a", "a", 0],
            [/(\W{2}|)^b/m, "-", "-", 0],
            [/(?:b|((a)\n))^/m, "a", "a", 0],
            [/(?:b|((a|-)\n))^/m, "a", "a", 0],
            [/(?:b|(?i:a\n))^/m, "a", "a", 0],
            [/(?:b|(?s:(a).))^/m, "a", "a", 0],
            [/\n\b(-|)^/m, "\n", "\n", 0],
            [/-(?:b|(\n(?=a)))^a/m, "-", "-", 0],
            [/a(?:b|(\n)+)^/m, "a\n", "a\n", 0],
            [/a(?:b|(\n|-)+)^/m, "a\n", "a\n", 0],
            [/(?:b|a\n+)^/m, "a", "a", 0],
            [/(?:b|a\n{1,2})^/m, "a", "a", 0],
            [/(|a)^(?=^)\n/m, "", "", 0],
            [/a(?:\n|)(?=a)^^/m, "a", "a", 0]
          ])(
            "keeps the prefix a continuation completes, at the index it completes from: %s on %j",
            (pattern, input, match, index) => {
              const partial = new PartialMatchRegExp(pattern);
              const result = partial.exec(input);

              expect(result).toMatchAt({ match, index });
              expect(result && hitEnd(partial, result)).toBe(true);
            }
          );

          it.each([
            [/((?:a|\n)-*|a())^b/m, "\nb"],
            [/(?:|\n+|)^^-/m, "-"],
            [/((\n|-))^/m, "\n"],
            [/(?:x|\n(?=b|-))^b/m, "\nb"],
            [/(a?())^-/m, "-"]
          ])(
            "matches in full where the input already completes the match: %s on %j",
            (pattern, input) => {
              const partial = new PartialMatchRegExp(pattern);
              const result = partial.exec(input);

              expect(result).toMatchAt({ match: input, index: 0 });
              expect(result && hitEnd(partial, result)).toBe(false);
            }
          );

          it("judges an alternative that matches nothing where nothing precedes the group as written", () => {
            const partial = new PartialMatchRegExp(/a|(\n|)^/m);
            const result = partial.exec("b");

            expect(result).toMatchAt({ match: "", index: 0 });
            expect(result && hitEnd(partial, result)).toBe(false);
          });

          it.each([/(?:A?|b\n)^/my, /(?:A*|b\s?)^/my, /(?:|b\s?)^/my])(
            "keeps a sticky prefix viable after an earlier alternative that can match nothing, in %s",
            (pattern) => {
              const partial = new PartialMatchRegExp(pattern);
              partial.lastIndex = 1;
              const result = partial.exec("ab");

              expect(result).toMatchAt({ match: "b", index: 1 });
              expect(result && hitEnd(partial, result)).toBe(true);
            }
          );

          it("keeps the captures of the nested groups the input ran out in", () => {
            expect([...(new PartialMatchRegExp(/((a\n))^/m).exec("a") ?? [])]).toEqual(["a", "a", "a"]);
            expect(new PartialMatchRegExp(/(a(\n))^/m).exec("a")?.[2]).toBe("");
            expect([...(new PartialMatchRegExp(/((\n))^/m).exec("a") ?? [])]).toEqual(["", "", ""]);
          });

          it("leaves a nested group unmatched where its alternative can't end a line", () => {
            const result = new PartialMatchRegExp(/((a)|)^/m).exec("");

            expect(result).toMatchAt({ match: "", index: 0 });
            expect(result?.[1]).toBe("");
            expect(result?.[2]).toBeUndefined();
            expect(new PartialMatchRegExp(/(($-)|)^a/m).exec("")?.[2]).toBeUndefined();
          });

          it.each([
            [/a(|-)^/m, "a"],
            [/a(-|)^/m, "a"],
            [/a\b(-|)^/m, "a"],
            [/a((|-))^/m, "a"]
          ])(
            "refuses an alternative that matches nothing after an atom that can't end a line: %s on %j",
            (pattern, input) => {
              expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
            }
          );
        });

        it.each([
          ["a star", /\W*^/m],
          ["a plus", /\W+^/m]
        ])(
          "after %s, the position can still move, so a run to the end stays viable at its own index",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("-")).toMatchAt({
              match: "-",
              index: 0
            });
            expect(new PartialMatchRegExp(pattern).exec("--")).toMatchAt({
              match: "--",
              index: 0
            });
          }
        );

        it("after a lazy quantifier, the caret is judged where the quantifier stopped", () => {
          expect(new PartialMatchRegExp(/\W*?^/m).exec("-")).toMatchAt({
            match: "",
            index: 0
          });
        });

        it("after a backreference, the caret is judged against the text the backreference consumed", () => {
          const partial = new PartialMatchRegExp(/(\W)\1^/m);

          expect(partial.exec("\n\n")).toMatchAt({ match: "\n\n", index: 0 });
          expect(partial.exec("\n")).toMatchAt({ match: "\n", index: 0 });
        });

        it.each([
          ["a positive lookahead", /(?=\w)^x/m],
          ["a negative lookahead", /(?!a)^x/m],
          ["a positive lookbehind", /(?<=a)^x/m],
          ["a negative lookbehind", /(?<!z)^x/m],
          ["an alternative boundary", /^x|^y/m]
        ])(
          "after %s, nothing on the caret's own path consumed input, so its position is fixed and the start anchor still refuses the empty match at the end",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).test("a\nb")).toBe(false);
          }
        );

        it("follows a multiline modifier into and out of scope", () => {
          expect(new PartialMatchRegExp(/(?m:\W^)/).exec("-")).toMatchAt({
            match: "",
            index: 1
          });
          expect(new PartialMatchRegExp(/(?m:\W^)/).exec("\n")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/\W(?-m:^)/m).exec("-")).toBeNull();
        });

        it("keeps a caret after a group that turns multiline off in the enclosing multiline scope", () => {
          expect(new PartialMatchRegExp(/^(?-m:\n)^a/m).exec("\na")).toMatchAt({
            match: "\na",
            index: 0
          });
          expect(new PartialMatchRegExp(/(?-m:\n)^/m).exec("\n")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/(?-m:\n)^x/m).exec("\n")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/-(?:b|(?-m:a\n))^/m).exec("-a\n")).toMatchAt({
            match: "-a\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/-(?:b|(?-m:a\n))^b/m).exec("-a\nb")).toMatchAt({
            match: "-a\nb",
            index: 0
          });
        });

        it.each([/(?:a|\n)^^/m, /(\n)^^/m])(
          "judges a second caret against the group the first one wrapped, in %s",
          (pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          }
        );

        it.each([/(\n)(?=\n)^^/m, /(\n)(?=\n)^(?=\n)^/m, /(\n)(?=^|b)^/m])(
          "keeps lookahead spans aligned after a caret wraps the group before them, in %s",
          (pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          }
        );

        it("judges a caret after a caret inserted at an uncertain position", () => {
          expect(new PartialMatchRegExp(/\W*^^/m).exec("-")).toMatchAt({
            match: "-",
            index: 0
          });
        });

        it("leaves a lookahead before a caret inserted at an uncertain position in place", () => {
          const partial = new PartialMatchRegExp(/(?=\W)\W*^(?=\n)^/m);

          expect(partial.exec("-")).toMatchAt({ match: "-", index: 0 });
          expect(partial.exec("a")).toMatchAt({ match: "", index: 1 });
        });

        it.each([
          [/ba^/m, "b"],
          [/\Wa^/m, "-"],
          [/\n-^/m, "\n"],
          [/x(?=^y)/m, "x"]
        ])(
          "refuses a caret after an atom that cannot end a line, since no continuation can start a line there: %s on %j",
          (pattern, input) => {
            expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
          }
        );

        it.each([
          [/^a+^b/m, "a"],
          [/^[a-z]+^b/m, "abc"],
          [/\na+^/m, "\n"],
          [/a+?^b/m, "a"],
          [/\S+^b/m, "a"],
          [/\p{L}+^b/mu, "a"],
          [/[\p{L}--[b]]+^c/mv, "a"]
        ])(
          "refuses a caret after a quantified atom that cannot end a line: %s on %j",
          (pattern, input) => {
            expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
          }
        );

        it.each([
          [/\W*(a)^/m, "-"],
          [/(a)^/m, "a"],
          [/a*(a)^/m, "a"],
          [/\W(a+)^/m, "-"],
          [/\W(a{2,})^/m, "-a"],
          [/\W((a))^/m, "-"],
          [/\W(?:a|(b))^/m, "-"],
          [/\W(?:a|(?i:b))^/m, "-"],
          [/a((\b))^/m, "a"],
          [/(?s:b())^/m, "b"],
          [/(?:b|((a)\1-))^/m, "a"],
          [/(?:b|(-)+)^/m, "-"],
          [/(?:b|(a|-)+)^/m, "a"],
          [/((a|-)+)^/m, "-"],
          [/-(?:b|(a(?=\n)))^/m, "-a"],
          [/((a(?=b))+)^/m, "a"],
          [/((?:b|a(?=b))+)^/m, "a"],
          [/-((a(?=b)){2})^/m, "-a"],
          [/(((?:b|(a(?=b))+)))^/m, "a"]
        ])(
          "refuses a caret after a group whose body cannot end a line: %s on %j",
          (pattern, input) => {
            expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
          }
        );

        it("holds the caret after a quantified atom that cannot end a line only where it repeated zero times", () => {
          expect(new PartialMatchRegExp(/\na*^/m).exec("\na")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/\na{0,2}^/m).exec("\na")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/\Wa*^/m).exec("a")).toMatchAt({
            match: "",
            index: 1
          });
        });

        it("judges . by the dot-all scope it is walked in", () => {
          expect(new PartialMatchRegExp(/.+^b/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/.+^b/ms).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
          expect(new PartialMatchRegExp(/(?s:.+^b)/m).exec("a")).toMatchAt({
            match: "a",
            index: 0
          });
          expect(new PartialMatchRegExp(/(?-s:.+^b)/ms).exec("a")).toBeNull();
        });

        it("keeps the caret uncertain after a part that can end a line", () => {
          expect(new PartialMatchRegExp(/[^a]+^b/m).exec("b")).toMatchAt({
            match: "b",
            index: 0
          });
          expect(new PartialMatchRegExp(/\W(?:\n|b)^/m).exec("-")).toMatchAt({
            match: "-",
            index: 0
          });
          expect(new PartialMatchRegExp(/\W(\n+)^/m).exec("-")).toMatchAt({
            match: "-",
            index: 0
          });
        });

        it("looks through a group whose body ends in an atom that cannot end a line, where the caret holds only if the atom repeated zero times", () => {
          const zeroOrMore = new PartialMatchRegExp(/\W(a*)^/m);

          expect(zeroOrMore.exec("-")).toMatchAt({ match: "", index: 1 });
          expect(zeroOrMore.exec("\n")).toMatchAt({ match: "\n", index: 0 });
          expect(zeroOrMore.exec("\n")?.[1]).toBe("");
          expect(new PartialMatchRegExp(/\W(\na*)^/m).exec("-\na")).toMatchAt({
            match: "-\n",
            index: 0
          });
        });

        it("looks through a group that consumes nothing", () => {
          expect(new PartialMatchRegExp(/\W(\b)^/m).exec("-")).toMatchAt({
            match: "",
            index: 1
          });
          expect(new PartialMatchRegExp(/\W(\b)^/m).exec("\n")).toMatchAt({
            match: "\n",
            index: 0
          });
          expect(new PartialMatchRegExp(/\W((?=\n))^/m).exec("-")).toMatchAt({
            match: "",
            index: 1
          });
          expect(new PartialMatchRegExp(/\W(?-m:^)^/m).exec("-")).toBeNull();
          expect(new PartialMatchRegExp(/\W*(\b)^/m).exec("-")).toMatchAt({
            match: "-",
            index: 0
          });
        });

        describe("a caret leading a multiline modifier group body", () => {
          it("is judged against the part before the group", () => {
            expect(new PartialMatchRegExp(/\W(?m:^)/).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(?m:^)/).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
            expect(new PartialMatchRegExp(/[^a]{1,}(?m:^)/u).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(?i:^x)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("still holds the start-anchor mitigation when nothing precedes the group", () => {
            expect(new PartialMatchRegExp(/(?m:^x)/).test("a\nb")).toBe(false);
            expect(new PartialMatchRegExp(/(?m:^x)/).test("a")).toBe(false);
          });

          it("stays inside a quantified modifier group", () => {
            expect(new PartialMatchRegExp(/\W(?m:^)?/).exec("-")).toMatchAt({
              match: "-",
              index: 0
            });
          });

          it("leaves a group it is moved in front of skippable, so a later line can still open it", () => {
            expect(new PartialMatchRegExp(/\n((?m:^a))/).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\n(?:(?m:^a))b/).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });
        });

        describe("a caret leading a group body", () => {
          const groups: [string, RegExp, RegExp][] = [
            ["a capturing group", /(^x)/m, /a(^x)/m],
            ["a non-capturing group", /(?:^x)/m, /a(?:^x)/m],
            ["a named group", /(?<g>^x)/m, /a(?<g>^x)/m],
            ["a nested group", /((^x))/m, /a((^x))/m],
            ["a group whose every alternative is anchored", /(^y|^x)/m, /a(^y|^x)/m],
            [
              "a modifier group with an alternative anchored inside a nested group",
              /(?i:^y|(^x))/m,
              /a(?i:^y|(^x))/m
            ],
            ["a quantified group", /(^x)+/m, /a(^x)+/m],
            ["a quantified modifier group", /(?i:^y|^x\n){2}/m, /a(?i:^y|^x\n){2}/m]
          ];

          it.each(groups)(
            "still holds the start-anchor mitigation when nothing precedes %s",
            (_, pattern) => {
              const partial = new PartialMatchRegExp(pattern);

              expect(partial.exec("a")).toBeNull();
              expect(partial.exec("a\nb")).toBeNull();
              expect(partial.exec("a\n")).toMatchAt({ match: "", index: 2 });
            }
          );

          it.each(groups)(
            "refuses the caret after an atom before %s that cannot end a line",
            (_, __, pattern) => {
              expect(new PartialMatchRegExp(pattern).exec("a")).toBeNull();
            }
          );

          it("is judged against the part before the group", () => {
            expect(new PartialMatchRegExp(/\W(^x)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\n(^x)/m).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
            expect(new PartialMatchRegExp(/\s+(?:^x)/m).exec(" ")).toMatchAt({
              match: " ",
              index: 0
            });
            expect(new PartialMatchRegExp(/\W(^y|^x)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(?i:^x)+/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("keeps the captures of the group", () => {
            const partial = new PartialMatchRegExp(/\n(^xy)/m);

            expect(partial.exec("\n")?.[1]).toBe("");
            expect(partial.exec("\nx")?.[1]).toBe("x");
            expect(
              new PartialMatchRegExp(/\n(?<g>^x)/m).exec("\nx")?.groups?.g
            ).toBe("x");
            expect(new PartialMatchRegExp(/\n(^y|^(x))/m).exec("\nx")?.[2]).toBe(
              "x"
            );
          });

          it("refuses a group whose body the caret makes unsatisfiable", () => {
            expect(new PartialMatchRegExp(/\W(b^)/m).exec("-")).toBeNull();
            expect(new PartialMatchRegExp(/\W(b^|\n)/m).exec("-")).toMatchAt({
              match: "-",
              index: 0
            });
            expect(new PartialMatchRegExp(/a(()^)/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/((a)^)/m).exec("")).toBeNull();
          });

          it("judges a caret its body leaves after a part that cannot end a line against the part before the group", () => {
            expect(new PartialMatchRegExp(/\W(\S*^)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(\S*^)/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(\S*?^)/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(?i:\S*^)b/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("keeps a modifier group skippable where its body leaves a caret it cannot move in front", () => {
            expect(new PartialMatchRegExp(/\W(?i:^|\w^)b/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/\W(?i:(?:\S*)^)b/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("refuses a group whose body leaves a caret only the start of the input can hold", () => {
            expect(new PartialMatchRegExp(/((?-m:^x))/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/\W((?-m:^x))/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/((?-m:^x|^y))/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/a(b^(?-m:^x))/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/a(b^(?-m:^x))/m).exec("")).toBeNull();
          });

          it("refuses a later repetition of a group whose body cannot end a line", () => {
            expect(new PartialMatchRegExp(/(^a){2}/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/(?i:^a){2}/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/(^a|^b){2,}/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/(^a(?=b)){2}/m).exec("a")).toBeNull();
          });

          it("keeps a later repetition of a group whose body can end a line", () => {
            expect(new PartialMatchRegExp(/(^a\n){2}/m).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
            expect(new PartialMatchRegExp(/(?:^a|^b\n){2}/m).exec("b\n")).toMatchAt({
              match: "b\n",
              index: 0
            });
            expect(new PartialMatchRegExp(/(^a)+/m).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
            expect(new PartialMatchRegExp(/(^a(?=b)\n){2}/m).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
          });

          it("stays viable for an optional or repeated group", () => {
            expect(new PartialMatchRegExp(/\W(^)?/m).exec("-")).toMatchAt({
              match: "-",
              index: 0
            });
            expect(new PartialMatchRegExp(/\s+(^a)+/m).exec(" ")).toMatchAt({
              match: " ",
              index: 0
            });
          });

          it("keeps the capture of a group nested in a quantified group whose body it leads", () => {
            const partial = new PartialMatchRegExp(/\n(?:(^a))+/m);

            expect(partial.exec("\n")).toMatchAt({ match: "\n", index: 0 });
            expect(partial.exec("\n")?.[1]).toBe("");
          });

          it("leaves the group unmatched where what follows the caret it leads can never hold", () => {
            const result = new PartialMatchRegExp(/(?:a\n(?:(^(?=a)$)^))?a/m).exec("a");

            expect(result).toMatchAt({ match: "a", index: 0 });
            expect(result?.[1]).toBeUndefined();
          });

          it("refuses a caret hoisted out of a group nested in a quantified modifier group, after an atom that cannot end a line", () => {
            expect(new PartialMatchRegExp(/a(?i:(^a))+/m).exec("a")).toBeNull();
          });
        });

        describe("accepted limits", () => {
          it("accepts in the safe direction after a bounded quantifier saturated at the end, or a backreference, where the position could not in fact move", () => {
            expect(new PartialMatchRegExp(/\W{2}^/m).exec("--")).toMatchAt({
              match: "--",
              index: 0
            });
            expect(new PartialMatchRegExp(/\W{1,2}^/m).exec("--")).toMatchAt({
              match: "--",
              index: 0
            });
            expect(new PartialMatchRegExp(/(\W)\1^/m).exec("--")).toMatchAt({
              match: "--",
              index: 0
            });
          });

          it.each([
            [/^(a)\1^b/m, "aa"],
            [/(a)\1^/m, "a"],
            [/(?s:.)+^b/m, "a"],
            [/(a)(?:b|\1+)^/m, "aa"],
            [/a(?:b|(-)*)^/m, "a-"],
            [/a(?:b|(?s:-)+)^/m, "a-"],
            [/a(?:b|(?=a)+)^/m, "a"],
            [/\W(?:a|(?s:b))^/m, "-"],
            [/(b)(?-m:^)^/m, "b"],
            [/(?i:b)(\b)^/m, "b"],
            [/(\W)\1(\b)^/m, "--"],
            [/(a)(-|)^/m, "a"],
            [/(a)\1(-|)^/m, "aa"],
            [/a(?s:-|)^/m, "a"]
          ])(
            "accepts in the safe direction after a backreference, a quantified group, a group that turns m or s on or off, or a group or alternative that consumes nothing behind anything but an atom: %s on %j",
            (pattern, input) => {
              expect(new PartialMatchRegExp(pattern).exec(input)).toMatchAt({
                match: input,
                index: 0
              });
            }
          );

          it("refuses a caret after a group repeated at least once whose body can't end a line", () => {
            expect(new PartialMatchRegExp(/(a)+^b/m).exec("a")).toBeNull();
            expect(new PartialMatchRegExp(/(?:a|b){2}^/m).exec("b")).toBeNull();
            expect(new PartialMatchRegExp(/(?:(?=a)a|b){1,2}?^/m).exec("a")).toBeNull();
            expect(/(?:a|\n){2}^/m.exec("a\n")?.index).toBe(0);
            expect(new PartialMatchRegExp(/(?:a|\n){2}^/m).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
          });

          it("does not refuse a caret after a backreference to a group that may not have participated", () => {
            expect(new PartialMatchRegExp(/\n(a)?\1^/m).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
          });

          it("leaves a caret leading an alternative of a lookahead body verbatim, refusing a prefix a line terminator still to arrive would satisfy", () => {
            expect(new PartialMatchRegExp(/\W(?=^a|^b)/m).exec("-")).toBeNull();
          });

          it("folds a contradictory lookahead-and-$ chain the same way it already folds a plain literal, since transparency does not change the fold's own accepted direction", () => {
            expect(new PartialMatchRegExp(/\W(?=x)$^/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
          });
        });

        it("looks through a quantified negative lookahead, which consumes nothing, keeping the groups inside it", () => {
          expect(new PartialMatchRegExp(/a(?!b)?^c/m).exec("a")).toBeNull();
          expect(new PartialMatchRegExp(/\n(?!b)?^c/m).exec("a")).toMatchAt({
            match: "",
            index: 1
          });
          expect([
            ...(new PartialMatchRegExp(/(?!((?<g0>)))?^((?<g>)\k<g0>)/im).exec("a") ?? [])
          ]).toEqual(["", undefined, undefined, "", ""]);
          expect(new PartialMatchRegExp(/(?!(?<g0>))?^\k<g0>/m).exec("k<g0>")).toMatchAt({
            match: "",
            index: 0
          });
        });

        it.each([
          ["an end anchor", /\W$^/m],
          ["a positive lookahead", /\W(?=\n)^/m],
          ["a negative lookahead", /\W(?!x)^/m],
          ["a negative lookbehind", /\W(?<!x)^/m],
          ["a word boundary", /\W\b^/m],
          ["a non-word boundary", /\W\B^/m]
        ])(
          "reaches back over %s to the atom, since assertions at one position commute",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(pattern).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
          }
        );

        it.each([
          ["two positive lookaheads", /\W(?=\n)(?=\n)^/m],
          ["a positive lookahead then an end anchor", /\W(?=\n)$^/m],
          ["an end anchor then a positive lookahead", /\W$(?=\n)^/m],
          ["a positive lookahead then a negative lookahead", /\W(?=\n)(?!x)^/m],
          ["a negative lookahead then a positive lookahead", /\W(?!x)(?=\n)^/m],
          ["three positive lookaheads", /\W(?=\n)(?=\n)(?=\n)^/m]
        ])(
          "reaches back through a chain of %s to the atom, since assertions at one position commute",
          (_, pattern) => {
            expect(new PartialMatchRegExp(pattern).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(pattern).exec("\n")).toMatchAt({
              match: "\n",
              index: 0
            });
          }
        );

        it("is order-independent when a positive and a negative lookahead both precede the caret", () => {
          expect(new PartialMatchRegExp(/\W(?=\n)(?!b)^y/m).exec("-")).toMatchAt(
            { match: "", index: 1 }
          );
          expect(new PartialMatchRegExp(/\W(?!b)(?=\n)^y/m).exec("-")).toMatchAt(
            { match: "", index: 1 }
          );
        });

        it("pops the lookahead chain correctly when a group sits between an earlier lookahead and the caret's own chain", () => {
          expect(
            new PartialMatchRegExp(/(\W)(?=\n)(?=\n)^y/m).exec("-")
          ).toMatchAt({ match: "", index: 1 });
        });

        describe("a caret leading a lookahead body", () => {
          it("is judged against the part before the lookahead in the enclosing sequence", () => {
            expect(new PartialMatchRegExp(/\W(?=^y)/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("folds into a truncatable atom before the lookahead, keeping the rest of the body", () => {
            expect(new PartialMatchRegExp(/[^](?=^)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/[^](?=^y)/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("wraps a group before the lookahead", () => {
            expect(new PartialMatchRegExp(/(\W)(?=^y)/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("inserts an uncertain-position caret after a backreference or quantifier before the lookahead", () => {
            expect(
              new PartialMatchRegExp(/(\W)\1(?=^y)/m).exec("--")
            ).toMatchAt({ match: "--", index: 0 });
            expect(new PartialMatchRegExp(/\W*(?=^y)/m).exec("-")).toMatchAt({
              match: "-",
              index: 0
            });
          });

          it("stays inside a lookahead body with a top-level alternation, since hoisting it out would apply it to every alternative", () => {
            expect(new PartialMatchRegExp(/^a(?=^|b)/m).exec("ab")).toMatchAt({
              match: "a",
              index: 0
            });
            expect(new PartialMatchRegExp(/x(?=^a|b)/m).exec("xb")).toMatchAt({
              match: "x",
              index: 0
            });
            expect(new PartialMatchRegExp(/\W*(?=^|b)/m).exec("-b")).toMatchAt({
              match: "-",
              index: 0
            });
          });

          it("still hoists out of a body whose alternation is nested in a group", () => {
            expect(new PartialMatchRegExp(/\W(?=^(?:a|b))/m).exec("-")).toMatchAt({
              match: "",
              index: 1
            });
          });

          it("hoists out of a lookahead followed by a brace that does not quantify it", () => {
            const partial = new PartialMatchRegExp(new RegExp("\\W(?=^){", "m"));

            expect(partial.exec("-")).toMatchAt({ match: "", index: 1 });
            expect(partial.exec("\n{")).toMatchAt({ match: "\n{", index: 0 });
          });

          it("bubbles out through a nested lookahead to the true enclosing sequence", () => {
            expect(
              new PartialMatchRegExp(/\W(?=(?=^y))/m).exec("-")
            ).toMatchAt({ match: "", index: 1 });
          });

          it.each([
            [/\n(?= *^)/m, "a", "", 1],
            [/-\n(?= *^)/m, "a-", "-", 1],
            [/-\n(?=x?^)/m, "a-", "-", 1],
            [/-\n(?=x*^)/m, "a-", "-", 1],
            [/-\n(?=x{0,2}^)/m, "a-", "-", 1],
            [/[^a]\n+(?= *^A*)/m, "a b--", "-", 4],
            [/\W(?=\B^-)/m, "-", "", 1],
            [/\W(?=()^-)/m, "-", "", 1],
            [/\n(?=^^)/m, "a", "", 1],
            [/\n(?=^ *^)/m, "a", "", 1],
            [/\n(?=(?=^)^)/m, "a", "", 1]
          ])(
            "is judged against the part before the lookahead where it leads the body behind assertions or atoms that can only repeat zero times: %s on %j",
            (pattern, input, match, index) => {
              const partial = new PartialMatchRegExp(pattern);
              const result = partial.exec(input);

              expect(result).toMatchAt({ match, index });
              expect(result && hitEnd(partial, result)).toBe(true);
            }
          );

          it("still holds the start-anchor mitigation when nothing precedes the lookahead", () => {
            expect(new PartialMatchRegExp(/(?=^y)/m).test("a\nb")).toBe(false);
          });

          it("stays inside the lookahead when the lookahead itself is quantified, since bubbling it out would drop the option to skip the lookahead entirely", () => {
            expect(new PartialMatchRegExp(/(?=^)?$/m).exec("a")).toMatchAt({
              match: "",
              index: 1
            });
            expect(new PartialMatchRegExp(/[^](?=^)?/m).exec("a")).toMatchAt({
              match: "a",
              index: 0
            });
            expect(
              new PartialMatchRegExp(new RegExp("[^](?=^){0,1}", "m")).exec("a")
            ).toMatchAt({ match: "a", index: 0 });
          });

          it("stops the bubble at a quantified lookahead partway up a nested chain", () => {
            expect(
              new PartialMatchRegExp(/x(?=(?=^y)?)/m).exec("x")
            ).toMatchAt({ match: "x", index: 0 });
          });
        });
      });

      it("should support matching an unanchored pattern wherever its literal text occurs, unaffected by line boundaries", () => {
        const pattern = new PartialMatchRegExp(/foo/m);
        expect(pattern.test("f")).toBe(true);
        expect(pattern.test("fo")).toBe(true);
        expect(pattern.test("foo")).toBe(true);
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Word_boundary_assertion
  describe("word boundary assertions", () => {
    it("should support partial matching of word boundary assertions", () => {
      const input = /\bfoo\b/;
      const partial = new PartialMatchRegExp(input);

      expect(partial).toMatchPartially({ characters: "foo".split("") });

      expect(partial.exec(" foo")).toMatchAt({ match: "foo", index: 1 });
      expect(partial.exec("foo ")).toMatchAt({ match: "foo", index: 0 });
      expect(partial.exec("xfoo")).toNotMatch();
      expect(partial.exec("foox")).toNotMatch();
    });

    it("should support partial matching of non-word boundary assertions", () => {
      const input = /\Bfoo\B/;
      const partial = new PartialMatchRegExp(input);
      const string = "xfooy";

      for (let i = 1; i < string.length; i++) {
        const partialString = string.slice(0, i);
        const result = partial.exec(partialString);
        expect(result).toMatchAt({ match: partialString.slice(1), index: 1 });
      }

      expect(partial.exec("xfooy")).toMatchAt({ match: "foo", index: 1 });
      expect(partial.exec(" foo ")).toNotMatch();
    });
  });

  describe("parity with reference implementations", () => {
    // Apache Lucene TestRegExp.java — testRegExpNoStackOverflow: Lucene verifies its automaton builder does not stack-overflow on very deeply nested patterns.
    describe("deep nesting safety (Lucene-inspired)", () => {
      it("should not throw on a high-count top-level alternation (wide pattern)", () => {
        const width = 1000;
        const pattern = new RegExp(
          Array(width).fill("(?:a)").join("|") + "|(?:b)"
        );
        const partial = new PartialMatchRegExp(pattern);
        expect(() => partial.exec("a")).not.toThrow();
        expect(() => partial.exec("b")).not.toThrow();
        expect(() => partial.exec("z")).not.toThrow();
      });

      it("should not throw on deeply nested non-capturing groups", () => {
        const depth = 100;
        const pattern = new RegExp(
          "(?:".repeat(depth) + "a" + ")".repeat(depth) + "suffix"
        );
        const partial = new PartialMatchRegExp(pattern);
        expect(() => partial.exec("a")).not.toThrow();
        expect(() => partial.exec("asuffix")).not.toThrow();
      });
    });

    // Apache Lucene TestRegExp.java — testRepeatWithEmptyString: Lucene tests quantifiers whose subpatterns can match an empty string (e.g. [^y]*{1,2}).
    describe("quantifiers over empty-matching subpatterns (Lucene-inspired)", () => {
      it("should support patterns where the quantified atom matches zero characters (a*suffix)", () => {
        const partial = new PartialMatchRegExp(/a*suffix/);
        // zero repetitions of "a" — falls through directly to "suffix"
        expect(partial.exec("s")).toMatchAt({ match: "s", index: 0 });
        expect(partial.exec("suffix")).toMatchAt({ match: "suffix", index: 0 });
        expect(partial.exec("asuffix")).toMatchAt({
          match: "asuffix",
          index: 0
        });
        expect(partial.exec("aas")).toMatchAt({ match: "aas", index: 0 });
      });

      it("should support optional (?) quantifier where the atom matches zero characters", () => {
        const partial = new PartialMatchRegExp(/a?suffix/);
        expect(partial.exec("s")).toMatchAt({ match: "s", index: 0 });
        expect(partial.exec("as")).toMatchAt({ match: "as", index: 0 });
        expect(partial.exec("suffix")).toMatchAt({ match: "suffix", index: 0 });
        expect(partial.exec("asuffix")).toMatchAt({
          match: "asuffix",
          index: 0
        });
      });

      it("should support character class quantifier that can match empty (Lucene [^y]*{1,2} style)", () => {
        const partial = new PartialMatchRegExp(/^[^y]*suffix/);
        expect(partial).toMatchPartially({
          characters: ["a", "b", ..."suffix".split("")]
        });
      });

      it("should not match when the excluded character appears where the anchored quantifier must match zero characters", () => {
        const partial = new PartialMatchRegExp(/^[^y]*suffix/);
        expect(partial.exec("ysuffix")).toNotMatch();
      });
    });

    // Apache Lucene TestRegExp.java — testUnicodeAsciiInsensitiveFlags: Lucene explicitly tests Unicode case folding (σ/Σ, ῼ, ﬗ) with case-insensitive flags.
    describe("Unicode case folding (Lucene-inspired)", () => {
      it("should support case-insensitive partial matching of Greek lowercase sigma (σ) against uppercase (Σ)", () => {
        const partial = new PartialMatchRegExp(/σsuffix/iu);
        // Σ (U+03A3) is the uppercase of σ (U+03C3) under Unicode case folding
        expect(partial.exec("Σs")).toMatchAt({ match: "Σs", index: 0 });
        expect(partial.exec("σs")).toMatchAt({ match: "σs", index: 0 });
        expect(partial).toMatchPartially({
          characters: ["Σ", ..."suffix".split("")]
        });
      });

      it("should support case-insensitive partial matching of uppercase sigma (Σ) against lowercase (σ)", () => {
        const partial = new PartialMatchRegExp(/Σsuffix/iu);
        expect(partial.exec("σs")).toMatchAt({ match: "σs", index: 0 });
        expect(partial.exec("Σs")).toMatchAt({ match: "Σs", index: 0 });
      });

      it("should support case-insensitive partial matching of Greek capital letter omega with prosgegrammeni (ῼ)", () => {
        const partial = new PartialMatchRegExp(/ῼsuffix/iu);
        expect(partial.exec("ῼ")).toMatchAt({ match: "ῼ", index: 0 });
        expect(partial).toMatchPartially({
          characters: ["ῼ", ..."suffix".split("")]
        });
      });
    });

    // JDK RegExTest.java — hitEndTest: Java's Matcher.hitEnd() returns true when the engine consumed all input before failing, meaning a longer string could potentially produce a match (i.e. the input is a valid prefix). In this library, a non-empty exec result is the equivalent of hitEnd()=true, and an empty (or null) result is the equivalent of hitEnd()=false.
    describe("hitEnd() semantic equivalence (JDK-inspired)", () => {
      it("returns non-empty prefix match when input is a prefix of the pattern (hitEnd=true equivalent)", () => {
        // JDK: /^squidattack/.hitEnd("squid") === true — engine ran off end of input
        const partial = new PartialMatchRegExp(/^squidattack/);
        expect(partial.exec("squid")?.[0]).toBe("squid");
      });

      it("returns null when input diverges from the pattern before end of input (hitEnd=false equivalent)", () => {
        // JDK: /^squidattack/.hitEnd("squack") === false — engine diverged at 4th char
        const partial = new PartialMatchRegExp(/^squidattack/);
        expect(partial.exec("squack")).toBeNull();
      });

      it("returns non-empty prefix when input is a prefix of a simple literal", () => {
        // JDK: /^abc/ on 'ab'
        const partial = new PartialMatchRegExp(/^abc/);
        expect(partial.exec("ab")?.[0]).toBe("ab");
      });

      it("returns null when input diverges early", () => {
        // JDK: /^abc/ on 'ad'
        const partial = new PartialMatchRegExp(/^abc/);
        expect(partial.exec("ad")).toBeNull();
      });

      it("returns non-empty partial match for a non-anchored pattern occurring mid-string (hitEnd=true via unanchored find)", () => {
        // JDK: /catattack/ on "attackattackattackcatatta" — hitEnd=true (prefix found at end)
        const partial = new PartialMatchRegExp(/catattack/);
        const m = partial.exec("attackattackattackcatatta");
        expect(m).toMatchObject({ 0: "catatta", index: 18 });
      });
    });

    // JDK RegExTest.java — caretAtEndTest: Java tests that ^ with MULTILINE matches at the start of a new line after \r (bare CR).
    describe("CRLF boundary in multiline mode (JDK caretAtEndTest-inspired)", () => {
      it("should recognise ^ at position 0 and after bare CR in multiline mode", () => {
        const partial = new PartialMatchRegExp(/^x?/gm);
        const m1 = partial.exec("\rfoo");
        expect(m1).toMatchObject({ index: 0 });
        if (m1?.[0] === "") partial.lastIndex++; // advance past zero-length match
        const m2 = partial.exec("\rfoo");
        expect(m2).toMatchObject({ index: 1 }); // ^ matches at start of new line after \r
      });

      it("should match $ before bare CR, since \\r is a line terminator in multiline mode", () => {
        const partial = new PartialMatchRegExp(/^foo$/m);
        expect(partial.exec("foo\r")).toMatchAt({ match: "foo", index: 0 });
      });
    });

    // JDK RegExTest.java — wordSearchTest: Java's Matcher.find(pos) advances through successive matches by position. The equivalent in JS is advancing lastIndex on a global-flag regex.
    describe("progressive find() via lastIndex (JDK wordSearchTest-inspired)", () => {
      it("should find successive word-prefixed partial matches by advancing lastIndex", () => {
        // JDK wordSearchTest: /\b/ on "word1 word2 word3" with progressive find(pos) calls
        const partial = new PartialMatchRegExp(/\bwor/g);
        const input = "word1 word2 word3";
        const positions: number[] = [];
        let m;
        while ((m = partial.exec(input)) !== null && m[0] !== "") {
          positions.push(m.index);
        }
        expect(positions).toEqual([0, 6, 12]);
      });

      it("should support find(position) equivalent by setting lastIndex before exec", () => {
        const partial = new PartialMatchRegExp(/\bwor/g);
        const input = "word1 word2 word3";
        // Start from position 6 (equivalent to JDK's find(6))
        partial.lastIndex = 6;
        const m = partial.exec(input);
        expect(m).toMatchObject({ 0: "wor", index: 6 });
      });
    });

    // PCRE2 testdata/testinput7, testinput15, testinput17, testinput18: Many cases map directly; others (JIT controls, POSIX wrapper, allusedtext metadata) are engine/interface-specific and therefore mapped conceptually.
    describe("PCRE2 testdata parity (ECMAScript-compatible subset)", () => {
      it("should support /abcd*/ style prefix matching (PCRE2 \\=ps / \\=ph inspired)", () => {
        const partial = new PartialMatchRegExp(/abcd*/);
        expect(partial.exec("xxxxab")).toMatchAt({ match: "ab", index: 4 });
        expect(partial.exec("xxxxabc")).toMatchAt({ match: "abc", index: 4 });
        expect(partial.exec("xxxxabcd")).toMatchAt({
          match: "abcd",
          index: 4
        });
      });

      it("should support case-insensitive /abcd*/ behaviour with uppercase input (PCRE2 /i inspired)", () => {
        const partial = new PartialMatchRegExp(/abcd*/i);
        expect(partial.exec("XXXXAB")).toMatchAt({ match: "AB", index: 4 });
        expect(partial.exec("XXXXABCD")).toMatchAt({
          match: "ABCD",
          index: 4
        });
      });

      it("should support /abc\\d*/ prefixes (PCRE2 inspired)", () => {
        const partial = new PartialMatchRegExp(/abc\d*/);
        expect(partial.exec("xxxxab")).toMatchAt({ match: "ab", index: 4 });
        expect(partial.exec("xxxxabc1")).toMatchAt({
          match: "abc1",
          index: 4
        });
      });

      it("should support /abc[de]*/ prefixes (PCRE2 inspired)", () => {
        const partial = new PartialMatchRegExp(/abc[de]*/);
        expect(partial.exec("xxxxab")).toMatchAt({ match: "ab", index: 4 });
        expect(partial.exec("xxxxabcde")).toMatchAt({
          match: "abcde",
          index: 4
        });
      });

      it("should support \\bthe cat\\b with both complete and partial prefixes (PCRE2 inspired)", () => {
        const partial = new PartialMatchRegExp(/\bthe cat\b/);
        expect(partial.exec("the cat")).toMatchAt({
          match: "the cat",
          index: 0
        });
        expect(partial.exec("the ca")).toMatchAt({ match: "the ca", index: 0 });
      });

      it("should support CR subjects for wildcard quantifier prefixes in dotAll mode (PCRE2 newline-mode inspired)", () => {
        const partial = new PartialMatchRegExp(/.{2,3}/s);
        expect(partial.exec("\r")).toMatchAt({ match: "\r", index: 0 });
        expect(partial.exec("\r\r")).toMatchAt({ match: "\r\r", index: 0 });
        expect(partial.exec("\r\r\r")).toMatchAt({ match: "\r\r\r", index: 0 });
      });

      it("should support CR subjects for single wildcard in dotAll mode (PCRE2 /./ newline-mode inspired)", () => {
        const partial = new PartialMatchRegExp(/./s);
        expect(partial.exec("\r")).toMatchAt({ match: "\r", index: 0 });
      });

      it("should support CR subjects for non-greedy wildcard quantifier prefixes in dotAll mode (PCRE2 /.{2,3}?/ inspired)", () => {
        const partial = new PartialMatchRegExp(/.{2,3}?/s);
        expect(partial.exec("\r")).toMatchAt({ match: "\r", index: 0 });
        expect(partial.exec("\r\r")).toMatchAt({ match: "\r\r", index: 0 });
        expect(partial.exec("\r\r\r")).toMatchAt({ match: "\r\r", index: 0 });
      });

      it("should support lookbehind-based partial continuation (PCRE2 /(?<=abc)123/ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=abc)123/);
        expect(partial.exec("xyzabc12")).toMatchAt({ match: "12", index: 6 });
        expect(partial.exec("xyzabc123")).toMatchAt({
          match: "123",
          index: 6
        });
      });

      it("should support boundary-sensitive partial continuation (PCRE2 /\\babc\\b/ inspired)", () => {
        const partial = new PartialMatchRegExp(/\babc\b/);
        expect(partial.exec("+++ab")).toMatchAt({ match: "ab", index: 3 });
        expect(partial.exec("+++abc+++")).toMatchAt({ match: "abc", index: 3 });
      });

      it("should support nested lookbehind with trailing wildcard (PCRE2 /(?<=(?<=a)b)c.*/ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=(?<=a)b)c.*/);
        expect(partial.exec("abc")).toMatchAt({ match: "c", index: 2 });
        expect(partial.exec("abcXYZ")).toMatchAt({
          match: "cXYZ",
          index: 2
        });
        expect(partial.exec("xbc")).toNotMatch();
      });

      it("should support fixed-width lookbehind with trailing wildcard (PCRE2 /(?<=ab)c.*/ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=ab)c.*/);
        expect(partial.exec("abc")).toMatchAt({ match: "c", index: 2 });
        expect(partial.exec("abcXYZ")).toMatchAt({
          match: "cXYZ",
          index: 2
        });
        expect(partial.exec("xbc")).toNotMatch();
      });

      it("should support inline lookbehind assertion near the split point (PCRE2 /abc(?<=bc)def/ inspired)", () => {
        const partial = new PartialMatchRegExp(/abc(?<=bc)def/);
        // PCRE2 allusedtext output may include left context; JS match arrays expose consumed text only.
        expect(partial.exec("xxxabcd")).toMatchAt({ match: "abcd", index: 3 });
        expect(partial.exec("xxxabcdef")).toMatchAt({
          match: "abcdef",
          index: 3
        });
      });

      it("should support lookbehind-gated continuation where only consumed text is returned (PCRE2 /(?<=ab)cdef/ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=ab)cdef/);
        expect(partial.exec("xxabcd")).toMatchAt({ match: "cd", index: 4 });
        expect(partial.exec("xxabcdef")).toMatchAt({
          match: "cdef",
          index: 4
        });
      });

      it("should support lookbehind-gated continuation for /(?<=abc)def/ (PCRE2 inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=abc)def/);
        expect(partial.exec("abc")).toMatchAt({ match: "", index: 3 });
        expect(partial.exec("abcde")).toMatchAt({ match: "de", index: 3 });
        expect(partial.exec("abcdef")).toMatchAt({
          match: "def",
          index: 3
        });
      });

      it("should support lookbehind-gated continuation for /(?<=123)abc/ (PCRE2 MARK-adjacent inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=123)abc/);
        expect(partial.exec("xxxx123a")).toMatchAt({ match: "a", index: 7 });
        expect(partial.exec("xxxx123abc")).toMatchAt({
          match: "abc",
          index: 7
        });
      });

      it("should support deeply nested lookbehind chains (PCRE2 /(?<=(?<=(?<=a)b)c)./ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=(?<=(?<=a)b)c)./);
        expect(partial.exec("123abcXYZ")).toMatchAt({ match: "X", index: 6 });
      });

      it("should support captures inside nested lookbehind (PCRE2 /(?<=ab(cd(?<=...)))./ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=ab(cd(?<=...)))./);
        const match = partial.exec("abcdX");
        expect(match).toMatchAt({ match: "X", index: 4 });
        expect(match).toMatchObject({ 1: "cd" });
      });

      it("should support alternate nesting layout for captures in lookbehind (PCRE2 /(?<=ab((?<=...)cd))./ inspired)", () => {
        const partial = new PartialMatchRegExp(/(?<=ab((?<=...)cd))./);
        const match = partial.exec("ZabcdX");
        expect(match).toMatchAt({ match: "X", index: 5 });
        expect(match).toMatchObject({ 1: "cd" });
      });

      it("should cover /abcd/ partial behaviour independently of engine mode (PCRE2 JIT/interpretive inspired)", () => {
        const partial = new PartialMatchRegExp(/abcd/);
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
        expect(partial.exec("abcd")).toMatchAt({ match: "abcd", index: 0 });
        expect(partial.exec("xyz")).toNotMatch();
      });

      it("should document that PCRE2 POSIX partial_hard behaviour has no JS equivalent", () => {
        // PCRE2 testinput18/testoutput18: partial_hard is ignored by the POSIX wrapper. This library has no POSIX API layer, so behaviour is a normal partial regex.
        const partial = new PartialMatchRegExp(/abc/);
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Backreference
  describe("backreferences", () => {
    [
      {
        name: "simple backreference, at end of string",
        input: /(a)\1/,
        testStrings: ["a", "aa"],
        expected: (str: string) => ({ 0: str, 1: "a" })
      },
      {
        name: "simple backreference, not at end of string",
        input: /(a)\1b/,
        testStrings: ["a", "aa", "aab"],
        expected: (str: string) => ({ 0: str, 1: "a" })
      },
      {
        name: "backreference with disjunction",
        input: /(a|b)\1/,
        testStrings: ["a", "aa", "b", "bb"],
        expected: ([char]: string) => ({ 1: char })
      },
      {
        name: "nested backreferences",
        input: /((a))\2\1/,
        testStrings: ["a", "aa", "aaa"],
        expected: () => ({ 1: "a", 2: "a" })
      },
      {
        name: "two-digit backreference",
        input: /((((((((((a))))))))))\10/,
        testStrings: ["a", "aa"],
        expected: () => ({
          10: "a"
        })
      },
      {
        name: "three-digit backreference",
        input:
          /((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((a))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))\100/,
        testStrings: ["a", "aa"],
        expected: () => ({
          100: "a"
        })
      },
      // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Named_backreference
      {
        name: "named backreference",
        input: /(?<char>a)\k<char>/,
        testStrings: ["a", "aa"],
        expected: (str: string) => ({ 0: str, groups: { char: "a" } })
      }
    ].forEach(({ name, input, testStrings, expected }) => {
      it(`should support pass-through of ${name} (despite not being able to partially match non-atomic captures, since matching is atomic)`, () => {
        const partial = new PartialMatchRegExp(input);
        for (const testString of testStrings) {
          const result = partial.exec(testString);
          expect(result).toMatchAt({ match: testString, index: 0 });
          expect(result).toMatchObject(expected(testString));
        }
      });
    });

    it("rejects input that diverges from an anchored backreference pattern immediately", () => {
      const partial = new PartialMatchRegExp(/^(ab)\1/);
      expect(partial.test("xy")).toBe(false);
      expect(partial.test("xyz")).toBe(false);
    });

    [
      {
        name: "simple backreference, at end of string",
        input: /^(a)\1/,
        validInputs: ["a", "aa"],
        expected: (str: string) => ({ 0: str, 1: "a" })
      },
      {
        name: "multi-character simple backreference, at end of string",
        input: /^(ab)\1/,
        validInputs: ["a", "ab", "aba", "abab"],
        expected: (str: string) => ({ 0: str, 1: "ab".slice(0, str.length) })
      },
      {
        name: "simple backreference, not at end of string",
        input: /^(a)\1b/,
        validInputs: ["a", "aa", "aab"],
        expected: (str: string) => ({ 0: str, 1: "a" })
      },
      {
        name: "multi-character simple backreference, not at end of string",
        input: /^(ab)\1c/,
        validInputs: ["a", "ab", "aba", "abab", "ababc"],
        expected: (str: string) => ({ 0: str, 1: "ab".slice(0, str.length) })
      },
      {
        name: "backreference with disjunction",
        input: /^(a|b)\1/,
        validInputs: ["a", "aa", "b", "bb"],
        invalidInputs: ["ab", "ba"],
        expected: (str: string) => ({ 0: str, 1: str[0] })
      },
      {
        name: "multi-character backreference with disjunction",
        input: /^(ab|cd)\1/,
        validInputs: ["a", "ab", "aba", "abab", "c", "cd", "cdc", "cdcd"],
        invalidInputs: ["ac", "abc", "abcd", "cda", "cdab"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 2) })
      },
      {
        name: "multi-character backreference with disjunction with common prefix",
        input: /^(abc|abb)\1/,
        validInputs: [
          "a",
          "ab",
          "abc",
          "abca",
          "abcabc",
          "abb",
          "abba",
          "abbabb"
        ],
        invalidInputs: ["abab", "abcabb", "abbabc"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 3) })
      },
      {
        name: "multi-character backreference with optional capture",
        input: /^(ab?|ac?)\1/,
        validInputs: ["a", "ab", "aba", "abab", "ac", "aca", "acac"],
        invalidInputs: [],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 2) })
      },
      {
        name: "backreference used twice",
        input: /^(ab)\1\1/,
        validInputs: ["a", "ab", "aba", "abab", "ababa", "ababab"],
        invalidInputs: ["ac", "abb", "abac"],
        expected: (str: string) => ({
          0: str,
          1: "ab".slice(0, Math.min(str.length, 2))
        })
      },
      {
        name: "two independent groups",
        input: /^(ab)(cd)\1\2/,
        validInputs: [
          "a",
          "ab",
          "abc",
          "abcd",
          "abcda",
          "abcdab",
          "abcdabc",
          "abcdabcd"
        ],
        invalidInputs: ["abcdabce", "abcdbacd", "abcdabdc"],
        expected: (str: string) => ({
          0: str,
          1: "ab".slice(0, str.length),
          2: "cd".slice(0, Math.max(0, str.length - 2))
        })
      },
      {
        name: "nested backreferences",
        input: /^((a))\2\1/,
        validInputs: ["a", "aa", "aaa"],
        expected: () => ({ 1: "a", 2: "a" })
      },
      {
        name: "nested backreference with disjunction",
        input: /^((a|b))\2\1/,
        validInputs: ["a", "aa", "aaa", "b", "bb", "bbb"],
        expected: ([char]: string) => ({ 1: char, 2: char })
      },
      {
        name: "prefix-ambiguous alternation",
        input: /^(a|ab)\1/,
        validInputs: ["a", "aa", "ab", "aba", "abab"],
        invalidInputs: ["ac", "ba", "abc"],
        expected: (str: string) => ({
          0: str,
          1: str.startsWith("ab") ? "ab" : "a"
        })
      },
      {
        name: "nested outer group",
        input: /^((a|b)c)\1/,
        validInputs: ["a", "ac", "aca", "acac", "b", "bc", "bcb", "bcbc"],
        invalidInputs: ["acbc", "bcac", "acab"],
        expected: (str: string) => ({
          0: str,
          1: (str[0] + "c").slice(0, Math.min(str.length, 2)),
          2: str[0]
        })
      },
      {
        name: "case-insensitive backreference",
        input: /^(abc)\1/i,
        validInputs: [
          "a",
          "ab",
          "abc",
          "abcA",
          "abcAB",
          "abcABC",
          "ABCa",
          "ABCabc",
          "ABCABC"
        ],
        invalidInputs: ["abcx", "ABCx"],
        expected: (str: string) => ({ 0: str, 1: str.slice(0, 3) })
      },
      {
        name: "optional group: undefined capture when the group doesn't participate",
        input: /^(a)?b\1c/,
        validInputs: ["b", "bc", "a", "ab", "aba", "abac"],
        invalidInputs: ["c", "ac", "ba"],
        expected: (str: string) => ({
          0: str,
          ...(str.startsWith("a") ? { 1: "a" } : {})
        })
      },
      {
        name: "top-level alternation: groups from inactive branch are undefined in cap",
        input: /^(ab)\1|^(cd)\2/,
        validInputs: ["a", "ab", "aba", "abab", "c", "cd", "cdc", "cdcd"],
        invalidInputs: ["ac", "ad", "bc", "ca", "abcd", "cdab"],
        expected: (str: string) => ({
          0: str,
          ...(str.startsWith("a") ? { 1: str.slice(0, 2) } : {}),
          ...(str.startsWith("c") ? { 2: str.slice(0, 2) } : {})
        })
      },
      {
        name: "non-participating group via alternation — ECMA: backreference to non-participating group matches empty string",
        input: /^(ab)\1|^cd\1/,
        validInputs: ["a", "ab", "aba", "abab", "c", "cd"],
        invalidInputs: ["b", "d", "ac", "ca", "dc"],
        expected: (str: string) => ({
          0: str,
          ...(str.startsWith("a") ? { 1: str.slice(0, 2) } : {})
        })
      },
      {
        name: "non-participating named group via alternation — ECMA: named backreference to non-participating group matches empty string",
        input: /^(?<grp>ab)\k<grp>|^cd\k<grp>/,
        validInputs: ["a", "ab", "aba", "abab", "c", "cd"],
        invalidInputs: ["b", "d", "ac", "ca", "dc"],
        expected: (str: string) => ({
          0: str,
          ...(str.startsWith("a")
            ? { 1: str.slice(0, 2), groups: { grp: str.slice(0, 2) } }
            : {})
        })
      },
      {
        name: "backreference inside positive lookahead",
        input: /^(foo)(?=\1)/,
        validInputs: ["f", "fo", "foo", "foof", "foofo", "foofoo"],
        invalidInputs: ["fox", "food"],
        expected: (str: string) => ({
          0: str.slice(0, 3),
          1: str.slice(0, 3)
        })
      },
      {
        name: "disjunction in capture with lookahead backreference",
        input: /^(a|b)(?=\1)/,
        validInputs: ["a", "aa", "b", "bb"],
        invalidInputs: ["ab", "ba"],
        expected: (str: string) => ({ 0: str[0], 1: str[0] })
      },
      {
        name: "multi-character disjunction in capture with lookahead backreference",
        input: /^(ab|cd)(?=\1)/,
        validInputs: ["a", "ab", "aba", "abab", "c", "cd", "cdc", "cdcd"],
        invalidInputs: ["ac", "abcd"],
        expected: (str: string) => ({
          0: str.slice(0, 2),
          1: str.slice(0, 2)
        })
      },
      {
        name: "optional capture disjunction with lookahead backreference",
        input: /^(ab?|ac?)(?=\1)/,
        validInputs: ["a", "aa", "ab", "aba", "abab", "ac", "aca", "acac"],
        invalidInputs: ["b", "c"],
        expected: (str: string) => {
          const g = str.startsWith("ab")
            ? "ab"
            : str.startsWith("ac")
              ? "ac"
              : "a";
          return { 0: g, 1: g };
        }
      },
      {
        name: "group inside quantifier",
        input: /^(ab)+\1/,
        validInputs: ["a", "ab", "aba", "abab", "ababab"],
        invalidInputs: ["b", "ba", "abc"],
        expected: (str: string) => ({
          0: str,
          1: { a: "a", ab: "ab", aba: "a", abab: "ab", ababab: "ab" }[str]
        })
      },
      {
        name: "quantifier on the backreference itself",
        input: /^(ab)\1*c/,
        validInputs: ["a", "ab", "aba", "abab", "ababc", "ababab", "abababc"],
        invalidInputs: ["b", "ba", "abd"],
        expected: (str: string) => ({
          0: str,
          1: "ab".slice(0, str.length)
        })
      },
      {
        name: "named group inside quantifier",
        input: /^(?<word>ab)+\k<word>/,
        validInputs: ["a", "ab", "aba", "abab", "ababab"],
        invalidInputs: ["b", "ba", "abc"],
        expected: (str: string) => ({
          0: str,
          1: { a: "a", ab: "ab", aba: "a", abab: "ab", ababab: "ab" }[str]
        })
      },
      {
        name: "quantifier inside capture group",
        input: /^(ab+)\1/,
        validInputs: [
          "a",
          "ab",
          "aba",
          "abab",
          "abb",
          "abba",
          "abbab",
          "abbabb"
        ],
        invalidInputs: ["b"],
        expected: (str: string) => ({
          0: str,
          1: str.match(/^ab*/)?.[0] ?? "a"
        })
      },
      {
        name: "alternation with common prefixes in capture group",
        input: /^(abc|ab|a)\1/,
        validInputs: [
          "a",
          "aa",
          "ab",
          "aba",
          "abab",
          "abc",
          "abca",
          "abcab",
          "abcabc"
        ],
        invalidInputs: ["b", "c", "ac", "ba", "abb", "abcc"],
        expected: (str: string) => ({
          0: str,
          1: str.startsWith("abc") ? "abc" : str.startsWith("ab") ? "ab" : "a"
        })
      },
      {
        name: "greedy quantifier inside capture group",
        input: /^(a+b)\1/,
        validInputs: ["a", "ab", "aba", "abab", "aab", "aaba", "aabaab"],
        invalidInputs: ["b", "ba"],
        expected: (str: string) => ({
          0: str,
          1: str.match(/^a+b/)?.[0] ?? "a"
        })
      },
      {
        name: "case-insensitive fixed-length capture",
        input: /^([A-C]{3})\1/i,
        validInputs: ["ABC", "ABCa", "ABCaB", "ABCabc", "ABCABC"],
        invalidInputs: ["ABCd", "ABCAD"],
        expected: (str: string) => ({ 0: str, 1: "ABC" })
      },
      {
        name: "dotAll flag — capture containing newline",
        input: /^(a.c)\1/s,
        validInputs: ["a\nc", "a\nca", "a\nca\n", "a\nca\nc"],
        invalidInputs: ["a\ncb", "a\ncad"],
        expected: (str: string) => ({ 0: str, 1: "a\nc" })
      },
      {
        name: "three-char group inside quantifier with multiple candidate capture lengths",
        input: /^(abc)+\1/,
        validInputs: [
          "abc",
          "abca",
          "abcab",
          "abcabc",
          "abcabca",
          "abcabcab",
          "abcabcabc"
        ],
        invalidInputs: ["abce", "abcabd"],
        expected: (str: string) => ({
          0: str,
          1: str.length % 3 === 0 ? "abc" : str.slice(-(str.length % 3))
        })
      },
      {
        name: "three-char group inside lazy quantifier",
        input: /^(abc)+?\1/,
        validInputs: [
          "abc",
          "abca",
          "abcab",
          "abcabc",
          "abcabca",
          "abcabcab",
          "abcabcabc"
        ],
        invalidInputs: ["abce", "abcad"],
        expected: (str: string) => ({
          0: str.match(/^(abc)+?\1/)?.[0] ?? str,
          1: "abc"
        })
      }
    ].forEach(({ name, input, validInputs, invalidInputs = [], expected }) => {
      it(`should support partial matching of ${name}`, () => {
        const partial = new PartialMatchRegExp(input);

        for (const str of validInputs) {
          const result = partial.exec(str);
          expect(result).toMatchObject(expected(str));
        }
        for (const str of invalidInputs) {
          const result = partial.exec(str);
          expect(result).not.toMatchObject(expected(str));
        }
      });
    });

    describe("ECMA spec: backreference to non-participating capturing group matches nothing", () => {
      it("numeric: partial prefix of branch that leaves group non-participating is accepted", () => {
        const partial = new PartialMatchRegExp(/^(ab)\1|^cd\1/);

        expect(partial.exec("c")).toMatchObject({ 0: "c", 1: undefined });
        expect(partial.exec("cd")).toMatchObject({ 0: "cd", 1: undefined });
        expect(partial.exec("d")).toBeNull();
        expect(partial.exec("dc")).toBeNull();
      });

      it("named: partial prefix of branch that leaves named group non-participating is accepted", () => {
        const partial = new PartialMatchRegExp(/^(?<grp>ab)\k<grp>|^cd\k<grp>/);

        expect(partial.exec("c")).toMatchObject({
          0: "c",
          1: undefined,
          groups: { grp: undefined }
        });
        expect(partial.exec("cd")).toMatchObject({
          0: "cd",
          1: undefined,
          groups: { grp: undefined }
        });
      });
    });

    describe("forward references", () => {
      it("rejects input the original rejects, where the referenced group has not opened yet", () => {
        const partial = new PartialMatchRegExp(/^\1a(b)/);

        expect(partial.exec("bab")).toBeNull();
        expect(partial.exec("b")).toBeNull();
      });

      it("still accepts every prefix of a string the original matches", () => {
        const partial = new PartialMatchRegExp(/^\1a(b)/);

        expect(partial.exec("")).toMatchAt({ match: "", index: 0 });
        expect(partial.exec("a")).toMatchAt({ match: "a", index: 0 });
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });

      it("rejects input the original rejects when the reference skips over a later group", () => {
        const partial = new PartialMatchRegExp(/^\2(a)(b)/);

        expect(partial.exec("bab")).toBeNull();
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });

      it("rejects input the original rejects when the reference is quantified", () => {
        const partial = new PartialMatchRegExp(/^\1{1,2}.(a+)+/);

        expect(partial.exec("aba")).toBeNull();
        expect(partial.exec("aa")).toMatchAt({ match: "aa", index: 0 });
        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
      });

      it("rejects input the original rejects when the reference is optional", () => {
        const partial = new PartialMatchRegExp(/^\1?(a)b/);

        expect(partial.exec("aa")).toBeNull();
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });

      it("does not hand a later backward reference a value a forward reference could not have", () => {
        const partial = new PartialMatchRegExp(/^\1?(a|b)\1/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("aa")).toMatchAt({ match: "aa", index: 0 });
      });

      it("named: does not hand a later backward reference a value a forward reference could not have", () => {
        const partial = new PartialMatchRegExp(/^\k<n>?(?<n>a|b)\k<n>/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("aa")).toMatchAt({ match: "aa", index: 0 });
      });

      it("resolves empty on every iteration of an enclosing quantifier, not just the first", () => {
        const partial = new PartialMatchRegExp(/^(?:\1(a))+$/);

        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
        expect(partial.exec("ab")).toBeNull();
      });

      it("exercises the backreference path directly, since native has no full match here to shortcut through", () => {
        const partial = new PartialMatchRegExp(/^(?:\1(a))+$/);

        expect(partial.exec("")).toMatchAt({ match: "", index: 0 });
      });

      it("preserves the forward reference as native on a later iteration too, not just the first", () => {
        const partial = new PartialMatchRegExp(/^(?:\1(a)){3}b$/);

        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
        expect(partial.exec("aaab")).toMatchAt({ match: "aaab", index: 0 });
        expect(partial.exec("aaaa")).toBeNull();
      });

      it("named: preserves the forward reference as native on a later iteration too, not just the first", () => {
        const partial = new PartialMatchRegExp(/^(?:\k<n>(?<n>a)){3}b$/);

        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
        expect(partial.exec("aaab")).toMatchAt({ match: "aaab", index: 0 });
        expect(partial.exec("aaaa")).toBeNull();
      });

      it("never requires an enclosing quantifier's earlier iteration to have matched the same character", () => {
        const partial = new PartialMatchRegExp(/^(?:\1([a-z]))+$/);

        expect(partial.exec("xyz")).toMatchAt({ match: "xyz", index: 0 });
        expect(partial.test("xyx")).toBe(true);
      });

      it("named: never requires an enclosing quantifier's earlier iteration to have matched the same character", () => {
        const partial = new PartialMatchRegExp(/^(?:\k<x>(?<x>[a-z]))+$/);

        expect(partial.exec("xyz")).toMatchAt({ match: "xyz", index: 0 });
        expect(partial.test("xyx")).toBe(true);
      });

      it("named: rejects input the original rejects", () => {
        const partial = new PartialMatchRegExp(/^\k<n>a(?<n>b)/);

        expect(partial.exec("bab")).toBeNull();
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });

      it("named: rejects input the original rejects when the reference skips a later group", () => {
        const partial = new PartialMatchRegExp(/^\k<m>(?<n>a)(?<m>b)/);

        expect(partial.exec("bab")).toBeNull();
        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
      });

      it("named: a reference after its own declaration still expands per atom", () => {
        const partial = new PartialMatchRegExp(
          /^(?<first>ab)\k<first>(?<second>c)\k<second>/
        );

        expect(partial.exec("aba")).toMatchAt({ match: "aba", index: 0 });
        expect(partial.exec("ababcc")).toMatchAt({ match: "ababcc", index: 0 });
      });

      it("named: recognises a backward reference whose declaration and reference spell the group name differently", () => {
        const declarationEscaped = new PartialMatchRegExp(
          new RegExp("^(?<\\u0061>ab)\\k<a>", "u")
        );

        expect(declarationEscaped.exec("aba")).toMatchAt({
          match: "aba",
          index: 0
        });
        expect(declarationEscaped.exec("abab")).toMatchAt({
          match: "abab",
          index: 0
        });

        const referenceEscaped = new PartialMatchRegExp(
          new RegExp("^(?<a>ab)\\k<\\u0061>", "u")
        );

        expect(referenceEscaped.exec("aba")).toMatchAt({
          match: "aba",
          index: 0
        });
        expect(referenceEscaped.exec("abab")).toMatchAt({
          match: "abab",
          index: 0
        });
      });

      it("rejects input the original rejects when the reference is to its own still-open group", () => {
        const partial = new PartialMatchRegExp(/^(\1a)$/);

        expect(partial.exec("ba")).toBeNull();
        expect(partial.exec("a")).toMatchAt({ match: "a", index: 0 });
      });

      it("named: rejects input the original rejects when the reference is to its own still-open group", () => {
        const partial = new PartialMatchRegExp(/^(?<a>\k<a>b)$/);

        expect(partial.exec("cb")).toBeNull();
        expect(partial.exec("b")).toMatchAt({ match: "b", index: 0 });
      });

      it("still resolves a backward reference to an already-closed group nested inside a still-open ancestor", () => {
        const partial = new PartialMatchRegExp(/^(a(b)\2)$/);

        expect(partial.exec("abb")).toMatchAt({ match: "abb", index: 0 });
        expect(partial.exec("abx")).toBeNull();
      });

      it("named: treats a reference to a name declared more than once, in disjoint alternatives, as forward", () => {
        const partial = new PartialMatchRegExp(/^(?:(?<x>a)|\k<x>b(?<x>c))$/);

        expect(partial.exec("cbc")).toBeNull();
        expect(partial.exec("a")).toMatchAt({ match: "a", index: 0 });
        expect(partial.exec("bc")).toMatchAt({ match: "bc", index: 0 });
      });

      it("named: resolves a reference after every declaration of a duplicated name per character", () => {
        const partial = new PartialMatchRegExp(/^(?:(?<x>a+)|(?<x>b+))c\k<x>$/);

        expect(partial.exec("aac")).toMatchAt({ match: "aac", index: 0 });
        expect(partial.exec("aaca")).toMatchAt({ match: "aaca", index: 0 });
        expect(partial.exec("aacaa")).toMatchAt({ match: "aacaa", index: 0 });
        expect(partial.exec("aacb")).toBeNull();
        expect(partial.exec("bbcb")).toMatchAt({ match: "bbcb", index: 0 });
        expect(partial.exec("bbca")).toBeNull();
      });

      it("named: reports the capture of whichever duplicate took part, for a reference after both", () => {
        const partial = new PartialMatchRegExp(/^(?:(?<x>a+)|(?<x>b+))c\k<x>$/);
        const match = partial.exec("aaca");

        expect(Array.from(match ?? [])).toEqual(["aaca", "aa", undefined]);
        expect(match?.groups?.x).toBe("aa");
      });

      it("named: keeps a reference before a later declaration of its name forward, so a prefix that depends on the later group is rejected", () => {
        const partial = new PartialMatchRegExp(/^(?:(?<x>ab)\k<x>|z(?<x>q))$/);

        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
        expect(partial.exec("abab")).toMatchAt({ match: "abab", index: 0 });
        expect(partial.exec("aba")).toBeNull();
        expect(partial.exec("zq")).toMatchAt({ match: "zq", index: 0 });
      });

      it("named: resolves per character a reference after a duplicated name that follows an expansion's first native alternative", () => {
        const partial = new PartialMatchRegExp(
          /^(?:(?<x>a+)|(?<x>b+))\k<x>c(?<y>d+)\k<y>$/
        );

        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
        expect(partial.exec("aaaacdd")).toMatchAt({ match: "aaaacdd", index: 0 });
        expect(partial.exec("aaaacdc")).toBeNull();
      });

      it("named: still resolves a reference to a name declared once, though another name in the same pattern is duplicated", () => {
        const partial = new PartialMatchRegExp(
          /^(?:(?<x>a)|(?<x>b))(?<y>cd)\k<y>$/
        );

        expect(partial.exec("acdc")).toMatchAt({ match: "acdc", index: 0 });
        expect(partial.exec("acdcd")).toMatchAt({ match: "acdcd", index: 0 });
      });
    });

    describe("lastIndex behaviour for backreference patterns", () => {
      it("ignores a manually-set lastIndex on a non-global, non-sticky pattern, matching native RegExp.prototype.exec semantics", () => {
        const partial = new PartialMatchRegExp(
          /((?<q>["']).*?\k<q>)|(\{)|(\})/
        );
        partial.lastIndex = 10;
        expect(partial.exec(' a: "}{')).toMatchAt({ match: '"}{', index: 4 });
        expect(partial.lastIndex).toBe(10);
      });

      it("uses a non-zero lastIndex and propagates it to the original pattern on a full match", () => {
        const partial = new PartialMatchRegExp(/(ab)\1/g);
        partial.lastIndex = 2;

        const m = partial.exec("zzabab");
        expect(m).toMatchObject({ 0: "abab" });
        expect(partial.lastIndex).toBe(6);
      });

      it("uses a non-zero lastIndex for partial matching and propagates partial regex lastIndex", () => {
        const partial = new PartialMatchRegExp(/(ab)\1/g);
        partial.lastIndex = 5;

        const m = partial.exec("ababxaba");
        expect(m).toMatchObject({ 0: "aba" });
        expect(partial.lastIndex).toBe(8);
      });

      it("resets lastIndex to zero when no match is possible from an anchored start, for global and sticky", () => {
        const g = new PartialMatchRegExp(/^(ab)\1/g);
        g.lastIndex = 1;
        expect(g.exec("a")).toBeNull();
        expect(g.lastIndex).toBe(0);

        const y = new PartialMatchRegExp(/^(ab)\1/y);
        y.lastIndex = 1;
        expect(y.exec("a")).toBeNull();
        expect(y.lastIndex).toBe(0);
      });

      it("resets lastIndex to zero for a backreference pattern when no match is possible at the sticky, anchored position", () => {
        const y = new PartialMatchRegExp(/^(ab)\1/y);
        y.lastIndex = 1;
        expect(y.exec("zzzz")).toBeNull();
        expect(y.lastIndex).toBe(0);
      });

      it("resets lastIndex to zero when a capture is found but the expanded backreference match fails at a sticky position", () => {
        const y = new PartialMatchRegExp(/([ab])\1/y);
        y.lastIndex = 1;
        expect(y.exec("aab")).toBeNull();
        expect(y.lastIndex).toBe(0);
      });

      it("resets lastIndex to zero when a capture is found but the expanded backreference match fails at an anchored global position", () => {
        const g = new PartialMatchRegExp(/^([ab])\1/g);
        g.lastIndex = 0;
        expect(g.exec("ab")).toBeNull();
        expect(g.lastIndex).toBe(0);
      });

      it("advances lastIndex to the pipeline match's end when an earlier partial wins over a later native complete match", () => {
        const partial = new PartialMatchRegExp(
          /((?<q>["']).*?\k<q>)|(\{)|(\})/g
        );
        expect(partial.exec(' a: "}{')).toMatchAt({ match: '"}{', index: 4 });
        expect(partial.lastIndex).toBe(7);
      });

      it("continues advancing lastIndex on the next call once past a pipeline-sourced match", () => {
        const partial = new PartialMatchRegExp(
          /((?<q>["']).*?\k<q>)|(\{)|(\})/g
        );
        partial.exec(' a: "}{');
        expect(partial.exec(' a: "}{')).toMatchAt({ match: "", index: 7 });
        expect(partial.lastIndex).toBe(7);
      });
    });

    describe("backreference resolution respects the original pattern's flags", () => {
      it("honours a non-zero global lastIndex instead of matching an earlier decoy", () => {
        const partial = new PartialMatchRegExp(/(ab)\1/g);
        partial.lastIndex = 8;
        expect(partial.exec("ababxxxxxa")).toMatchAt({ match: "a", index: 9 });
      });

      it("honours a non-zero sticky lastIndex instead of matching an earlier decoy", () => {
        const partial = new PartialMatchRegExp(/(ab)\1/y);
        partial.lastIndex = 5;
        expect(partial.exec("ababxa")).toMatchAt({ match: "a", index: 5 });
      });

      it("honours the ignoreCase flag when resolving a backreference", () => {
        const partial = new PartialMatchRegExp(/(AB)\1c/i);
        expect(partial.exec("aBab")).toMatchAt({ match: "aBab", index: 0 });
      });

      it("honours the dotAll flag when resolving a backreference", () => {
        const partial = new PartialMatchRegExp(/(a.c)\1d/s);
        expect(partial.exec("a\nca\nc")).toMatchAt({
          match: "a\nca\nc",
          index: 0
        });
      });

      it.each(["u", "v"])(
        "honours the %s flag when resolving an astral-plane backreference",
        (flag) => {
          const partial = new PartialMatchRegExp(
            new RegExp("(\u{1F600})\\1x", flag)
          );
          expect(partial.exec("\u{1F600}\u{1F600}")).toMatchAt({
            match: "\u{1F600}\u{1F600}",
            index: 0
          });
        }
      );

      it("honours the multiline flag when resolving a backreference", () => {
        const partial = new PartialMatchRegExp(/(^ab)\1c/m);
        expect(partial.exec("xx\nabab")).toMatchAt({ match: "abab", index: 3 });
      });
    });

    describe("backref patterns that match the empty string", () => {
      it("exec('') returns a match when the backref pattern matches the empty string", () => {
        const emptyCapturingBackref = new PartialMatchRegExp(/^(a?)\1/);
        const m = emptyCapturingBackref.exec("");
        expect(m).toMatchObject({ 0: "", 1: "" });
      });

      it("test('') returns true when the backref pattern matches the empty string", () => {
        expect(new PartialMatchRegExp(/^(a*)\1/).test("")).toBe(true);
      });

      it("partial prefixes are still matched correctly for non-empty inputs", () => {
        const partial = new PartialMatchRegExp(/^(ab)\1/);
        expect(partial.exec("a")?.[0]).toBe("a");
        expect(partial.exec("ab")?.[0]).toBe("ab");
        expect(partial.exec("aba")?.[0]).toBe("aba");
        expect(partial.exec("abab")?.[0]).toBe("abab");
      });
    });

    describe("a backreference whose captured value is empty", () => {
      it("should still render an atom a following quantifier can bind to", () => {
        const partial = new PartialMatchRegExp(/^\1*(a)/);

        expect(partial.exec("")).toMatchAt({ match: "", index: 0 });
        expect(partial.exec("a")).toMatchAt({ match: "a", index: 0 });
      });

      it("should agree with the original pattern when the captured group matched nothing", () => {
        const partial = new PartialMatchRegExp(/^(x?)\1*a/);

        expect(partial.exec("a")).toMatchAt({ match: "a", index: 0 });
        expect(partial.exec("xxa")).toMatchAt({ match: "xxa", index: 0 });
      });
    });

    describe("a group that can match empty, followed by a backreference to it", () => {
      it("rejects input no resolution of the group could ever lead to", () => {
        const partial = new PartialMatchRegExp(/^(a?)\1(b)\2$/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("abb")).toBeNull();
      });

      it("accepts every prefix reachable when the group matches its character", () => {
        const partial = new PartialMatchRegExp(/^(a?)\1(b)\2$/);

        expect(partial).toMatchPartially({ characters: "aabb".split("") });
      });

      it("accepts every prefix reachable when the group matches nothing", () => {
        const partial = new PartialMatchRegExp(/^(a?)\1(b)\2$/);

        expect(partial).toMatchPartially({ characters: "bb".split("") });
      });

      it("rejects unreachable input when the group is quantified rather than optional", () => {
        const partial = new PartialMatchRegExp(/^(a+)\1(b?)\2$/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("aabb")).toMatchAt({ match: "aabb", index: 0 });
      });

      it("rejects unreachable input when several groups each precede a backreference to themselves", () => {
        const partial = new PartialMatchRegExp(/^(a?)\1(a?)\2(b?)\3$/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("aaab")).toBeNull();
        expect(partial.exec("aaa")).toMatchAt({ match: "aaa", index: 0 });
      });

      it("rejects unreachable input for a named backreference", () => {
        const partial = new PartialMatchRegExp(/^(?<x>a?)\k<x>(?<y>b)\k<y>$/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial.exec("aab")).toMatchAt({ match: "aab", index: 0 });
      });
    });

    describe("a backreference running out against the capture its own path made", () => {
      it("rejects input whose backreference ran out against another path's capture", () => {
        const partial = new PartialMatchRegExp(/^([ab])\1([ab])\2$/);

        expect(partial.exec("aaba")).toBeNull();
        expect(partial.exec("aaab")).toBeNull();
        expect(partial.exec("bbab")).toBeNull();
        expect(partial.exec("bbba")).toBeNull();
      });

      it("accepts the prefixes that remain reachable", () => {
        const partial = new PartialMatchRegExp(/^([ab])\1([ab])\2$/);

        expect(partial).toMatchPartially({ characters: "aabb".split("") });
      });

      it("finds the start whose own capture fits, after a long input", () => {
        const partial = new PartialMatchRegExp(/([ab])\1([ab])\2$/);
        const lead = "z".repeat(200);

        expect(partial.exec(lead + "aaba")).toMatchAt({
          match: "a",
          index: lead.length + 3
        });
        expect(partial.exec(lead + "aabb")).toMatchAt({
          match: "aabb",
          index: lead.length
        });
      });

      it("finds a viable prefix whose capture differs from the one the first attempt read", () => {
        const partial = new PartialMatchRegExp(/(.?(\W))+?\1/);

        expect(partial.exec("-b-")).toMatchAt({ match: "-b-", index: 0 });
        expect(/(.?(\W))+?\1/.exec("-b-b-")).toMatchAt({
          match: "-b-b-",
          index: 0
        });
      });

      it("checks agreement under the pattern's own case-folding, not a case-sensitive comparison", () => {
        const partial = new PartialMatchRegExp(/^([ab])\1([ab])\2$/i);

        expect(partial.exec("aabA")).toBeNull();
        expect(partial.exec("AABB")).toMatchAt({ match: "AABB", index: 0 });
        expect(partial.exec("aAbB")).toMatchAt({ match: "aAbB", index: 0 });
      });

      it("checks agreement under the u flag's case folding, which is broader than the flagless fold", () => {
        // U+212A KELVIN SIGN folds to "k" only under the u/v flag's case folding
        const partial = new PartialMatchRegExp(/^([Kb])\1([Kb])\2$/iu);

        expect(partial.exec("KKbk")).toBeNull();
        expect(partial.exec("kKbb")).toMatchAt({
          match: "kKbb",
          index: 0
        });
      });

      it.each(["u", "v"])(
        "checks agreement per code point under the %s flag, not per UTF-16 code unit",
        (flag) => {
          // U+10400/U+10428 are an astral case-fold pair whose surrogate halves don't themselves agree; comparing code units instead of code points would miss the fold and wrongly treat the two as disagreeing
          const partial = new PartialMatchRegExp(
            new RegExp("^([𐐀b])\\1([𐐀b])\\2$", "i" + flag)
          );

          expect(partial.exec("𐐀𐐀b𐐨")).toBeNull();
          expect(partial.exec("𐐀𐐀𐐀𐐨")).toMatchAt({
            match: "𐐀𐐀𐐀𐐨",
            index: 0
          });
        }
      );

      describe("a backreference scoped by an inline modifier group", () => {
        it("accepts a match consistent with a locally-enabled fold, though the pattern has no i flag of its own", () => {
          const partial = new PartialMatchRegExp(/^([ab])\1([ab])(?i:\2)$/);

          expect(partial.exec("aabB")).toMatchAt({ match: "aabB", index: 0 });
        });

        it("rejects a mismatch the local fold can't paper over, though the pattern has no i flag of its own", () => {
          const partial = new PartialMatchRegExp(/^([ab])\1([ab])(?i:\2)$/);

          expect(partial.exec("aaba")).toBeNull();
        });

        it("retains the pattern's own u flag folding for a locally-enabled fold", () => {
          // U+212A KELVIN SIGN folds to "k" only under the u/v flag's case folding
          const partial = new PartialMatchRegExp(/^([Kb])\1([Kb])(?i:\2)$/u);

          expect(partial.exec("bbKk")).toMatchAt({ match: "bbKk", index: 0 });
        });

        it("accepts a match consistent with a locally-disabled fold, though the pattern's own flag is i", () => {
          const partial = new PartialMatchRegExp(/^([ab])\1([ab])(?-i:\2)$/i);

          expect(partial.exec("aabb")).toMatchAt({ match: "aabb", index: 0 });
          expect(partial.exec("AAbb")).toMatchAt({ match: "AAbb", index: 0 });
        });

        // Requires https://github.com/nodejs/node/pull/60030
        it("rejects a mismatch a locally-disabled fold can't paper over, though the pattern's own flag is i", () => {
          const partial = new PartialMatchRegExp(/^([ab])\1([ab])(?-i:\2)$/i);

          expect(partial.exec("aAaA")).toBeNull();
        });
      });

      it("rejects unreachable input when the group is repeated by a quantifier", () => {
        const partial = new PartialMatchRegExp(/^(?:([ab])\1)+$/);

        expect(partial.exec("ab")).toBeNull();
        expect(partial).toMatchPartially({ characters: "aabb".split("") });
      });

      it("keeps a match the scan's value plays no part in, rather than holding that value against it", () => {
        const partial = new PartialMatchRegExp(/([bc])\1/);

        expect(partial.exec("bc")).toMatchAt({ match: "c", index: 1 });
        expect(partial.exec("bcc")).toMatchAt({ match: "cc", index: 1 });
      });

      it("keeps such a match when the group the scan resolved is nested", () => {
        const partial = new PartialMatchRegExp(/((.))\1/);

        expect(partial.exec("ab")).toMatchAt({ match: "b", index: 1 });
        expect(partial.exec("abb")).toMatchAt({ match: "bb", index: 1 });
      });

      it("re-derives from the first expansion's own index rather than rescanning from the start", () => {
        const partial = new PartialMatchRegExp(/(a*.)\1/);

        expect(partial.exec("bab")).toMatchAt({ match: "ab", index: 1 });
        expect(partial.exec("bb")).toMatchAt({ match: "bb", index: 0 });
      });

      it("re-derives from that index when the first expansion baked an optional group the viable index never held", () => {
        const partial = new PartialMatchRegExp(/(a?[^])\1/);

        expect(partial.exec("bab")).toMatchAt({ match: "ab", index: 1 });
        expect(partial.exec("abab")).toMatchAt({ match: "abab", index: 0 });
      });

      it("checks agreement for a large case-folded capture in linear time", () => {
        const partial = new PartialMatchRegExp(/^([ab]+)\1x$/i);
        const half = "ab".repeat(1000);
        const input = half + half.toUpperCase();

        expect(partial.exec(input)).toMatchAt({ match: input, index: 0 });
      });

      it("keeps the match when the expanded regex resolves a different alternative, leaving the scan's group unmatched", () => {
        const partial = new PartialMatchRegExp(/^(ab)\1|^(abc)\2/);

        expect(partial.exec("abc")).toMatchObject({
          0: "abc",
          1: undefined,
          2: "abc"
        });
      });

      it("re-derives the expansion from the capture the match found, rather than abandoning the match", () => {
        const partial = new PartialMatchRegExp(/^(ab?)\1(b)\2$/);

        expect(partial.exec("ab")).toMatchAt({ match: "ab", index: 0 });
        expect(partial.exec("abab")).toMatchObject({ 0: "abab", 1: "ab" });
      });
    });

    it("accepts every prefix of 'abab' and rejects nearby non-prefix strings", () => {
      const partial = new PartialMatchRegExp(/^(ab)\1/);

      expect(partial).toMatchPartially({ characters: "abab".split("") });

      for (const input of ["b", "abb", "ababa", "abac", "abba", "xyz"]) {
        const match = partial.exec(input);
        expect(match?.[0] === input).toBe(false);
      }
    });

    it("matches the optional-group branch when the capture is unmatched", () => {
      const partial = new PartialMatchRegExp(/^(a)?b\1/);
      const match = partial.exec("b");
      expect(match).toMatchObject({ 0: "b", 1: undefined });
    });

    it("accepts input ending mid-named-backreference via exec", () => {
      const partial = new PartialMatchRegExp(/^(?<word>xy)\k<word>/);

      const match = partial.exec("xyx");
      expect(match).toMatchObject({
        0: "xyx",
        1: "xy",
        groups: { word: "xy" }
      });
    });

    it("accepts every prefix of 'xyxy' for a named backreference and rejects nearby non-prefix strings", () => {
      const partial = new PartialMatchRegExp(/^(?<word>xy)\k<word>/);

      expect(partial).toMatchPartially({ characters: "xyxy".split("") });

      for (const input of ["y", "xyy", "xyxyx", "xyxz", "xyyx", "xyz"]) {
        const match = partial.exec(input);
        expect(match?.[0] === input).toBe(false);
      }
    });

    it("does not misinterpret a character class while resolving a backreference", () => {
      const partial = new PartialMatchRegExp(/^([ab])\1/);
      expect(partial.exec("ab")).toBeNull();
    });

    describe("captures of an expanded match", () => {
      it("reports the capture the group's own last iteration reached, with match.groups and d-flag indices agreeing", () => {
        expect(
          new PartialMatchRegExp(/^(?<word>abc)+\k<word>/d).exec("abcab")
        ).toMatchObject({
          0: "abcab",
          1: "ab",
          groups: { word: "ab" },
          indices: { 0: [0, 5], 1: [3, 5], groups: { word: [3, 5] } }
        });
      });

      it("reflects the pipeline match's own position when an earlier partial wins over a later native complete match", () => {
        const partial = new PartialMatchRegExp(
          /((?<q>["']).*?\k<q>)|(\{)|(\})/d
        );

        expect(partial.exec(' a: "}{')).toMatchObject({
          0: '"}{',
          index: 4,
          indices: { 0: [4, 7], groups: { q: [4, 5] } }
        });
      });

      it("keeps a trailing optional group's capture when the scan settled for a shorter match without it", () => {
        expect(new PartialMatchRegExp(/^(a)\1(b)?\1/).exec("aab")).toMatchObject({
          0: "aab",
          1: "a",
          2: "b"
        });
      });

      it("keeps a trailing optional group's capture through a nested backreference group", () => {
        expect(
          new PartialMatchRegExp(/^((a)\2)\1(bb)?\1/).exec("aaaabb")
        ).toMatchObject({ 0: "aaaabb", 1: "aa", 2: "a", 3: "bb" });
      });
    });

    describe("non-greedy (lazy) quantifier semantics", () => {
      it("lazy quantifier produces a shorter match than greedy on the same input", () => {
        const greedy = new PartialMatchRegExp(/^(abc)+\1/);
        const lazy = new PartialMatchRegExp(/^(abc)+?\1/);
        expect(greedy.exec("abcabcabc")?.[0]).toBe("abcabcabc");
        expect(lazy.exec("abcabcabc")?.[0]).toBe("abcabc");
      });

      it("lazy and greedy agree on the extent of partial inputs shorter than a full backref cycle, and each reports the capture its own last iteration reached", () => {
        const greedy = new PartialMatchRegExp(/^(abc)+\1/);
        const lazy = new PartialMatchRegExp(/^(abc)+?\1/);
        expect(greedy.exec("abcab")?.[0]).toBe("abcab");
        expect(lazy.exec("abcab")?.[0]).toBe("abcab");
        expect(greedy.exec("abcab")?.[1]).toBe("ab");
        expect(lazy.exec("abcab")?.[1]).toBe("abc");
      });
    });

    describe("ECMAScript ordered alternation (first-match) semantics", () => {
      it("shorter first alternative wins when both alternatives can satisfy the backref", () => {
        const partial = new PartialMatchRegExp(/^(a|aa)\1/);
        const m = partial.exec("aaaa");
        expect(m).toMatchObject({ 0: "aa", 1: "a" });
      });

      it("alternation order determines the result — longer listed first wins when tried first", () => {
        const partial = new PartialMatchRegExp(/^(aa|a)\1/);
        const m = partial.exec("aaaa");
        expect(m).toMatchObject({ 0: "aaaa", 1: "aa" });
      });

      it("resolves a partial prefix against (a|aa)\\1 using the first matching alternative 'a', not the longer 'aa'", () => {
        const partial = new PartialMatchRegExp(/^(a|aa)\1/);
        const m = partial.exec("a");
        expect(m).toMatchObject({ 1: "a" });
      });

      it("keeps the longer match when the pattern itself backtracks to a later alternative — distinct from the quantified-group capture-length ambiguity above", () => {
        const partial = new PartialMatchRegExp(/^(a|ab)\1/);
        const m = partial.exec("ab");
        expect(m).toMatchObject({ 1: "ab" });
      });
    });

    describe("leftmost partial wins over a later native complete match", () => {
      it("returns an earlier viable partial across a top-level alternation instead of a later complete match", () => {
        const partial = new PartialMatchRegExp(
          /((?<q>["']).*?\k<q>)|(\{)|(\})/
        );
        expect(partial.exec(' a: "}{')).toMatchAt({ match: '"}{', index: 4 });
      });

      it("a static twin of the same pattern (no backreference) already agrees on the earlier index", () => {
        const partial = new PartialMatchRegExp(/("[^"]*")|(\{)|(\})/);
        expect(partial.exec(' a: "}{')).toMatchAt({ match: '"}{', index: 4 });
      });

      it("returns an earlier viable partial when no top-level alternation is involved", () => {
        const partial = new PartialMatchRegExp(/(.*?)[^"]*?}\1/);
        expect(partial.exec(' x" bx<}{')).toMatchAt({
          match: ' x" bx<}{',
          index: 0
        });
      });

      it("keeps the native complete match when the only pipeline candidate is at a later index than it", () => {
        const partial = new PartialMatchRegExp(/(ab|a)\1x/);
        expect(partial.exec("abXaax")).toMatchAt({ match: "aax", index: 3 });
      });

      it("falls back to the native complete match when the partial pipeline cannot resolve any candidate", () => {
        const partial = new PartialMatchRegExp(/^(ab|a)\1x/m);
        expect(partial.exec("abXaax\naax")).toMatchAt({
          match: "aax",
          index: 7
        });
      });
    });
  });

  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/lastIndex
  describe("lastIndex propagation", () => {
    it("global flag: lastIndex advances past the match on every exec call, not just the first, so repeated calls don't re-match the same position", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      expect(partial.exec("abxyab")?.[0]).toBe("ab");
      expect(partial.lastIndex).toBe(2);
      expect(partial.exec("abxyab")?.[0]).toBe("ab");
      expect(partial.lastIndex).toBe(6);
    });

    it("global flag: an unanchored pattern still matches an empty string at the true end of input once past all real matches (see the .test()/.exec() caveat in docs/caveats.md)", () => {
      const partial = new PartialMatchRegExp(/ab/g);
      partial.lastIndex = 6;
      expect(partial.exec("abxyab")).toMatchObject({ 0: "", index: 6 });
      expect(partial.lastIndex).toBe(6);
    });

    it("sticky flag: lastIndex advances past the match so the next sticky exec uses the new position", () => {
      const partial = new PartialMatchRegExp(/ab/y);
      expect(partial.exec("abcd")?.[0]).toBe("ab");
      expect(partial.lastIndex).toBe(2); // sticky must advance; otherwise next exec retries pos 0
    });

    it("global flag: lastIndex resets to 0 when no match is possible from an anchored start", () => {
      const partial = new PartialMatchRegExp(/^foo/g);
      partial.lastIndex = 1;
      expect(partial.exec("XXX")).toBeNull();
      expect(partial.lastIndex).toBe(0);
    });

    it("sticky flag: lastIndex resets to 0 when no match is possible at the current position", () => {
      const partial = new PartialMatchRegExp(/^foo/y);
      partial.lastIndex = 1;
      expect(partial.exec("XXX")).toBeNull();
      expect(partial.lastIndex).toBe(0);
    });
  });

  describe("rejecting non-matching input", () => {
    it("exec() returns null for a string that cannot match", () => {
      const partial = new PartialMatchRegExp(/^foo/);
      expect(partial.exec("bar")).toBeNull();
      expect(partial.exec("xyz")).toBeNull();
    });

    it("string.match() returns null for non-matching input", () => {
      const partial = new PartialMatchRegExp(/^foo/);
      expect("bar".match(partial)).toBeNull();
      expect("fo".match(partial)).not.toBeNull();
    });

    it("/^x*$/ returns true for complete matches like 'xx'", () => {
      expect(new PartialMatchRegExp(/^x*$/).test("xx")).toBe(true);
      expect(new PartialMatchRegExp(/^x*$/).test("")).toBe(true);
    });
  });

  // https://tc39.es/ecma262/#sec-regular-expressions-patterns
  describe("Annex B legacy octal escapes", () => {
    it("should partially match each atom a multi-digit escape denotes, not the run as a whole", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\128x"));

      expect(partial).toMatchPartially({ characters: ["\n", "8", "x"] });
    });

    it("should leave a following quantifier bound to the escape's own final atom", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\128*x"));

      expect(partial.exec("\nx")).toMatchAt({ match: "\nx", index: 0 });
      expect(partial).toMatchPartially({ characters: ["\n", "8", "8", "x"] });
    });

    it("should treat \\8 and \\9 as the identity escapes they are, each its own atom", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\89*x"));

      expect(partial.exec("8x")).toMatchAt({ match: "8x", index: 0 });
      expect(partial.exec("899x")).toMatchAt({ match: "899x", index: 0 });
      expect(partial).toMatchPartially({ characters: ["8", "9", "x"] });
    });

    it("should zero-pad a single-digit octal character code into a two-digit hex escape", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\1a"));

      expect(partial.exec("\x01a")).toMatchAt({ match: "\x01a", index: 0 });
      expect(partial.exec("\x01")).toMatchAt({ match: "\x01", index: 0 });
    });

    it("should route a \\0-led escape through the same reclassification as \\1-\\9", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\012x"));

      expect(partial).toMatchPartially({ characters: ["\n", "x"] });
    });

    it("should leave a following quantifier bound to a \\0-led escape's own atom", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\012*x"));

      expect(partial.exec("x")).toMatchAt({ match: "x", index: 0 });
      expect(partial.exec("\n\nx")).toMatchAt({ match: "\n\nx", index: 0 });
      expect(partial).toMatchPartially({ characters: ["\n", "x"] });
    });

    it("should never treat a leading-zero run as a genuine backreference, even with enough groups", () => {
      const partial = new PartialMatchRegExp(
        new RegExp("^(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)(l)\\012x")
      );

      expect(partial.exec("abcdefghijkl\nx")).toMatchAt({
        match: "abcdefghijkl\nx",
        index: 0
      });
    });

    it("should tag a bare \\0 as backreference-shaped, same as any other digit escape", () => {
      const reported = features(new PartialMatchRegExp(/^\0/));

      expect(reported).toContain("backreference");
      expect(reported).not.toContain("otherEscape");
    });

    it("should tag \\0 as otherEscape under the u flag, where Annex B octal escapes don't exist", () => {
      const reported = features(new PartialMatchRegExp(/^\0/u));

      expect(reported).toContain("otherEscape");
      expect(reported).not.toContain("backreference");
    });
  });

  describe("Annex B literal \\k escapes", () => {
    it("should tolerate \\k escapes with no named group reference to complete them", () => {
      const partial = new PartialMatchRegExp(/\k/);
      expect(partial.exec("k")).toMatchAt({ match: "k", index: 0 });
    });

    it("should support partial matching of \\k escapes followed by an unterminated reference opening", () => {
      const partial = new PartialMatchRegExp(new RegExp("\\k<suffix"));
      expect(partial).toMatchPartially({
        characters: ["k", "<", ..."suffix".split("")]
      });
    });

    it("should support partial matching of \\k escapes when a closing angle bracket appears later in the pattern", () => {
      const partial = new PartialMatchRegExp(/\ka>b/);
      expect(partial).toMatchPartially({
        characters: ["k", "a", ">", "b"]
      });
    });

    it("should partial match through a completed reference the same way as an unterminated one", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\k<bogus>a"));
      expect(partial).toMatchPartially({
        characters: ["k", "<", ..."bogus".split(""), ">", "a"]
      });
    });

    it("should not report a named backreference for a reference no named group declares", () => {
      const reported = features(new PartialMatchRegExp(new RegExp("^\\k<none>x")));
      expect(reported).not.toContain("namedBackreference");
    });

    it("should treat a completed reference as literal text when the pattern declares no named group", () => {
      const partial = new PartialMatchRegExp(new RegExp("^\\k<bogus>a"));
      expect(partial.exec("k<bogus>")).toMatchAt({
        match: "k<bogus>",
        index: 0
      });
      expect(partial.exec("k<bogus>a")).toMatchAt({
        match: "k<bogus>a",
        index: 0
      });
      expect(partial.exec("x")).toBeNull();
    });
  });

  describe("Annex B incomplete \\c, \\x and \\u escapes", () => {
    it("should construct from an incomplete escape followed by a group or class delimiter, agreeing with the original on a complete match", () => {
      for (const [source, input] of [
        ["\\c(a)", "\\ca"],
        ["\\x(a)", "xa"],
        ["\\x4(a)", "x4a"],
        ["\\u12(a)", "u12a"],
        ["\\c[a]", "\\ca"]
      ]) {
        const original = new RegExp(source);
        const partial = new PartialMatchRegExp(original);

        expect(partial.exec(input)).toEqual(original.exec(input));
      }
    });

    it("should read an incomplete \\c as a literal backslash, and the c as the next atom", () => {
      const partial = new PartialMatchRegExp(new RegExp("\\c1b"));

      expect(partial).toMatchPartially({ characters: ["\\", "c", "1", "b"] });
    });

    it("should read a \\c ending the pattern as a literal backslash, and the c as the next atom", () => {
      expect(new PartialMatchRegExp(new RegExp("\\c"))).toMatchPartially({
        characters: ["\\", "c"]
      });
      expect(new PartialMatchRegExp(new RegExp("a\\c"))).toMatchPartially({
        characters: ["a", "\\", "c"]
      });
    });

    it("should read a \\x or \\u ending the pattern as a literal", () => {
      expect(new PartialMatchRegExp(new RegExp("a\\x"))).toMatchPartially({
        characters: ["a", "x"]
      });
      expect(new PartialMatchRegExp(new RegExp("a\\u"))).toMatchPartially({
        characters: ["a", "u"]
      });
    });

    it("should read \\c before an underscore as incomplete outside a character class", () => {
      const partial = new PartialMatchRegExp(new RegExp("\\c_"));

      expect(partial).toMatchPartially({ characters: ["\\", "c", "_"] });
    });

    it("should read \\c before an underscore as a control character inside a character class", () => {
      const partial = new PartialMatchRegExp(new RegExp("[\\c_]a"));

      expect(partial).toMatchPartially({ characters: ["\x1f", "a"] });
    });

    it("should read \\x as a literal x when two hex digits don't follow", () => {
      expect(new PartialMatchRegExp(new RegExp("\\x4g"))).toMatchPartially({
        characters: ["x", "4", "g"]
      });
      expect(new PartialMatchRegExp(new RegExp("\\xg"))).toMatchPartially({
        characters: ["x", "g"]
      });
    });

    it("should read \\x followed by two hex digits of either case as a hex escape", () => {
      const partial = new PartialMatchRegExp(/\x4Fg/);

      expect(partial).toMatchPartially({ characters: ["O", "g"] });
    });

    it("should read \\u as a literal u when four hex digits don't follow", () => {
      expect(new PartialMatchRegExp(new RegExp("\\u12zz"))).toMatchPartially({
        characters: ["u", "1", "2", "z", "z"]
      });
      expect(new PartialMatchRegExp(new RegExp("\\u(a)"))).toMatchPartially({
        characters: ["u", "a"]
      });
    });

    it("should leave a following quantifier bound to an incomplete \\u", () => {
      const partial = new PartialMatchRegExp(new RegExp("\\u{2}x"));

      expect(partial).toMatchPartially({ characters: ["u", "u", "x"] });
      expect(partial.exec("ux")).toNotMatch();
    });

    it("should read an incomplete escape inside a negative lookahead without closing it early", () => {
      const original = new RegExp("a(?!\\x(b))");
      const partial = new PartialMatchRegExp(original);

      expect(partial.exec("axb")).toNotMatch();
      expect(partial.exec("axc")).toEqual(original.exec("axc"));
    });

    it("should see a caret following an incomplete \\c", () => {
      const reported = features(new PartialMatchRegExp(new RegExp("\\c^a", "m")));

      expect(reported).toContain("startAnchor");
    });

    it("should tag an incomplete escape as otherEscape rather than the escape it would complete", () => {
      for (const source of ["\\c1", "\\c", "\\x4g", "\\u12zz"]) {
        const reported = features(new PartialMatchRegExp(new RegExp(source)));

        expect(reported).toContain("otherEscape");
        expect(reported).not.toContain("controlLetterEscape");
        expect(reported).not.toContain("hexEscapeSequence");
        expect(reported).not.toContain("unicodeEscapeSequence");
      }
    });
  });
});

describe("subclassing with class syntax", () => {
  it("keeps every module and species for the subclass", () => {
    class Sub extends PartialMatchRegExp {}
    const partial = new Sub(/^b/gm);

    expect(Sub[Symbol.species]).toBe(Sub);
    expect(PartialMatchRegExp[Symbol.species]).toBe(PartialMatchRegExp);
    expect(partial).toBeInstanceOf(Sub);

    expect(partial).toBeInstanceOf(PartialMatchRegExp);
    expect(new Sub(/(a|b)\1/).exec("ab")?.[0]).toBe("b");
    expect("a\nb".split(partial)).toEqual(["a\n", ""]);
    expect([..."a\nb\nab\n".matchAll(partial)].map((m) => m.index)).toEqual([
      2, 7
    ]);
    expect("a\nb\nab\n".replace(partial, "_")).toBe("a\n_\nab\n_");
  });
});

describe("subclassing without class syntax", () => {
  it("keeps the multiline caret rules for a subclass built with Reflect.construct", () => {
    function Sub(pattern: RegExp) {
      return Reflect.construct(
        PartialMatchRegExp,
        [pattern],
        Sub
      ) as PartialMatchRegExp;
    }
    Sub.prototype = Object.create(
      PartialMatchRegExp.prototype
    ) as PartialMatchRegExp;

    const match = Sub(/^a/m).exec("x\na");

    expect(match?.index).toBe(2);
    expect(match?.[0]).toBe("a");
  });

  it("keeps every module for a subclass whose prototype names it as constructor", () => {
    function Sub(pattern: RegExp) {
      return Reflect.construct(
        PartialMatchRegExp,
        [pattern],
        Sub
      ) as PartialMatchRegExp;
    }
    Sub.prototype = Object.defineProperty(
      Object.create(PartialMatchRegExp.prototype) as PartialMatchRegExp,
      "constructor",
      { value: Sub }
    );

    expect(Sub(/x^a/m).test("x")).toBe(false);
    expect(Sub(/(a|b)\1/).exec("ab")?.index).toBe(1);
    expect(Sub(/(a|b)\1/).exec("ab")?.[0]).toBe("b");
  });
});
