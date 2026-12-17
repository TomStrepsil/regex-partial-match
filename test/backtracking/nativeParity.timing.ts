import { describe, it, expect } from "vitest";
import PartialMatchRegExp, { hitEnd } from "../../src/index.ts";
import { withModules } from "../../src/core/index.ts";
import { backreferencesWith, carets } from "../../src/modules/index.ts";
import { compiledOf } from "../../src/partialMatchRegExp/partialMatchInternals.ts";
import { buildTruncationProbe } from "../../src/hitEnd/truncationProbe.ts";

const RUNS = 5;
const TOLERATED_RATIO = 5;
const TOLERATED_RATIO_RUNNING_OUT_PART_WAY = 20;
const TOLERATED_SLACK_MS = 5;
const DEPTH_GROWTH = 4;
const TOLERATED_GROWTH = 8;
const TOLERATED_GROWTH_SLACK_MS = 1;

const NEAR_DUPLICATES = ("a".repeat(80) + "k-" + "a".repeat(80) + "z ")
  .repeat(800)
  .trimEnd();

function elapsedMs(run: () => unknown) {
  const start = performance.now();
  run();
  return performance.now() - start;
}

const median = (times: number[]) =>
  times.sort((a, b) => a - b)[times.length >> 1];

function timesOf(pattern: RegExp, input: string, lastIndex = 0) {
  const partial = new PartialMatchRegExp(pattern);
  const native: number[] = [];
  const partialTimes: number[] = [];
  for (let attempt = 0; attempt < RUNS; attempt++) {
    pattern.lastIndex = lastIndex;
    native.push(elapsedMs(() => pattern.exec(input)));
    partial.lastIndex = lastIndex;
    partialTimes.push(elapsedMs(() => partial.exec(input)));
  }
  return { native: median(native), partial: median(partialTimes) };
}

function expectNearNativeTimeWith(
  Partial: typeof PartialMatchRegExp,
  pattern: RegExp,
  input: string
) {
  const partial = new Partial(pattern);
  const native: number[] = [];
  const partialTimes: number[] = [];
  for (let attempt = 0; attempt < RUNS; attempt++) {
    native.push(elapsedMs(() => pattern.exec(input)));
    partialTimes.push(
      elapsedMs(() => {
        const match = partial.exec(input);
        if (match) hitEnd(partial, match);
      })
    );
  }
  expect(median(partialTimes)).toBeLessThanOrEqual(
    median(native) * TOLERATED_RATIO + TOLERATED_SLACK_MS
  );
}

function expectNearNativeTime(
  pattern: RegExp,
  input: string,
  lastIndex = 0,
  ratio = TOLERATED_RATIO
) {
  const { native, partial } = timesOf(pattern, input, lastIndex);
  expect(partial).toBeLessThanOrEqual(native * ratio + TOLERATED_SLACK_MS);
}

function expectNearNativeTimeRunningOutPartWay(pattern: RegExp, input: string) {
  expectNearNativeTime(pattern, input, 0, TOLERATED_RATIO_RUNNING_OUT_PART_WAY);
}

