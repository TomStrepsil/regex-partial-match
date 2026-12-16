# Contributing to regex-partial-match

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to this project.

## 🤝 Code of Conduct

Please be respectful and constructive in all interactions. We aim to maintain a welcoming environment for all contributors. See [Code of Conduct](./CODE_OF_CONDUCT.md)

## 🏁 Getting Started

### Prerequisites

- Node.js >= 24.12
- git

### Setting Up Your Development Environment

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/regex-partial-match.git
   cd regex-partial-match
   ```
3. **Add the upstream repository** as a remote:
   ```bash
   git remote add upstream https://github.com/TomStrepsil/regex-partial-match.git
   ```
4. **Enable corepack**:
   ```bash
   corepack enable npm
   corepack install
   ```
5. **Install dependencies**:
   ```bash
   npm install
   ```

## 🔎 Before You Start

### Check for Existing Issues

Before starting work, please:

1. **Search [existing issues](https://github.com/TomStrepsil/regex-partial-match/issues)** to see if your bug or feature has already been reported
2. **Check [open pull requests](https://github.com/TomStrepsil/regex-partial-match/pulls)** to avoid duplicate work
3. If no issue exists, **create a new issue** describing:
   - What you want to add/fix
   - Why it's needed
   - How you plan to implement it

Wait for feedback before starting significant work to ensure your contribution aligns with the project's goals.

## 🔄 Development Workflow

### 1. Create a Branch

```bash
git checkout -b {issue}_your-feature-name
```

Use descriptive branch names:

- `123_add-unicode-normalization`
- `456_handle-empty-patterns`
- `789_improve-readme-examples`

### 2. Make Your Changes

- Write clear, concise code
- Follow the existing code style
- Add tests for new functionality
- Update documentation as needed

### 3. Run Tests

Ensure all tests pass:

```bash
npm test
```

A change to the transform should also keep its backtracking close to the native pattern's. This suite times both on inputs that backtrack catastrophically. It takes several seconds, so it runs separately, and CI runs it as its own job:

```bash
npm run test:backtracking
```

The unit tests run against `src/`, so they can't see what the build changes. CI also builds `lib/`, checks that every file parses as ES2015, and loads every entry point as a consumer would. Run it before opening a pull request:

```bash
npm run build && npm run ci:smoke-test-built-package
```

### 4. Run Linter and Type Check

Check code quality:

```bash
npm run lint
npm run typecheck
```

### 5. Commit Your Changes

Write clear, descriptive commit messages:

```bash
git add .
git commit -m "add support for unicode normalization"
```

### 6. Keep Your Branch Updated

Regularly sync with upstream:

```bash
git fetch upstream
git merge upstream/main
```

### 7. Push to Your Fork

```bash
git push origin {issue}_your-feature-name
```

## 📬 Submitting a Pull Request

1. **Push your branch** to your fork on GitHub
2. **Open a pull request** from your branch to `TomStrepsil/regex-partial-match:main`
3. **Fill out the PR template** with:
   - Issue number prefix (or `[NO ISSUE]`) in the title
   - Description of changes
   - Related issue number(s)
   - Testing performed
   - Breaking changes (if any)
4. **Wait for review** - maintainers will review your PR and may request changes

### Pull Request Guidelines

- **One concern per PR** - Keep PRs focused on a single feature or fix
  - ["scout rule"](https://biratkirat.medium.com/step-8-the-boy-scout-rule-robert-c-martin-uncle-bob-9ac839778385) fixes / refactors are acceptable, but should be fully described in the PR summary
- **Include tests** - All new functionality should have test coverage
- **Update documentation** - Add or update docs for changed functionality
- **Keep it small** - Smaller PRs are easier to review and merge
- **Be responsive** - Address review feedback promptly

## 🧪 Testing Guidelines

### Writing Tests

Tests are colocated next to the source code in `src/`: `foo.ts` gets `foo.test.ts` beside it, and a published entry point's folder (`partialMatchRegExp/`, `extend/`) gets `index.test.ts` beside its `index.ts`. Follow these patterns:

```typescript
import PartialMatchRegExp from "./partialMatchRegExp.ts";

describe("feature name", () => {
  it("should do something specific", () => {
    const partial = new PartialMatchRegExp(/pattern/);

    expect(partial.test("partial")).toBe(true);
  });
});
```

### Test Coverage

- Add tests for new features
- Add tests that reproduce bugs before fixing them
- Ensure edge cases are covered
- Run tests with `npm test`

## 🎨 Code Style

- TypeScript with strict mode
- Follow existing patterns in the codebase
- Use descriptive variable names
- Prefer code over comments
- Run `npm run lint` to check style

### Adding a `RegexFeature`

Append the tag to `REGEX_FEATURES` and give it the next bit in the `Feature` const enum, both in `src/partialMatchRegExp/regexFeatures.ts`, add it to the table in `src/partialMatchRegExp/regexFeatures.test.ts`, and record it during the walk with `featureMask |= Feature.yourTag`. The `RegexFeature` union and the `Set` handed to consumers are derived from the list; `Feature` is a const enum so the walker's bits compile to numbers, leaving the names out of bundles that never call `features()`. The test fails if a bit and its name disagree, and `tsc` fails if the list and the enum name different features.

Those bits live in a single 32-bit mask, so the list has room for 32 tags — 30 are used. A 33rd would silently alias the first (`1 << 32 === 1`), so `LengthUpToOneBitMask` fails the build before it can: past 32, the mask has to become a pair of numbers.

## 📚 Documentation

When adding new features:

1. **Update README.md** with examples and API documentation
2. **Update TypeScript types** for public APIs
3. **Include JSDoc comments** for exported functions

## 🆘 Getting Help

- **Questions?** Open a [discussion](https://github.com/TomStrepsil/regex-partial-match/discussions) or issue
- **Stuck?** Comment on your PR or issue for help
- **Found a bug?** Open an issue with reproduction steps

## 🏆 Recognition

All contributors will be recognised in the project. Your contributions are valued and appreciated!

## 📜 License

By contributing, you agree that your contributions will be licensed under the ISC License.
