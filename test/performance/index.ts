/**
 * The package's benchmarks for its simulated performance history, on the
 * `simulated-benchmarks` contract. They follow the scenarios in
 * `test/benchmarking`, through the public API alone, so that they run at
 * every commit since the first.
 *
 * Simulating counts a fixed cost of a few thousand instructions around each
 * run, so a run repeats an operation smaller than that many times over.
 */
import type { Benchmark, Era, Scenario } from "simulated-benchmarks";

type Match = RegExpExecArray | null;

/** What the benchmarks drive, bound from each era's exports. A member an era doesn't have is `undefined`, and reading it makes a scenario unsupported. */
interface Api {
  partial(pattern: RegExp): RegExp;
  /** `partial`, where a match can end inside a backreference. */
  partialReference: ((pattern: RegExp) => RegExp) | undefined;
  /** Whether more input could change `match`: `hitEnd()`, or before it, `isComplete()` negated. */
  needsMore: ((partial: RegExp, match: RegExpExecArray) => boolean) | undefined;
  /** `hitEnd()` alone, for patterns `isComplete()` answered differently. */
  hitEnd: ((partial: RegExp, match: RegExpExecArray) => boolean) | undefined;
}

type Asks = "needsMore" | "hitEnd";
type Makes = "partial" | "partialReference";
type PartialMatchRegExp = new (pattern: RegExp) => RegExp;
type Question = (partial: RegExp, match: RegExpExecArray) => boolean;
interface Exports {
  ".": { default: unknown; isComplete?: Question; hitEnd?: Question };
}
/** Detecting an era has to allow for a commit whose main entry fails to load. */
type Loaded = Partial<Exports>;

const isClass = ({ ".": root }: Loaded) => (root?.default as { prototype?: unknown } | undefined)?.prototype instanceof RegExp;
const construct = ({ ".": root }: Exports) => {
  const Partial = root.default as PartialMatchRegExp;
  return (pattern: RegExp) => new Partial(pattern);
};

/** Newest first. */
export const eras: Era<Api, Exports>[] = [
  {
    name: "class, hitEnd",
    detect: (exports) => isClass(exports) && exports["."].hitEnd !== undefined,
    bind: (exports) => ({ partial: construct(exports), partialReference: construct(exports), needsMore: exports["."].hitEnd, hitEnd: exports["."].hitEnd })
  },
  {
    name: "class",
    detect: isClass,
    bind: (exports) => {
      const { isComplete } = exports["."];
      const partial = construct(exports);
      // The first classes couldn't end a match inside a backreference, and only trying one tells.
      const partialReference = partial(/^(ab)\1$/).test("aba") ? partial : undefined;
      return { partial, partialReference, needsMore: isComplete && ((partial, match) => !isComplete(partial, match)), hitEnd: undefined };
    }
  },
  {
    name: "function",
    detect: ({ ".": root }: Loaded) => typeof root?.default === "function",
    bind: ({ ".": root }) => ({ partial: root.default as (pattern: RegExp) => RegExp, partialReference: undefined, needsMore: undefined, hitEnd: undefined })
  }
];

function equal(actual: unknown, expected: unknown, what: string): void {
  if (actual !== expected) throw new Error(`${what} is ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`);
}

function matched(partial: RegExp, input: string): RegExpExecArray {
  const match = partial.exec(input);
  if (match === null) throw new Error(`no match for ${JSON.stringify(input)}`);
  return match;
}

const scenario = <State, Output>(scenario: Scenario<Api, State, Output>) => scenario as Scenario<Api>;

const EXECS = 100;
const CONSTRUCTIONS = 20;

/** Matches `input` again and again with one instance. */
const exec = (name: string, pattern: RegExp, input: string, { expected = input, times = EXECS, makes = "partial" }: { expected?: string; times?: number; makes?: Makes } = {}) =>
  scenario<RegExp, Match>({
    name,
    setup: (api) => api[makes]!(pattern),
    run(_, partial) {
      let match: Match = null;
      for (let time = 0; time < times; time++) match = partial.exec(input);
      return match;
    },
    check: (match) => {
      equal(match?.[0], expected, "the match");
    }
  });

/** Tests every prefix of `input`, as a field validated on each keystroke would. */
const typing = (name: string, pattern: RegExp, input: string, makes: Makes = "partial") =>
  scenario<{ partial: RegExp; prefixes: string[] }, number>({
    name,
    setup: (api) => ({ partial: api[makes]!(pattern), prefixes: Array.from(input, (_, index) => input.slice(0, index + 1)) }),
    run(_, { partial, prefixes }) {
      let matches = 0;
      for (const prefix of prefixes) if (partial.test(prefix)) matches++;
      return matches;
    },
    check: (matches) => {
      equal(matches, input.length, "the number of prefixes matched");
    }
  });