describe("backtracking against the native pattern", () => {
  it.each([
    [/^(a+)+$/, "a".repeat(23) + "!"],
    [/(a+)+b/, "a".repeat(22) + "c"],
    [/^(\w+\s?)*$/, "a".repeat(22) + "!"],
    [/(a+)+(?<=b)/, "a".repeat(22)],
    [/^(a+)+(?<!a)/, "a".repeat(22)]
  ])(
    "costs %s no more than a small multiple of the native time, on an input it backtracks catastrophically on",
    expectNearNativeTime
  );

  it.each([
    [/(?:\d|[a-f]){24}(?<![a-f])/, "abc"],
    [/(?:[a-z]|-){24}(?<!-)/, "my-"],
    [/(?:a|b|c){24}(?<=x)/, ""],
    [new RegExp("(?:a|b)".repeat(24) + "(?<=x)"), ""],
    [/(?:(?<=x)a|b|c){24}(?<=x)/, ""],
    [/(x)(?:a|(?:b)|c?|\1|\bd|){24}(?<=y)/, "x"],
    [/(?:(a)|(b)c){24}(?!$)/, "bc"],
    [/(?:a|b|c){24}\^(?<=x)/, ""]
  ])(
    "costs %s on %j, where the input ends inside a repeated group of alternatives, no more than a small multiple of the native time, with hitEnd()",
    (pattern, input) => {
      expectNearNativeTimeWith(PartialMatchRegExp, pattern, input);
    }
  );

  it.each([
    [/(?:(?=a)b|c){16}^/, /(?:a|c){16}^/],
    [/(?:(?=a|b)b|(?=c)c){16}^/, /(?:b|c){16}^/]
  ])(
    "costs %s on \"c\" no more than a small multiple of %s, since a lookahead opening an alternative runs out like an atom",
    (lookaheadLed, atomLed) => {
      const { partial } = timesOf(lookaheadLed, "c");
      expect(partial).toBeLessThanOrEqual(
        timesOf(atomLed, "c").partial * TOLERATED_RATIO + TOLERATED_SLACK_MS
      );
    }
  );

  it("matches /(a+)+b/ straight away where the native pattern fails only because the input ran out", () => {
    const { native, partial } = timesOf(/(a+)+b/, "a".repeat(22));
    expect(partial).toBeLessThan(native);
  });

  const runs = [
    String.raw`\1+(?<=b)`,
    String.raw`\1{2,}(?!a|$)`,
    String.raw`(?:\1)+(?<=b)`,
    String.raw`(?:\1\1)+(?<=b)`,
    String.raw`(?:(?:\1))+(?<=b)`,
    String.raw`(?:\1?)+(?<=b)`,
    String.raw`\1{1,40}(?<=b)`,
    String.raw`(?:\1+)+(?<=b)`,
    String.raw`(\1)+(?<=b)`
  ];
  const lengthFor = (run: string) => (run.startsWith("(?:\\1+)+") ? 22 : 28);

  it.each(runs.map((run) => [new RegExp("(a)" + run), "a".repeat(lengthFor(run))] as const))(
    "costs %s no more than a small multiple of the native time, over a group that captures one character",
    expectNearNativeTime
  );

  it.each(runs.map((run) => [new RegExp("(a+)" + run), "a".repeat(lengthFor(run))] as const))(
    "costs %s no more than the bounded multiple of the native time that running out part way adds, over a group that captures without limit",
    expectNearNativeTimeRunningOutPartWay
  );

  it.each([
    [/(a+)\1+(?<=b)/, "a".repeat(200)],
    [/(\w+)\1(?<=x)/, "a".repeat(200)],
    [/(\w+)-\1/, "foo-bar ".repeat(4000)]
  ])(
    "costs %s no more than the bounded multiple of the native time that running out part way adds, on input longer than longestPartial",
    expectNearNativeTimeRunningOutPartWay
  );

  it.each([
    [/^(?:(a+|c!))+!\1/, "a".repeat(20) + "c!".repeat(40)],
    [/(\w+)\1(?<=x)/, "a".repeat(400) + "b" + "a".repeat(90)],
    [/([\w -]+)=\1/, "foo-bar ".repeat(100)],
    [/(.+)\1(?<=x)/, "a".repeat(800) + "\n" + "a".repeat(200)],
    [/(.+)\1(?<=x)/, "a".repeat(800) + "\n" + "a".repeat(500)],
    [/(\w+)-\1!/, NEAR_DUPLICATES],
    [/(\w+)(?=-\1)x/, NEAR_DUPLICATES],
    [/(?=(\w+)-\1)\w+!/, NEAR_DUPLICATES]
  ])(
    "costs %s no more than the bounded multiple of the native time that running out part way adds, on input whose end occurs earlier in it, so that a second pattern looks past longestPartial",
    (pattern, input) => {
      const { native, partial } = timesOf(pattern, input);
      expect(partial).toBeLessThanOrEqual(
        native * TOLERATED_RATIO_RUNNING_OUT_PART_WAY + TOLERATED_SLACK_MS
      );
    }
  );

  it.each([/^([\w ]+?)=\1;/, /^([\w ]+?)=\1;/i, /^([\w ]+?)=\1;/y])(
    "takes tokens matched by %s off the front of an input four times as long in no more than twice the linear share of time, where the group can capture the end of the input",
    (pattern) => {
      const partial = new PartialMatchRegExp(pattern);
      const tokens = (count: number) =>
        Array.from({ length: count }, (_, id) => {
          const token = `token ${String(id)}`;
          return `${token}=${token};`;
        }).join("");
      const unfinished = "an unfinished token whose ending occurs nowhere earlier in the input at all";

      function tokeniseMs(count: number) {
        const input = tokens(count) + unfinished;
        const times: number[] = [];
        for (let attempt = 0; attempt < RUNS; attempt++)
          times.push(
            elapsedMs(() => {
              let rest = input;
              for (let token = 0; token < count; token++) {
                partial.lastIndex = 0;
                rest = rest.slice(partial.exec(rest)?.[0].length);
              }
              expect(rest).toBe(unfinished);
            })
          );
        return median(times);
      }

      const shortCount = 8000;
      tokeniseMs(shortCount);
      const shortMs = tokeniseMs(shortCount);
      expect(tokeniseMs(shortCount * DEPTH_GROWTH)).toBeLessThanOrEqual(
        shortMs * TOLERATED_GROWTH + TOLERATED_GROWTH_SLACK_MS
      );
    }
  );

  const emptyCaptures = [
    [/(a?)\1{22}(?<=b)/, "c"],
    [/(a*)-\1{22}(?<=b)/, "a-"],
    [new RegExp("(a?)" + "\\1".repeat(22) + "(?<=b)"), "c"],
    [/()(?:\1\1){16}(?<=b)/, "c"],
    [/c(a?)\1{22}(?<=b)|c/, "c"],
    [/c(a?)\1{22}^/, "c"],
    [/c()(?:\1\1){16}^/, "c"]
  ] as const;

  it.each(emptyCaptures)(
    "costs %s on %j, where the capture is empty, no more than a small multiple of the native time, with hitEnd()",
    (pattern, input) => {
      expectNearNativeTimeWith(PartialMatchRegExp, pattern, input);
    }
  );

  it.each(emptyCaptures)(
    "costs %s on %j, where the capture is empty, no more than a small multiple of the native time with longestPartial 0, with hitEnd()",
    (pattern, input) => {
      expectNearNativeTimeWith(
        withModules(carets, backreferencesWith({ longestPartial: 0 })),
        pattern,
        input
      );
    }
  );

  it.each([
    [/(?:a?-?){10}(?<=b)|c/, ""],
    [/(a?)(?:\1-?){14}(?<=b)|c/, ""]
  ])(
    "costs hitEnd() on %s on %j, where optional atoms repeat at the end of the input, no more than a small multiple of the native time",
    (pattern, input) => {
      expectNearNativeTimeWith(PartialMatchRegExp, pattern, input);
    }
  );

  it("costs a backreference running out no more than a small multiple of the native time, however far into the input the search starts", () => {
    expectNearNativeTime(/(abc)\1/y, "x".repeat(4_000_000) + "abcab", 4_000_000);
  });
});

describe("hitEnd()'s probe construction", () => {
  const nested = (depth: number) =>
    new RegExp("(?:".repeat(depth) + "(?<=b)|a" + "){2}".repeat(depth));

  function probeBuildMs(depth: number) {
    const compiled = compiledOf(new PartialMatchRegExp(nested(depth)));
    const times: number[] = [];
    for (let attempt = 0; attempt < RUNS; attempt++)
      times.push(elapsedMs(() => buildTruncationProbe(compiled, "")));
    return median(times);
  }

  it("builds the probe for repeated groups nested four times as deep in no more than twice the linear share of time, rather than rescanning each body", () => {
    const shallow = 500;
    probeBuildMs(shallow);
    const shallowMs = probeBuildMs(shallow);
    expect(probeBuildMs(shallow * DEPTH_GROWTH)).toBeLessThanOrEqual(
      shallowMs * TOLERATED_GROWTH + TOLERATED_GROWTH_SLACK_MS
    );
  });
});
