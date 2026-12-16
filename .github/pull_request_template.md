# Issue

resolves #_ISSUE_ID_

## Details

_Brief summary of PR purpose and code changes._

## Semantic Version Impact

_Select ONE checkbox to indicate the semver impact of this change. Learn more at https://semver.org/. If multiple are selected, **MAJOR** takes precedence over **MINOR**, which takes precedence over **PATCH**. Leave all unchecked (or remove this section entirely) if the published package (`lib/`, `README.md`, `LICENSE` or the consumer-facing fields of `package.json`) is unchanged; CI checks this._

- [ ] **PATCH** - Bug fixes and minor changes (backwards compatible)
- [ ] **MINOR** - New features (backwards compatible)
- [ ] **MAJOR** - Breaking changes (not backwards compatible)

## Scout rule

_Any [code cleaning](https://biratkirat.medium.com/step-8-the-boy-scout-rule-robert-c-martin-uncle-bob-9ac839778385) performed, unrelated to the issue (optional)._

## CheckList

- [ ] PR starts with [_ISSUE_ID_]
- [ ] I have added an entry to the `[Unreleased]` section in `docs/CHANGELOG.md`, if the published package will change
- [ ] I have performed a self-review of my own code
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes
- [ ] `npm run lint`, `npm run typecheck`, `npm run test:backtracking` and `npm run build && npm run ci:smoke-test-built-package` pass locally