/** Builds an instance again and again. `input` is matched in full by the last, as a check that it works. */
const construction = (name: string, pattern: RegExp, input: string) =>
  scenario<undefined, RegExp | undefined>({
    name,
    run(api) {
      let partial: RegExp | undefined;
      for (let time = 0; time < CONSTRUCTIONS; time++) partial = api.partial(pattern);
      return partial;
    },
    check: (partial) => {
      equal(partial?.exec(input)?.[0], input, "the match");
    }
  });

/** Builds an instance, matches, and asks once, which builds the probe that answers. */
const firstAsk = (name: string, pattern: RegExp, input: string, expected: boolean, asks: Asks = "needsMore") =>
  scenario<undefined, boolean | undefined>({
    name,
    run(api) {
      const ask = api[asks]!;
      let answer: boolean | undefined;
      for (let time = 0; time < CONSTRUCTIONS; time++) {
        const partial = api.partial(pattern);
        answer = ask(partial, matched(partial, input));
      }
      return answer;
    },
    check: (answer) => {
      equal(answer, expected, "the answer");
    }
  });

/** Asks about one match again and again, once its instance has its probe. */
const askAgain = (name: string, pattern: RegExp, input: string, expected: boolean, asks: Asks = "needsMore") =>
  scenario<{ partial: RegExp; match: RegExpExecArray }, boolean | undefined>({
    name,
    setup(api) {
      const ask = api[asks]!;
      const partial = api.partial(pattern);
      const match = matched(partial, input);
      ask(partial, match);
      return { partial, match };
    },
    run(api, { partial, match }) {
      const ask = api[asks]!;
      let answer: boolean | undefined;
      for (let time = 0; time < EXECS; time++) answer = ask(partial, match);
      return answer;
    },
    check: (answer) => {
      equal(answer, expected, "the answer");
    }
  });

const words = /^[a-z]+(?:\s\w+){1,3}/;
const phone = /^\+?1?\s?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/;
const phoneNumber = "+1 (555) 123-4567";
const date = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const repeatedWord = /^(\w+) \1$/;
const htmlTag = /^<([a-zA-Z][\w-]*)(?:\s[^<>]*)?>[^<]+<\/\1>$/;
const html = '<custom-widget-container data-id="42" class="active">hello world</custom-widget-container>';
const agreement = /([ab])\1([ab])\2$/;
const agreementTail = "aaba";
/** Only the last `a` can go on to match: the two starts before it disagree with what they captured. Few runs, as one over the long input costs far more. */
const agreed = { expected: "a", times: 10 } as const;
const looseDate = /^\d{4}-\d{2}-\d{2}/;
const lookbehindReferences = /^v(a)(b)(?<=\1\2)c/;

const text = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim "
  .repeat(50)
  .trim();
const lengthOfWords = text.replaceAll(" ", "").length;
const checkLength = (length: number) => {
  equal(length, lengthOfWords, "the length of every match");
};

const run = "a".repeat(12);
const BACKTRACKS = 20;
/** At some commits one match takes a hundred times as long as the others here. */
const SLOW_BACKTRACKS = 1;
/** Nothing matches in full, as the lookbehind fails at the end of the input. */
const backtracking = (name: string, pattern: RegExp, times = BACKTRACKS) =>
  scenario<RegExp, Match>({
    name,
    setup: (api) => api.partial(pattern),
    run(_, partial) {
      let match: Match = null;
      for (let time = 0; time < times; time++) match = partial.exec(run);
      return match;
    },
    check: (match) => {
      if (match !== null && match.index + match[0].length !== run.length) throw new Error(`the match ${JSON.stringify(match[0])} at ${String(match.index)} doesn't reach the end of the input`);
    }
  });

