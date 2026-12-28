import { describe, it, expect, vi } from "vitest";
import PartialMatchRegExp from "../../partialMatchRegExp/index.ts";
import withModules from "../../partialMatchRegExp/withModules.ts";
import hitEnd from "../../hitEnd/index.ts";
import { hitEndOf } from "../../../test/hitEndOf.ts";
import carets from "../carets/index.ts";
import { backreferencesWith } from "./index.ts";

const limitedTo = (longestPartial: number) =>
  withModules(carets, backreferencesWith({ longestPartial }));
const Short = limitedTo(2);
const past = (limit: number) =>
  new RangeError(
    `A backreference may run out of input more than ${String(limit)} characters into its capture`
  );
const resultOf = (match: RegExpExecArray | null) =>
  match && [match.index, ...match];

const NAME = "custom-element-".repeat(6);

describe("a backreference running out of input past longestPartial", () => {
  it("matches a capture longer than the default limit part way", () => {
    const partial = new PartialMatchRegExp(/^<([\w-]+)>[^<]*<\/\1>/);
    const input = `<${NAME}>text</${NAME.slice(0, 70)}`;

    expect(partial.exec(input)).toMatchAt({ match: input, index: 0 });
    expect(hitEndOf(partial, input)).toBe(true);
    expect(partial.exec(`<${NAME}>text</${NAME}>`)).toMatchAt({
      match: `<${NAME}>text</${NAME}>`,
      index: 0
    });
    expect(hitEndOf(partial, `<${NAME}>text</${NAME}>`)).toBe(false);
    expect(partial.exec(`<${NAME}>text</wrong>`)).toBeNull();
  });

  it.each([
    [/(\w+)-\1/, "abcd-abc", "d", [0, "abcd-abc", "abcd"]],
    [/(\w+)-\1/, "-abcd-abc", "d", [1, "abcd-abc", "abcd"]],
    [/(a|bcdef)-\1/, "bcdef-bcde", "f", [0, "bcdef-bcde", "bcdef"]],
    [/(?<x>\w+)-\k<x>/, "abcd-abc", "d", [0, "abcd-abc", "abcd"]],
    [/(?:(?<x>a+)|(?<x>b+))-\k<x>/, "bbbb-bbb", "b", [0, "bbbb-bbb", undefined, "bbbb"]],
    [/(\w)(\w+)-\2-\1/, "xabcd-abc", "d-x", [0, "xabcd-abc", "x", "abcd"]],
    [/((\w+)-\2)=\1/, "abcd-abcd=abcd-ab", "cd", [0, "abcd-abcd=abcd-ab", "abcd-abcd", "abcd"]],
    [/(?<=(x))(\w+)-\2\1/, "xabcd-abc", "dx", [1, "abcd-abc", "x", "abcd"]],
    [/(\w+)(?<!\1y)-\1/, "abcd-abc", "d", [0, "abcd-abc", "abcd"]],
    [/([^-]+)-\1/u, "a😀cd-a😀c", "d", [0, "a😀cd-a😀c", "a😀cd"]]
  ])("matches %s on %j at its earliest start, as %j would complete it", (pattern, input, rest, expected) => {
    expect(resultOf(new Short(pattern).exec(input))).toEqual(expected);
    expect(pattern.exec(input + rest)?.index).toBe(expected[0]);
  });

  it.each([
    [/(\w+)-\1/i, "abCD-ABc", [0, "abCD-ABc", "abCD"]],
    [/(\w+)-(?i:\1)/, "abCD-ABc", [0, "abCD-ABc", "abCD"]],
    [/([^-]+)-\1/iu, "ab𐐨d-AB𐐀", [0, "ab𐐨d-AB𐐀", "ab𐐨d"]]
  ])("compares the capture in %s as the pattern does, on %j", (pattern, input, expected) => {
    expect(resultOf(new Short(pattern).exec(input))).toEqual(expected);
  });

  it("folds case as the pattern's own flags do, where they fold a character differently", () => {
    const input = "abc\u212ad-ABCk";
    expect(resultOf(new Short(/([^-]+)-\1/iu).exec(input))).toEqual([0, input, "abc\u212ad"]);
    expect(resultOf(new Short(/([^-]+)-\1/i).exec(input))).toEqual([6, "ABCk", "ABCk"]);
  });

  it.each([
    ["\u0390", "\u1fd3"],
    ["\u03b0", "\u1fe3"],
    ["\ufb05", "\ufb06"]
  ])("folds %j and %j together under u, as the pattern does", (captured, read) => {
    const pattern = /([^-]+)-\1/iu;
    const input = `abc${captured}d-ABC${read}`;
    expect(pattern.exec(`${input}d`)?.index).toBe(0);
    expect(resultOf(new Short(pattern).exec(input))).toEqual([0, input, `abc${captured}d`]);
  });

  it("finds the match where the input agrees with the capture as far as the limit, then differs from it", () => {
    expect(resultOf(new Short(/(\w+)-\1/).exec("abcde-abcxabcx"))).toEqual([
      6,
      "abcxabcx",
      "abcxabcx"
    ]);
  });

  it("matches two long rulers on separate lines as the native pattern does", () => {
    const ruler = "-".repeat(150);
    const pattern = /(.+)\1/;
    const input = `${ruler}\n${ruler}`;
    expect(resultOf(new PartialMatchRegExp(pattern).exec(input))).toEqual(
      resultOf(pattern.exec(input))
    );
  });

  it("matches a complete tag, whatever repeats after it, without reporting the end read", () => {
    const partial = new PartialMatchRegExp(/<([\w-]+)>(?=[^<]*<\/\1>)/);
    const word = "a".repeat(80);
    const match = partial.exec(`<b>hi</b> ${word} ${word}`);
    expect(match).toMatchAt({ match: "<b>", index: 0 });
    expect(match && hitEnd(partial, match)).toBe(false);
  });

  it("doesn't throw for an ending longer than an exact search reaches, where the group can capture only part of it", () => {
    const partial = new PartialMatchRegExp(/<([\w-]+)>(?=[^<]*<\/\1>)/);
    const ending = " word".repeat(120) + " " + "a".repeat(80);
    expect(partial.exec(`<b>hi</b>${ending}${ending}`)).toMatchAt({
      match: "<b>",
      index: 0
    });
  });

  it.each(["", "g", "y"])("searches each input as far as that input needs, with the flags %j", (flags) => {
    const partial = new Short(/(\w+)-(?=\1)/, flags);
    for (const length of [4, 9, 6, 20]) {
      const name = "abcdefghijklmnopqrstuvwxyz".slice(0, length);
      partial.lastIndex = 0;
      expect(
        resultOf(partial.exec(`${name}-${name.slice(0, -1)}`))
      ).toEqual([0, `${name}-`, name]);
    }
  });

  it("finds a match where the ending that occurs earlier is as long as an exact search reaches, and throws where it's longer", () => {
    const pattern = /(.+)\1/;
    const rulersOf = (length: number) =>
      `${"-".repeat(length)}\n${"-".repeat(length)}`;
    expect(
      resultOf(new PartialMatchRegExp(pattern).exec(rulersOf(512)))
    ).toEqual(resultOf(pattern.exec(rulersOf(512))));
    expect(() => new PartialMatchRegExp(pattern).exec(rulersOf(513))).toThrow(
      past(512)
    );
  });

  it("never throws for a group that can capture no more than an exact search reaches", () => {
    const partial = new PartialMatchRegExp(/(\w{1,513})-\1/);
    const name = "a".repeat(600);
    const unrelated = `${name}b-${name}`;
    expect(partial.exec(unrelated)).toMatchAt({
      match: unrelated.slice(689),
      index: 689
    });
    const ranOut = `${unrelated}b-${"a".repeat(512)}`;
    expect(partial.exec(ranOut)).toMatchAt({
      match: ranOut.slice(690),
      index: 690
    });
  });

  it("throws where a limit already longer than an exact search reaches can't tell", () => {
    const ruler = "-".repeat(1300);
    expect(() =>
      new (limitedTo(600))(/(.+)\1/).exec(`${ruler}\n${ruler}`)
    ).toThrow(past(600));
  });

  it("finds a capture longer than an exact search reaches, where nothing contradicts it", () => {
    const line = "word ".repeat(300);
    const input = `${line}\n${line.slice(0, 1000)}`;
    expect(new PartialMatchRegExp(/^(.+)\n\1/).exec(input)).toMatchAt({
      match: input,
      index: 0
    });
  });

  it("doesn't throw where the end of the input occurs nowhere earlier in it", () => {
    expect(resultOf(new Short(/(\w+)-\1/).exec("abcde-abcxyz"))).toEqual([
      6,
      "abcxyz",
      "abcxyz"
    ]);
  });

  it("returns null where nothing matches, though the end of the input occurs earlier in it", () => {
    expect(new Short(/^(\w+)-\1/).exec("abc!abc")).toBeNull();
  });

  it("doesn't throw for a group that can capture no more than the limit allows", () => {
    expect(resultOf(new Short(/(\w{3})-\1/).exec("abc-abxabx"))).toEqual([7, "abx", "abx"]);
  });

  it.each([
    ["inside a lookahead", /(?=(.+?)\1)\1bcc/, "bccbcba-bc", [0, "bccbcba-bc", "bccbcba-"]],
    ["inside a lookahead, under a repeat", /(\w+)-(?:(?=\1)\w)+/, "aabx-aaab", [5, "aaab", "aaab"]],
    ["inside a repeated lookahead", /(?:(?=(\w+)-\1)\w)+/, "aabx-aab", [0, "a", "aabx"]],
    ["repeated at least twice", /^.*?(-\w+)\1{2}/, "-ab-ac-abd-ab", [0, "-ab-ac-abd-ab", "-abd"]],
    ["in a group repeated at least twice", /(\w+)-(?:\1|ab|b){2}/, "abbc-abb", [0, "abbc-abb", "abbc"]],
    ["in a group inside one repeated at least twice", /(\w+)-(?:(?:\1|ab)|b){2,}/, "abbc-abb", [0, "abbc-abb", "abbc"]],
    ["before a caret", /(\w+)-\1^/, "abbc-abb", null],
    ["before a caret that follows a group", /(\w+)-\1(?:a|b)^/, "abbc-abb", null],
    ["before a caret that follows its group's other alternatives", /(?:(\w+)-\1|x)^/, "abbc-abb", null],
    ["before a multiline caret in a lookahead", /^([^-]+)\1(?=(?m:^))/, "a\n\na\na", null],
    ["before a multiline caret that can't hold", /^(\w+)-(?:\1+;^)?/m, "abbc-abb", [0, "abbc-", "abbc"]],
    ["before a caret in a lookahead", /(\w+)-\1(?=^)/, "abbc-abb", null]
  ])("finds the match where the backreference is %s", (_, pattern, input, expected) => {
    expect(resultOf(new (limitedTo(1))(pattern).exec(input))).toEqual(expected);
  });

  it.each([
    [/^x|(\w+)-\1|^y/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(?:(\w+)-\1|^y)z/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(?=\w)(\w+)-\1(?:x|(?:y))/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(\w+)(?:-\1)+/, "abcd-abcd-abc", [0, "abcd-abcd-abc", "abcd"]],
    [/(?:(\w+)-\1,?){1,2}/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(\w+)-\1(?m:^)/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(\w+)-\1x*/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(\w+)-\1\b/, "abcd-abc", [0, "abcd-abc", "abcd"]],
    [/(\w+)(-)\1\2{2}/, "abcd-abc", [0, "abcd-abc", "abcd", "-"]]
  ])("finds the match of %s, where nothing after the backreference can fail at the end of the input", (pattern, input, expected) => {
    expect(resultOf(new Short(pattern).exec(input))).toEqual(expected);
  });

  it.each([
    [/(?=(\w+)-\1)\w/, "ab-ab ab-ab "],
    [/(?=(\b\w+)-\1)\w/, "ab-ab ab-ab "],
    [/(?=(\w+$|\w+)-\1)\w/, "ab-ab ab-ab "],
    [/(\w+),(?:\1|(?=x)[^]){2}/, "a-b,a-b,a-b,"],
    [/((?:[a-c]|(?!x)\d\b)+?)-(?=\1)/, "abd-abd-"]
  ])("doesn't throw from %s on %j, whose ending no group it reads can capture", (pattern, input) => {
    expect(() => new Short(pattern).exec(input)).not.toThrow();
  });

  it.each([
    [/(?=([a-c]+)-(?i:\1))\w/, "abca-ABC", "A", 0],
    [/(?=((\w)\2+)-\1)\w/, "aaaa-aaa", "a", 0],
    [/(?<=(\w+))-(?=\1)/, "abcd-abc", "d", 4],
    [/(?=(😀+)-\1)./u, "😀😀😀-😀😀", "😀", 0],
    [/(?=(\p{L}+)-\1)\w/v, "abcd-abc", "d", 0],
    [/(?=([\q{abc|d}]+)-\1)\w/v, "abcd-abc", "d", 0],
    [/(?=(?-i:([^A]+))-\1)./i, "babcd-BABC", "D", 0]
  ])("finds the match of %s on %j, whose ending a group it reads may capture", (pattern, input, rest, index) => {
    expect(pattern.exec(input + rest)?.index).toBe(index);
    expect(new Short(pattern).exec(input)?.index).toBe(index);
  });

  it.each([
    [/([^-]+)-\1/iu, "abc\u017fd-ABCS", "D"],
    [/([^-]+)-\1/iu, "abc\u1e9ed-abc\u00df", "d"],
    [/([^-]+)-\1/i, "abc\u03c2d-abc\u03c3", "d"],
    [/([^-]+)-\1/i, "abc\u03c3d-ABC\u03a3", "D"],
    [/([^\-]+)-\1/iv, "ab\u{10428}cd-AB\u{10400}C", "D"]
  ])("finds the match of %s on %j, whose characters fold to each other", (pattern, input, rest) => {
    expect(pattern.exec(input + rest)?.index).toBe(0);
    expect(new Short(pattern).exec(input)).toMatchAt({ match: input, index: 0 });
  });

  it.each([
    "é".repeat(80),
    "é".repeat(40) + "a".repeat(40),
    "a".repeat(40) + "é".repeat(40)
  ])("finds the match where the group can capture an ending with characters outside ASCII, as in %j", (name) => {
    const input = `${name}b-${name}`;
    const match = new PartialMatchRegExp(/([^-]+)-\1/).exec(input);

    expect(match).toMatchAt({ match: input, index: 0 });
    expect(match?.[1]).toBe(`${name}b`);
  });

  it("folds each half of a surrogate pair on its own without u, as the pattern does", () => {
    const pattern = /\ud83d([^-]+)-\ud801\1/i;
    const input = "\u{1f428}abjk-\u{10428}ab";
    expect(pattern.exec("\u{1f428}abjk-\ud801\udc28abjk")?.index).toBe(0);
    expect(new Short(pattern).exec(input)?.index).toBe(0);
  });

  it("checks every input afresh, under g and y", () => {
    for (const flags of ["g", "y"]) {
      const partial = new Short(/(?=(\w+)-\1)\w/, flags);
      for (const input of ["ab-ab ab-ab ", "ab ab-ab ab-ab "]) {
        partial.lastIndex = 0;
        expect(() => partial.exec(input)).not.toThrow();
      }
    }
  });

  it("ignores case in the whole input where any of several backreferences does", () => {
    expect(new Short(/(\w+)-(\w+)-(?:\1!|(?i:\2))/).exec("xbcd-abcd-ABC")).toMatchAt({
      match: "xbcd-abcd-ABC",
      index: 0
    });
  });

  it("refuses a symbol, as a native pattern does", () => {
    const symbol = Symbol("abcd-abc") as unknown as string;
    expect(() => new Short(/(\w+)-\1/).exec(symbol)).toThrow(TypeError);
  });

  it("renumbers a backreference in a lookbehind or negative lookahead past the groups it adds", () => {
    expect(resultOf(new Short(/(\w+)(-)(?<=\2)(?!\1=)\1/).exec("abcd-abc"))).toEqual([0, "abcd-abc", "abcd", "-"]);
    expect(resultOf(new Short(/(\w+)(-)(?<!\1)\1/).exec("abcd-abc"))).toEqual([0, "abcd-abc", "abcd", "-"]);
  });

  it("reads a group by its name however either is escaped", () => {
    const pattern = new RegExp("(?<\\u0061b>\\w+)-\\k<a\\u{62}>", "u");
    expect(resultOf(new Short(pattern).exec("abcd-abc"))).toEqual([0, "abcd-abc", "abcd"]);
  });

  it("looks past the limit in whichever group of a duplicated name captured", () => {
    const Partial = limitedTo(2);
    const pattern = /(?:(?<x>a\w+)|(?<x>b\w+))-\k<x>/;
    for (const input of ["acde-acd", "bcde-bcd"])
      expect(new Partial(pattern).exec(input)).toMatchAt({ match: input, index: 0 });
  });

  it.each([
    ["a group named with an escape", new RegExp("(?<\\u0061>\\w+)-\\k<a>", "u"), "abde-abcxabcx"],
    ["the second group of a duplicated name", /(?:(?<x>x\w+)|(?<x>a\w+))-\k<x>/, "abde-abcxabcx"]
  ])("finds where a capture differs from the input within the limit, in %s", (_, pattern, input) => {
    const match = new Short(pattern).exec(input);
    expect(match && resultOf(match)?.slice(0, 2)).toEqual([5, "abcxabcx"]);
  });

  it("compares as much of a capture as a longer limit allows", () => {
    const name = "a".repeat(80);
    const input = `${name}b${name}-${name}c${name}-${name}c${name}`;
    const pattern = /(\w+)-\1/;
    expect(pattern.exec(input)?.index).toBe(81);
    expect(new (limitedTo(100))(pattern).exec(input)).toMatchAt({
      match: `${name}-${name}`,
      index: 81
    });
  });

  it("looks past the limit in either of two groups", () => {
    const pattern = /(\w+)-(\w+)-(?:\1!|\2)/;
    expect(resultOf(new Short(pattern).exec("xbcd-abcd-abc"))).toEqual([0, "xbcd-abcd-abc", "xbcd", "abcd"]);
    expect(resultOf(new Short(pattern).exec("abcd-xbcd-abc"))).toEqual([0, "abcd-xbcd-abc", "abcd", "xbcd"]);
  });

  it("overflows no stack on a long rest of the input", () => {
    const name = "a".repeat(70);
    const input = `${name}b-${name}${"word ".repeat(1_600_000)}${name}-${name}`;
    const pattern = /([\w -]+?)-(?:\1|a+)/;
    expect(resultOf(new PartialMatchRegExp(pattern).exec(input))).toEqual(
      resultOf(pattern.exec(input))
    );
  });

  it("leaves lastIndex as it was when it throws", () => {
    const partial = new Short(/(.+)\1/g);
    const ruler = "-".repeat(600);
    partial.lastIndex = 1;
    expect(() => partial.exec(`${ruler}\n${ruler}`)).toThrow(past(512));
    expect(partial.lastIndex).toBe(1);
  });

  it("moves lastIndex past a match found beyond the limit, under g and y", () => {
    for (const flags of ["g", "y"]) {
      const partial = new Short(/(\w+)-\1/, flags);
      partial.lastIndex = 1;
      expect(resultOf(partial.exec("-abcd-abc"))).toEqual([1, "abcd-abc", "abcd"]);
      expect(partial.lastIndex).toBe(9);
    }
  });

  it("keeps the match's groups and indices as the pattern numbers them", () => {
    const match = new Short(/(?<x>\w+)-\k<x>(?<y>b)/d).exec("abcd-abc");
    expect(resultOf(match)).toEqual([0, "abcd-abc", "abcd", ""]);
    expect(match?.groups).toEqual({ x: "abcd", y: "" });
    expect(match?.indices).toEqual(
      Object.assign([[0, 8], [0, 4], [8, 8]], {
        groups: { x: [0, 4], y: [8, 8] }
      })
    );
  });

  it("reports the end read by a match that only beyond the limit ran out of input", () => {
    const partial = new Short(/(\w+)-\1|(\w+)-abc/);
    const match = partial.exec("abcd-abc");
    expect(resultOf(match)).toEqual([0, "abcd-abc", "abcd", undefined]);
    expect(match && hitEnd(partial, match)).toBe(true);
  });

  it("reports the end read where the native match is preferred at the same index", () => {
    const partial = new (limitedTo(0))(/(?=(\w\w+?)).?\1(?!a)/);
    const match = partial.exec("-aBaa");
    expect(resultOf(match)).toEqual([3, "aa", "aa"]);
    expect(match && hitEnd(partial, match)).toBe(true);
  });

  it("reports the end read where the backreference ran out beyond the limit, though another alternative matches the same text", () => {
    const partial = new Short(/(?:(\w+)-(?:\1|\w{3}))(?:x{2})?/);
    const match = partial.exec("abcd-abc");
    expect(resultOf(match)).toEqual([0, "abcd-abc", "abcd"]);
    expect(match && hitEnd(partial, match)).toBe(true);
    const inLookahead = new Short(/(\w+)-(?=\1|\w{3})/);
    const ahead = inLookahead.exec("abcd-abc");
    expect(resultOf(ahead)).toEqual([0, "abcd-", "abcd"]);
    expect(ahead && hitEnd(inLookahead, ahead)).toBe(true);
  });

  it.each(["g", "y"])("fits the limit to an input once, however many matches %s has to search for exactly", (flags) => {
    const input = "ab-ab ".repeat(50) + "c".repeat(9) + " " + "c".repeat(9);
    const partial = new Short(/(\w+)-(?=\1)\w+ /, flags);
    const indexOf = vi.spyOn(String.prototype, "indexOf");
    const scans = () =>
      indexOf.mock.contexts.filter((context) => String(context) === input)
        .length;
    try {
      partial.exec(input);
      const scansForOneMatch = scans();
      for (let count = 1; count < 50; count++)
        expect(partial.exec(input)?.[0]).toBe("ab-ab ");
      expect(scans()).toBe(scansForOneMatch);
    } finally {
      indexOf.mockRestore();
    }
  });

  it("matches a backreference part way with longestPartial 0", () => {
    expect(resultOf(new (limitedTo(0))(/(\w+)-\1/).exec("ab-a"))).toEqual([0, "ab-a", "ab"]);
  });

  it("coerces an input that isn't a string, as a native pattern does", () => {
    const input = { toString: () => "abcd-abc" } as unknown as string;
    expect(resultOf(new Short(/(\w+)-\1/).exec(input))).toEqual([0, "abcd-abc", "abcd"]);
  });

  it("returns null where an exact search finds no match, though one within the limit does", () => {
    const partial = new Short(/^(?=(a+)-\1|a)\1aaaa-aaaa/g);
    partial.lastIndex = 0;
    expect(partial.exec("aaaa-aaa")).toBeNull();
    expect(partial.lastIndex).toBe(0);
  });

  it("keeps the halves of surrogate pairs apart when comparing the rest of the input with the capture", () => {
    const pattern = /([^-]+)-\1/iu;
    const capture = "\udc00".repeat(66) + "𐀀";
    const rest = "\udc00".repeat(65) + "\ud800";
    const input = `${capture}-${rest}`;
    expect(pattern.exec(`${input}-${rest}`)?.index).toBe(69);
    expect(resultOf(new PartialMatchRegExp(pattern).exec(input))).toEqual([69, rest, rest]);
  });

  it.each([
    [/(?=(.+)-\1)/i, `${"ß".repeat(300)}-${"ß".repeat(300)}`],
    [/(.+)\1/u, `${"😀".repeat(300)}\n${"😀".repeat(300)}`]
  ])("measures the ending of the input in the characters %s reads, matching as the native pattern does", (pattern, input) => {
    expect(resultOf(new PartialMatchRegExp(pattern).exec(input))).toEqual(
      resultOf(pattern.exec(input))
    );
  });

  it("measures how far a backreference ran out in the characters a u pattern reads", () => {
    const emoji = "😀".repeat(300);
    const pattern = /^([^-]+)-(?=\1)/u;
    expect(pattern.exec(`${emoji}x-${emoji}x`)?.[0]).toBe(`${emoji}x-`);
    expect(resultOf(new PartialMatchRegExp(pattern).exec(`${emoji}x-${emoji}`))).toEqual([
      0,
      `${emoji}x-`,
      `${emoji}x`
    ]);
  });

  it("tells apart characters that share a low surrogate, under u", () => {
    const pattern = /([^-]+)-\1/u;
    const distinct = Array.from({ length: 600 }, (_, index) =>
      String.fromCodePoint(0x10400 + 0x400 * index)
    ).join("");
    const input = `${distinct.slice(0, 6)}${"\u{10000}".repeat(600)}${distinct.slice(-6)}-${distinct}`;
    expect(pattern.exec(`${input}-${distinct}`)?.index).toBe(1213);
    expect(resultOf(new Short(pattern).exec(input))).toEqual([1213, distinct, distinct]);
  });

  it("takes no half of an astral character for the start of a capture, under u", () => {
    const pattern = /^([^-]+)-\1/u;
    const input = "abc😀xabc\ud83dz-abc\ud83d";
    expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
    expect(new Short(pattern).exec(input)).toBeNull();
  });

  it.each([
    [/(a{1,100})\1|(x+)(?=\2)/, "a".repeat(600)],
    [/(?:(?<n>a{1,100})|(?<n>x+))(?=\k<n>)/, "a".repeat(600)],
    [/(?i:(a{1,100})\1)|(b+)(?=\2)/, `${"a".repeat(300)}${"A".repeat(300)}`]
  ])("weighs each group %s reads on its own, matching as the native pattern does", (pattern, input) => {
    expect(resultOf(new PartialMatchRegExp(pattern).exec(input))).toEqual(
      resultOf(pattern.exec(input))
    );
  });

  it("compares a rest of the input too long to write as a regex with the capture", () => {
    const pattern = /^([^:]+):\1/i;
    const run = "a".repeat(100000);
    const input = `${run}b:${run}`;
    expect(pattern.exec(`${input}b`)?.index).toBe(0);
    expect(new PartialMatchRegExp(pattern).exec(input)).toMatchAt({ match: input, index: 0 });
  });

  it("finds no ending of the input inside an astral character, under u", () => {
    const pattern = /^([^-]+)-(?=\1)/u;
    const input = `😀${"a".repeat(512)}-\ude00${"a".repeat(512)}`;
    expect(pattern.test(`${input}a`)).toBe(false);
    expect(new PartialMatchRegExp(pattern).exec(input)).toBeNull();
  });

  it.each(["g", "y"])("finds a capture a lookbehind read before lastIndex, with just past the limit left after it, under %s", (flags) => {
    const pattern = new RegExp("(?<=(\\w+)-)\\1", flags);
    pattern.lastIndex = 5;
    expect(pattern.exec("abcd-abcd")?.index).toBe(5);
    const partial = new Short(pattern);
    partial.lastIndex = 5;
    expect(resultOf(partial.exec("abcd-abc"))).toEqual([5, "abc", "abcd"]);
  });

  it("reads lastIndex once, as a native pattern does", () => {
    const readsOf = (partial: RegExp, input: string) => {
      let reads = 0;
      partial.lastIndex = {
        valueOf: () => (reads++ === 0 ? 0 : 5)
      } as unknown as number;
      return [resultOf(partial.exec(input)), reads];
    };
    expect(readsOf(/(\w+)-\1/g, "abcd-abcd")).toEqual([[0, "abcd-abcd", "abcd"], 1]);
    expect(readsOf(new Short(/(\w+)-\1/g), "abcd-abc")).toEqual([[0, "abcd-abc", "abcd"], 1]);
  });

  it("returns null without searching where lastIndex is past the end of the input", () => {
    const ruler = "-".repeat(600);
    const partial = new PartialMatchRegExp(/(.+)(?=\1)/g);
    const input = `${ruler}\n${ruler}`;
    partial.lastIndex = input.length + 1;
    expect(partial.exec(input)).toBeNull();
    expect(partial.lastIndex).toBe(0);
  });

  it.each(["g", "y"])("searches an input for its own ending once, however many matches %s finds in it", (flags) => {
    const input = "ab-ab ".repeat(50);
    const partial = new Short(/([\w -]+?)-\1 /, flags);
    const indexOf = vi.spyOn(String.prototype, "indexOf");
    try {
      for (let count = 0; count < 50; count++)
        expect(partial.exec(input)?.[0]).toBe("ab-ab ");
      expect(
        indexOf.mock.contexts.filter((context) => String(context) === input)
      ).toHaveLength(1);
    } finally {
      indexOf.mockRestore();
    }
  });

  describe("an engine that gives up and returns null, as JavaScriptCore does past its backtracking limit", () => {
    const givingUpOn = <Result>(
      givenUp: readonly number[],
      input: string,
      run: () => Result
    ) => {
      const exec = Object.getOwnPropertyDescriptor(RegExp.prototype, "exec")
        ?.value as (this: RegExp, text: string) => RegExpExecArray | null;
      let searches = 0;
      const spy = vi
        .spyOn(RegExp.prototype, "exec")
        .mockImplementation(function (this: RegExp, text) {
          return text === input && givenUp.includes(++searches)
            ? null
            : exec.call(this, text);
        });
      try {
        return run();
      } finally {
        spy.mockRestore();
      }
    };
    const gaveUp = new RangeError("The engine gave up before finding a match");

    it.each([
      ["first and second", [1, 2], "(\\w+)-\\1", "abcd-abc", ""],
      ["first and second", [1, 2], "(\\w+)-\\1", "abcd-abc", "g"],
      ["exact", [2], "(\\w+)-(?=\\1)", "abcd-abc", ""],
      ["exact", [2], "(\\w+)-\\1{2}", "abcd-abc", "g"],
      ["exact", [3], "(\\w+)-\\1", "abcd-abce-abcd-abc", ""]
    ])(
      "throws where it gives up on the %s search (number %j) for /%s/ on %j with flags %j",
      (_, givenUp, source, input, flags) => {
        const partial = new Short(source, flags);
        expect(partial.exec(input)).not.toBeNull();
        partial.lastIndex = 0;
        expect(() =>
          givingUpOn(givenUp, input, () => partial.exec(input))
        ).toThrow(gaveUp);
        expect(partial.lastIndex).toBe(0);
      }
    );

    it.each([
      ["first", 1, "abcd-abc", [0, "abcd-abc", "abcd"], 8, true],
      ["first", 1, "-abcd-abc", [1, "abcd-abc", "abcd"], 9, true],
      ["second", 2, "abcd-abcd xyz", [0, "abcd-abcd", "abcd"], 9, false],
      ["second", 2, "abcd-abcd xyxyxy", [0, "abcd-abcd", "abcd"], 9, false]
    ])(
      "returns the match the other search finds where it gives up on the %s search (number %i) only, on %j",
      (_, search, input, expected, lastIndex, readEnd) => {
        const partial = new Short(/(\w+)-\1/g);
        const match = givingUpOn([search], input, () => partial.exec(input));
        expect(resultOf(match)).toEqual(expected);
        expect(partial.lastIndex).toBe(lastIndex);
        expect(match && hitEnd(partial, match)).toBe(readEnd);
      }
    );

    it.each([
      ["the first search", [1]],
      ["both searches", [1, 2]]
    ])(
      "reports the end of the input as read by a native match it returns where it gives up on %s, since a backreference may have run out past the limit",
      (_, givenUp) => {
        const input = "aabb-aab";
        const partial = new Short(/(?=(\w+)(?:-\1)?)(?:\1-\1|a)/);
        const match = givingUpOn(givenUp, input, () => partial.exec(input));
        expect(resultOf(match)).toEqual([0, "a", "aabb"]);
        expect(match && hitEnd(partial, match)).toBe(true);
        expect(hitEndOf(partial, input)).toBe(true);
      }
    );

    it.each([
      ["second", 2, "^(\\w+)-\\1", ""],
      ["second", 2, "(\\w+)-\\1", "y"],
      ["exact", 2, "^(\\w+)-(?=\\1)", ""],
      ["exact", 2, "(\\w+)-(?=\\1)", "y"]
    ])(
      "returns null where it gives up on the %s search (number %i) for /%s/%s, which can fail before the end of the input",
      (_, search, source, flags) => {
        const input = "abcd-abc";
        expect(
          givingUpOn([search], input, () =>
            new Short(source, flags).exec(input)
          )
        ).toBeNull();
      }
    );
  });
});
