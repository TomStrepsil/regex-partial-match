# 🔙 Backreferences

_The backreferences module, `regex-partial-match/modules/backreferences`. To bind it, and to see what `core` refuses without it, see [the lean entry](../entry-points.md#the-lean-entry-regex-partial-matchcore)._

## 🧩 The problem

A backreference (`\1`, `\k<name>`) is atomic: it matches its group's whole capture or nothing, and how long that capture is, is only known at match time. So the `|$(?![\s\S])` transform (see [How It Works](../how-it-works.md)) has nowhere to go inside it. This module lets a backreference match a prefix of its group's capture that runs to the end of the input, checked by the engine itself in one regex built at construction:

```js
import PartialMatchRegExp from "regex-partial-match";

const re = new PartialMatchRegExp(/^(abc)+\1/);

re.exec("abc");    // partial: m[0] = "abc",    m[1] = "abc"
re.exec("abcab");  // partial: m[0] = "abcab",  m[1] = "ab"
re.exec("abcabc"); // full:    m[0] = "abcabc", m[1] = "abc"
```

## 🏗️ At construction

The pattern is walked once, into parts that every rendering below is built from, so they all agree on what is a backreference. A `\N` is a backreference only when 1 ≤ `N` ≤ the pattern's final group count. Otherwise it's an [Annex B](https://tc39.es/ecma262/#sec-regular-expressions-patterns) escape, split into one atom per character it stands for (`\128` is `\x0a` then `8`). The group count, and whether any group is named, come from the engine. That lookup runs only when the source may hold a `\N` or `\k<` and the pattern isn't in `u` or `v` mode.

A pattern with no backreference left compiles to the static transform. Otherwise each backward backreference `\N` becomes a choice of three, tried in this order:

```text
\N  →  (?:\N|(?!\N)(?![\s\S]{L+1})(?=([\s\S]+))(?<=(?=\N)([\s\S]*?))(?<=(?=\H)\G)\H|$(?![\s\S])(?!\N))
```

`\H` and `\G` are two capturing groups the module adds. They're numbered among the pattern's own, so a group after them shifts, and `exec()` removes them from each match (see below). One part per line:

```text
(?:
    \N                      1. the whole capture
  |                         2. run out part way:
    (?!\N)                     the whole capture doesn't fit here
    (?![\s\S]{L+1})            at most L characters are left
    (?=([\s\S]+))              capture the rest of the input as \H, without moving
    (?<=(?=\N)([\s\S]*?))      look back to the nearest place the capture starts,
                               capturing the text from there to here as \G
    (?<=(?=\H)\G)              step back over \G and check the rest follows there
    \H                         consume the rest
  |                         3. nothing is left:
    $(?![\s\S])                the input has ended
    (?!\N)                     and \N didn't already match the empty string
)
```

### How the two lookbehinds read

A lookbehind `(?<=X)` holds where `X` matches text that ends at the current position, and the engine matches `X` from right to left to find it. Inside `X`, a lookahead still reads forwards from wherever the right-to-left match has reached. Once a lookbehind holds, the engine doesn't go back into it to try another way.

- **`(?<=(?=\N)([\s\S]*?))`** — the lazy `[\s\S]*?` takes as few characters as it can, so it grows leftwards one character at a time, starting from none. After each, `(?=\N)` checks, reading forwards, whether the capture starts there. It can't start at the current position itself, which `(?!\N)` has ruled out, so the first place it does is the nearest occurrence of the capture before the backreference, and `([\s\S]*?)` has captured the text from there to here: that is `\G`. Because the lookbehind doesn't go back into itself, it stops at that nearest occurrence and never reads further back.

- **`(?<=(?=\H)\G)`** — read right to left, `\G` steps back over the same text, landing on that occurrence. Then `(?=\H)` checks, reading forwards from there, that the rest of the input follows. The occurrence holds the whole capture, and `(?!\N)` makes the rest shorter than it (see below), so this holds exactly when the rest is the start of the capture.

Every occurrence of the capture holds the same text, so the nearest one gives the same answer as any other, and finding it first keeps the read short. Only a group a lookahead captured further on has no occurrence before this point. Its capture can't start with the rest, so the first lookbehind rightly fails.

The rest is captured inside a lookahead, `(?=([\s\S]+))`, rather than consumed outright, so the position doesn't move and both lookbehinds look back from where the backreference starts. The engine doesn't go back into a lookahead either, so `\H` is always the whole of the remaining input, never a shorter piece. `\H` then consumes it.

### Why the second choice checks `(?!\N)`

The choices are tried in order, so the second is first reached only where `\N` has failed, and `(?!\N)` holds anyway. But where `\N` matches and something later in the pattern fails, the engine comes back and tries the second choice at the same position. There `(?!\N)` keeps the second choice right in two ways:

- **The occurrence is before the current position.** The first lookbehind tries the current position first. Without `(?!\N)`, wherever the capture starts here the lookbehind would stop here, the second would hold for any rest, and the choice would consume the whole rest of the input, however long: `/(a|b+)\1(a|b)\2a/` would match `"aaba"` at 0, where its earliest partial match is `"a"` at 3.
- **The rest is shorter than the capture.** The second lookbehind checks that the input at the occurrence starts with the rest, which means the rest starts the capture only if the rest is the shorter. A rest as long as the capture or longer would itself start with the capture, so `\N` would match here. Without `(?!\N)`, `/(a+)-\1c/` would match `"a-a-"` at 0: the rest there, `"a-"`, is longer than the capture `"a"`, but the input at the earlier `"a"` also reads `"a-"`. Its earliest partial match is `"a-"` at 2. `(?![\s\S]{L+1})` can't stand in for this: `L` comes from the longest the group could capture, not from what it captured this time.

### Walking through the three choices

`/^(abc)-\1/` shows all three. Its group captures at most 3 characters, so `L` is 2, and the second choice's limit is `(?![\s\S]{3})`. In each case below, `(abc)-` has matched `"abc-"`, and `\1` is tried at index 4.

**The whole capture.** Enough input is left, and it holds the capture:

```text
Pattern: /^(abc)-\1/
Input:   "abc-abc"

1. \1 → "abc" at 4  ✓

┌────────────────────────────────────────┐
│ Input: "abc-abc"                       │
│         ^^^ ^^^                        │
│         the capture, then \1           │
└────────────────────────────────────────┘

Result: "abc-abc", m[1] = "abc", as native
```

**Run out part way.** The input ends inside what `\1` would match:

```text
Pattern: /^(abc)-\1/
Input:   "abc-ab"

1. \1                    → only "ab" is left                                 ✗
2. (?!\1)                → the whole capture doesn't fit                     ✓
   (?![\s\S]{3})         → at most 2 characters are left                     ✓
   (?=([\s\S]+))         → \H = "ab"
   (?<=(?=\1)([\s\S]*?)) → grows leftwards from 4 until the capture starts:
                           4 "ab", 3 "-ab", 2 "c-a", 1 "bc-" no; 0 "abc" yes
                           \G = "abc-"
   (?<=(?=\H)\G)         → steps back over "abc-" to 0, where "ab" follows   ✓
   \H                    → consumes "ab"

┌────────────────────────────────────────┐
│ Input: "abc-ab"                        │
│         ^^  ^^                         │
│         the rest starts the capture    │
└────────────────────────────────────────┘

Result: "abc-ab", m[1] = "abc", partial
```

The same steps reject a rest that isn't the start of the capture:

```text
Pattern: /^(abc)-\1/
Input:   "abc-ax"

1. \1                    → "ax" is not "abc"                     ✗
2. (?!\1)                → the whole capture doesn't fit         ✓
   (?![\s\S]{3})         → at most 2 characters are left         ✓
   (?=([\s\S]+))         → \H = "ax"
   (?<=(?=\1)([\s\S]*?)) → the capture starts at 0; \G = "abc-"
   (?<=(?=\H)\G)         → "ab" follows 0, not "ax"              ✗
3. $(?![\s\S])           → input is left                         ✗

Result: null, since no more input can complete "abc-ax"
```

![/^(abc)-\1/ step by step: on "abc-ab", the rest of the input is captured, the nearest occurrence of the capture is found looking back, and the rest starts it; on "abc-ax", the same steps find it doesn't, and the match fails](./backreferences.svg)

[Open it in a browser to step through it](https://tomstrepsil.github.io/regex-partial-match/diagrams/backreferences.svg) with ◀ ▶ or the arrow keys.

**Nothing left.** The input ends before the backreference starts:

```text
Pattern: /^(abc)-\1/
Input:   "abc-"

1. \1            → nothing is left                   ✗
2. (?=([\s\S]+)) → there is no rest to capture       ✗
3. $(?![\s\S])   → the input has ended               ✓
   (?!\1)        → \1 didn't match the empty string  ✓

Result: "abc-", m[1] = "abc", partial
```

**The limit.** `L` caps how far into its capture a backreference can run out. `/^(abcd)-\1/` captures 4 characters, so `L` is 3 with the `backreferences` module, but 2 with `backreferencesWith({ longestPartial: 2 })`:

```text
Pattern: /^(abcd)-\1/
Input:   "abcd-abc"

backreferences (L = 3)    → 2. (?![\s\S]{4}): "abc" is 3 characters  ✓
longestPartial: 2 (L = 2) → 2. (?![\s\S]{3}): "abc" is 3 characters  ✗

Result: "abcd-abc", partial, with the backreferences module; null with longestPartial: 2
```

That `null` isn't what `exec()` returns: it searches again for what the limit hid, as [Past the limit](#past-the-limit) describes, and finds `"abcd-abc"`.

**An empty capture.** Where the group captured nothing, `\1` matches the empty string, and so would the third choice. `(?!\N)` leaves the engine one way:

```text
Pattern: /^(a?)-\1/
Input:   "-"

(a?)-          → "-", the group capturing ""
1. \1          → "" at the end                            ✓
3. $(?![\s\S]) → would match "" too; (?!\1) rules it out

Result: "-", m[1] = ""
```

With one backreference, two ways to match give the same result. Repeated, as in `/c(a?)\1{22}^/` on `"c"`, each repetition would double the paths the engine tries before the caret fails, so `(?!\N)` keeps that to one.

`L` is the smaller of `longestPartial` (64 in the `backreferences` module) and the longest text the group can capture, less one. A group that captures one character at most, as `(\w)` does, needs no second branch, so its backreference stays `(?:\N|$(?![\s\S])(?!\N))`. The longest capture is read from the walk: a quantifier without a maximum, or a group holding a forward reference, makes it unbounded, and so do a group inside a lookbehind or negative lookahead and, under `v`, a class or property escape that can match a string (`[\q{abc}]`, `\p{RGI_Emoji}`).

The regex is built once, at construction. Its hidden groups are numbered among the pattern's own, so the backreferences after one, including those inside a lookbehind or negative lookahead, are renumbered past it, and `exec()` removes them from each match, and from its `d` indices, before returning it. On an engine that can't parse a lookbehind, every backreference stays `(?:\N|$(?![\s\S])(?!\N))`, so it matches only in full or at the end of the input.

Two kinds of backreference stay native:

- **Inside a lookbehind or negative lookahead.** These bodies are kept as written, so the reference there is atomic.
- **Forward references:** written before their group closes, as in `/^\1?(a|b)\1/` or the self-reference `/^(\1a)$/`. Outside a lookbehind, ECMAScript always resolves them to empty, so leaving them to the engine costs nothing.

## ⚙️ `exec()` on the backreference path

`exec()` runs the compiled regex from `start`, so the engine tries alternatives in the pattern's own priority order, as it does for every other atom: `/(a)\1b|a/` on `"aa"` returns `"aa"`, as `/aab|a/` does. Where a lookaround holds a capturing group and the regex finds nothing at `start`, the native pattern is run too, and returned if it starts earlier: a lookahead keeps the first capture it makes, so a partial capture inside one can hide a start the native pattern finds, as in `/(?=(a|-b){1,2})\1/` on `"a-"`. Where a backreference reads a group captured inside a positive lookahead, the native pattern is run on every `exec()`, and returned if it starts no later than the regex's match. A lookahead cut short at the end of the input leaves only part of its capture, and the regex reads that part as the whole: `/(?=(ba)+)\1/` on `"bab"` would match `"b"`, which no continuation makes the pattern match, where the native pattern matches `"ba"`. Without such a group, nothing can hide a start, so the native pattern isn't run. `lastIndex` is written only for `g` and `y`, as native does.

Only `exec` is overridden. `test`, `match` and `matchAll` reach it through the standard protocol.

## 🎛️ `longestPartial`

The `backreferences` module, which the default `PartialMatchRegExp` binds, uses a `longestPartial` of 64. `backreferencesWith({ longestPartial })`, from `regex-partial-match/modules` or `regex-partial-match/modules/backreferences`, returns the module with another limit, to bind with `withModules`:

```js
import { withModules } from "regex-partial-match/core";
import { carets, backreferencesWith } from "regex-partial-match/modules";

const LongTails = withModules(carets, backreferencesWith({ longestPartial: 256 }));
```

It must be a whole number up to `Number.MAX_SAFE_INTEGER`. The same options return the same module, so `withModules` returns the same class for them, and a class can bind only one backreferences module.

The limit is there to bound the cost, not to change the result: `/(\w+)-\1/` on `"abcd-abc"` matches at 0 whatever the limit. A lower one makes `exec()` look past it more often.

### Past the limit

The limit can hide a match only where a group that a backreference reads could capture the input's last `longestPartial + 1` characters, and they also occur earlier in the input. On most text one fails, as `(\w+)` can't capture a space or a `<`, and the result stands.

Otherwise `exec()` searches again with a second regex, built on first use. Each group a backreference could read past the limit also records its first `longestPartial + 1` characters in a hidden group `P`, and the backreference gets a third choice, for a longer rest of the input that starts with them: `(?!\N)(?=\P)(?=([\s\S]{65}[\s\S]*))\R`, where `R` holds the rest. Comparing only 65 characters keeps each attempt as bounded as the second choice.

| Third choice | Rest of the input | `exec()` |
| --- | --- | --- |
| taken | the start of the capture | returns this match |
| taken | differs from the capture after 65 characters | [searches exactly](#searching-exactly), as another match may have been passed over |
| not taken | | returns the first regex's match |

Where the first regex matched, the second search runs first, and the input is read for an earlier occurrence only if it finds something, so slicing tokens off the front stays linear.

There's no second regex where something after the third choice could undo it: a backreference inside a lookahead, as in `/<(\w+)>(?=[^<]*<\/\1>)/`, repeated at least twice, as in `/(\w+)(?:,\1){2}/`, or followed by a `^` outside a later alternative. There `exec()` searches exactly whenever both conditions hold.

A group is assumed able to capture the ending if a lookbehind holds it, it contains a backreference, the pattern has a modifier group such as `(?i:…)`, or, under `v`, it has a class or property escape that can match a string. On an engine without lookbehind nothing is checked, and backreferences match only in full or at the end of the input.

### Searching exactly

A backreference can't run out further into its capture than the longest ending of the input that one group it reads can capture, can run out into, and finds earlier in the input. So `exec()` measures that ending, and builds the first regex again with it as the limit, which hides nothing. The limit has to fit: on 400 `a`s, a line feed and 200 `a`s, `/(.+)\1(?<=x)/` takes about eight times as long with a limit of 256 as with one that fits.

Endings are measured up to 512 characters. Beyond that, or beyond `longestPartial` if it's higher, `exec()` throws, unless the group can capture no more than 513 characters:

```js
const partial = new PartialMatchRegExp(/(.+)\1/);
const twoRulers = (length) => `${"-".repeat(length)}\n${"-".repeat(length)}`;

partial.exec(twoRulers(512))[0].length; // 512, the first ruler
partial.exec(twoRulers(600));
// RangeError: A backreference may run out of input more than 512 characters into its capture
```

### What the limit costs

A failing backreference reads up to `longestPartial` characters ahead, and one that runs out part way checks its capture against what's left. So on long input the cost grows with the limit where backreferences often fail, or the engine backtracks through many places they run out. Retrying a backreference at every length of an unbounded group from every start costs about nine times the native pattern at 64, as in the third column. Input that matches early, a stream of short inputs and construction (about 1.9 µs for `/(\w+)-\1/`) don't depend on the limit.

A second search costs about as much again at 64 on long input, and 0.2 to 1 µs on short. Searching exactly took at most 19 times the native time on the inputs tried, against 24 for the first search alone. A pattern with [no second regex](#past-the-limit) reads the whole input on every call where the group can capture its end.

Node 24.20, one `exec()`, median of five, then of three runs:

| `longestPartial` | `/(\w+)-\1/` on 32,000 characters of `"foo-bar "` | `/(a\|bb+)\1-/` on 24,000 characters of `"abb"` | `/(\w+)\1(?<=x)/` on 800 `a`s and a `!` (7.1 ms native) | `/^<([a-zA-Z][\w:-]*)>[^<]*?<\/\1>/` per keystroke of a 259-character element |
| --: | --: | --: | --: | --: |
| 0 | 0.15 ms | 0.24 ms | 7.05 ms | 0.40 µs |
| 8 | 0.27 ms | 0.60 ms | 21.66 ms | 0.39 µs |
| 16 | 0.35 ms | 0.87 ms | 29.25 ms | 0.41 µs |
| 32 | 0.51 ms | 1.40 ms | 43.57 ms | 0.43 µs |
| **64** | **0.83 ms** | **2.24 ms** | **69.31 ms** | **0.44 µs** |
| 128 | 1.78 ms | 5.97 ms | 112.66 ms | 0.47 µs |
| 256 | 2.59 ms | 10.46 ms | 166.23 ms | 0.20 µs |
| 512 | 6.35 ms | 23.10 ms | 182.57 ms | 0.20 µs |
| 1024 | 12.50 ms | 51.73 ms | 183.11 ms | 0.21 µs |

None of the first three matches before the end of the input, so a backreference fails at every start. Only the second searches twice, as its group can capture the repeated ending. The third grows until the limit passes the longest the group captures. The fourth's element name is a run of one letter, which `exec()` looks for earlier in the input until the limit passes its length.

## Limits

No input is wrongly accepted. The first two reject some valid prefixes or find them late, and the third throws. Each one is described in [Caveats](../caveats.md#backreferences).

- references inside lookbehinds and negative lookaheads;
- a `\k<name>` written before a later declaration of its duplicated name;
- a backreference that may run out of input more than 512 characters into its capture, or `longestPartial` if it's higher, where `exec()` can't tell.

### Duplicate named groups

ECMAScript allows a name to be declared more than once only in alternatives that can't both take part, so a `\k<name>` after every declaration of its name reads whichever group took part, and can run out part way like any other backward reference, within the longest capture any of the declarations can make: `/^(?:(?<x>a+)|(?<x>b+))c\k<x>$/` accepts `"aaca"`.

A `\k<name>` written before a later declaration of its name is treated as a forward reference, so it stays atomic, even where a group of that name has already closed. `/^(?:(?<x>ab)\k<x>|z(?<x>q))$/` rejects `"aba"`, a prefix of `"abab"`. Renaming the duplicate avoids it.

## 👨‍🍳 Recipes

A backreference that ties a closing token to something captured earlier. Each recipe tells the three states apart with `exec()` and `hitEnd()`, as in [Stream Processing](../../README.md#stream-processing): `null` can't recover, `hitEnd()` is `true` for a match that may still be arriving, and `false` for one that's complete.

```js
import PartialMatchRegExp, { hitEnd } from "regex-partial-match";

function state(partial, input) {
  const match = partial.exec(input);
  if (match === null) return "invalid";
  return hitEnd(partial, match) ? "incomplete" : "complete";
}
```

### Matched tags

```js
const partial = new PartialMatchRegExp(/^<([a-zA-Z][\w:-]*)>[^<]*?<\/\1>/);

state(partial, "<esi:include");                    // "incomplete": opening tag in progress
state(partial, "<esi:include>body</esi:include");  // "incomplete": closing tag in progress
state(partial, "<esi:include>body</esi:include>"); // "complete"
state(partial, "<esi:include>body</wrong>");       // "invalid": can't recover
```

`[^<]*?` makes the first `<` start the closing tag, so a wrong close is rejected outright. `.+?` would leave almost anything a viable prefix.

### Tags that allow other tags inside

```js
const partial = new PartialMatchRegExp(
  /^<([a-zA-Z][\w:-]*)>(?:[^<]|<(?!\/?\1\b)\/?[a-zA-Z][\w:-]*(?:\s[^<>]*)?>)*?<\/\1>/
);

state(partial, "<div><b>bold</b> text</div>tail"); // "complete": matches "<div><b>bold</b> text</div>"
state(partial, "<div><b>bold</b> text</wro");      // "incomplete": could still be another tag
state(partial, "<div>a < b");                      // "invalid": a bare < isn't a tag
```

The negative lookahead admits any tag except the one captured, so nesting is allowed and the match stops at the first close of the outer tag. The cost is that a diverging close such as `</wro` can still read as some other tag, so it isn't rejected early.

### Quote-agnostic strings

```js
const partial = new PartialMatchRegExp(/^(['"`])(?:\\.|(?!\1)[^\\])*?\1/);

state(partial, '"he said \\"hi');  // "incomplete": an escaped quote doesn't close it
state(partial, '"he said \\"hi"'); // "complete"
state(partial, "\"a'b");           // "incomplete": other quotes are content
state(partial, "he said");         // "invalid": not a quoted string
```

### Fences of variable length

`````js
const partial = new PartialMatchRegExp(/^(`{3,})\n[\s\S]*?\n\1`*/);

state(partial, "````\ncode\n```");   // "incomplete": a 4-backtick fence needs a 4th to close
state(partial, "```\ncode\n```");    // "incomplete": the closing run could still grow
state(partial, "```\ncode\n```\n");  // "complete"
state(partial, "```\ncode\n````\n"); // "complete": a longer run closes it too, as in CommonMark
state(partial, "``\ncode");          // "invalid": two backticks don't open a fence
`````