const benchmarks: Benchmark<Api>[] = [
  {
    id: "typing",
    labels: ["matching", "a match on every keystroke"],
    scenarios: [typing("phone number", phone, phoneNumber), typing("ISO date", date, "2024-12-31"), typing("repeated word", repeatedWord, "foo foo", "partialReference"), typing("HTML tag", htmlTag, html, "partialReference")]
  },
  {
    id: "exec",
    labels: ["matching", "no backreferences"],
    scenarios: [exec("full match", words, "hello world foo"), exec("partial match", words, "hello")]
  },
  {
    id: "global",
    labels: ["matching", "every word of 7 KB of text"],
    scenarios: [
      scenario<RegExp, number>({
        name: "exec loop",
        setup: (api) => api.partial(/\b\w+\b/g),
        run(_, partial) {
          let length = 0;
          for (let match = partial.exec(text); match !== null; match = partial.exec(text)) {
            length += match[0].length;
            if (match[0].length === 0) partial.lastIndex++;
          }
          return length;
        },
        check: checkLength
      }),
      scenario<RegExp, number>({
        name: "matchAll",
        setup: (api) => api.partial(/\b\w+\b/g),
        run(_, partial) {
          let length = 0;
          for (const match of text.matchAll(partial)) length += match[0].length;
          return length;
        },
        check: checkLength
      })
    ]
  },
  {
    id: "backreference/repeated-word",
    labels: ["backreferences", "repeated word"],
    scenarios: [exec("full match", repeatedWord, "foo foo"), exec("partial match, before the reference", repeatedWord, "foo"), exec("partial match, inside the reference", repeatedWord, "foo fo", { makes: "partialReference" })]
  },
  {
    id: "backreference/html-tag",
    labels: ["backreferences", "HTML tag"],
    scenarios: [exec("full match", htmlTag, html), exec("partial match, inside the reference", htmlTag, html.slice(0, -6), { makes: "partialReference" })]
  },
  {
    id: "backreference/later-match",
    labels: ["backreferences", "a match at a later index"],
    scenarios: [exec("earlier starts fail at once", /(abc)x\1/, "zzzabcxabc", { expected: "abcxabc" }), exec("an earlier start reaches the reference", /(ab|a)\1x/, "abXaax", { expected: "aax" })]
  },
  {
    id: "backreference/input-length",
    labels: ["backreferences", "irrelevant input before the match"],
    scenarios: [exec("none", agreement, agreementTail, agreed), exec("10,000 characters", agreement, "z".repeat(10_000) + agreementTail, agreed)]
  },
  {
    id: "backtracking",
    labels: ["backreferences", "backtracking over a run of a"],
    scenarios: [
      backtracking("a quantified reference", /(a+)\1+(?<=b)/),
      backtracking("a group of references", /(a+)(?:\1\1)+(?<=b)/, SLOW_BACKTRACKS),
      backtracking("a bounded count", /(a+)\1{1,40}(?<=b)/),
      backtracking("a capture nothing reads", /(a+)(\1)+(?<=b)/),
      backtracking("a one-character group", /(a)\1+(?<=b)/)
    ]
  },
  {
    id: "construction",
    labels: ["construction", "new PartialMatchRegExp()"],
    scenarios: [
      construction("simple", /^hello+$/, "hello"),
      construction("phone number", phone, phoneNumber),
      construction("HTML tag", htmlTag, html),
      construction("repeated character", /(\w)\1{2,}/, "aaa"),
      construction("legacy numeric escape", new RegExp("^(abc)\\7d$"), "abc\u0007d"),
      construction("legacy named escape", new RegExp("^(abc)d\\k<none>e$"), "abcdk<none>e")
    ]
  },
  {
    id: "hit-end/first",
    labels: ["hitEnd", "construct, match and ask"],
    scenarios: [
      firstAsk("ISO date, incomplete", looseDate, "2024-06", true),
      firstAsk("ISO date, complete", looseDate, "2024-12-31", false),
      firstAsk("repeated word, inside the reference", repeatedWord, "foo fo", true),
      firstAsk("lookbehind with references", lookbehindReferences, "vab", true),
      firstAsk("word boundary", /^ab\b/, "ab", true, "hitEnd"),
      firstAsk("email address, incomplete", /^[a-z]+@[a-z]+\.[a-z]{2,}$/, "user@example", true)
    ]
  },
  {
    id: "hit-end/again",
    labels: ["hitEnd", "ask again about one match"],
    scenarios: [
      askAgain("ISO date, incomplete", looseDate, "2024-06", true),
      askAgain("ISO date, complete", looseDate, "2024-12-31", false),
      askAgain("repeated word, inside the reference", repeatedWord, "foo fo", true),
      askAgain("lookbehind with references", lookbehindReferences, "vab", true),
      askAgain("word boundary", /^ab\b/, "ab", true, "hitEnd"),
      askAgain("email address, incomplete", /^[a-z]+@[a-z]+\.[a-z]{2,}$/, "user@example", true)
    ]
  }
];

export default benchmarks;
