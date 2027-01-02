---
name: validation
description: Use when checking changes, staging files, pushing commits, or deciding whether production is live.
---

# Validation

## Overview

Choose checks that prove the changed behavior without claiming more than they
prove.

## When to Use

Use before completion reports, commits, pushes, deployment checks, or live-status
claims.

## When NOT to Use

Do not run the full application suite for documentation-only changes.

## Core Process

1. Match checks to changed paths.
2. Run `git diff --check`.
3. Inspect `git status --short` and the diff; classify unrelated dirty files
   before staging.
4. For deletions, search manifest, import, timeline, and generated-data
   references before committing.
5. Stage explicit paths only.
6. For a feature-branch push, verify PR CI/preview for the feature SHA. For a
   production claim after squash merge, verify the deployment for the merged
   `upstream/main` SHA and smoke-test the affected route in Chromium.
7. For workflow edits, ensure dependency installation steps in credentialed workflows
   (`deploy.yml`, `preview.yml`, `update-content.yml`) use `npm ci` rather than
   `npm install` to guarantee byte-for-byte fidelity with `package-lock.json`.
8. For live-data cache updates, keep the cached file path list identical in order and content across `update-content.yml` (restore and save), `deploy.yml` (restore), and `preview.yml` (restore).
9. When modifying a Vue component under `src/components/`, check `src/tests/` for existing component unit tests and keep test assertions aligned with the runtime contract.
10. For CI concurrency changes, keep pull-request runs grouped by PR and non-PR runs unique; `scripts/tests/workflow-concurrency.test.ts` checks cancellation and group isolation. Assert the parsed YAML expressions directly instead of executing them as JavaScript.
11. For an ESLint or `@antfu/eslint-config` upgrade, move both packages in one
    change (each major of the config pins the ESLint major it accepts), and
    check that `npm run lint:fix` changed only layout: compare each touched
    file with all whitespace stripped against `HEAD`. Turn off a new rule
    whose auto-fix rewrites code (for example `e18e/prefer-object-has-own`,
    which needs a newer `lib` than `tsconfig.json` sets) instead of letting
    the reformat carry it. Lore bodies render Markdown heading markers as
    literal text, so a `markdown/heading-increment` fix changes what the
    audience reads; keep it to the marker itself. ESLint also checks
    `eslint.config.js` itself, so run `npm run lint` after the last edit to
    that file.
12. Renovate's npm pin (`constraints.npm` in `renovate.json`) must match the npm CI runs, which is the one bundled with Node (`node-version: '26'` → npm 11). With npm 12, Renovate's lock-file updates failed (#1009, `EALLOWREMOTE`). Renovate doesn't offer updates to the pin, so a Node major PR that brings a newer npm fails `scripts/tests/npm-constraint.test.ts` with the exact value to set. Fix it by raising `constraints.npm` in that same PR, not by editing or skipping the test.
13. For CI alert workflow edits, add a `scripts/tests/ci-alert-*.test.ts` vitest test that loads `.github/workflows/ci-alert.yml` and asserts on the step shell (or, for steps delegated to a SHA-pinned shared action such as `projectbluefin/actions/actions/find-alert-issue`, asserts the pinned `uses`, `with`, and `run === undefined`). When asserting literal GitHub Actions `${{ ... }}` strings in TypeScript workflow tests, escape them inside a backtick template literal (`` `\${{ ... }}` ``) rather than a single-quoted string so ESLint's `no-template-curly-in-string` rule does not fail `npm run lint`. For inline `run:` steps, run the actual jq filter from the workflow against fixtures rather than re-implementing the filter in JavaScript. `gh api` defaults to POST once any `-f` field is passed, so the unsupported `-G` shorthand aborts with "unknown shorthand flag: 'G'" before the request is sent — replace it with `--method GET`, and let the test assert both that `-G` is gone and that `--method GET` is present.
14. Renovate's org-inherited config (`projectbluefin/renovate-config`) enables `automerge` for digest, pin, patch and minor updates. This repository's policy is that only pin/pinDigest updates merge on their own, so the first `packageRules` entry in `renovate.json` sets `automerge: false` for major, minor, patch and digest, and the later pin rule re-enables it for pins. `scripts/tests/renovate-automerge-policy.test.ts` applies the rules in order and fails if a routine update would merge without a person. Do not remove the override: without it Renovate reports "Automerge: Enabled" on routine update PRs.
15. A page that loads a script from another host needs `integrity="sha384-<digest>"` and `crossorigin="anonymous"`, computed from a URL that names a published file (`@5.3.2/index.umd.js`, not the bare `@5.3.2`, which jsDelivr generates). Browsers silently ignore a value without the algorithm prefix. `scripts/tests/external-script-integrity.test.ts` checks every committed HTML page.

16. For a security override, run `npm ls ws katex` after `npm ci` to check
    both paths to `ws` through Happy DOM and Miniflare. A shared copy can
    replace a nested installation. Check the resolved versions against the
    advisories and run lint to exercise the Markdown parser that uses KaTeX.

Documentation-only check:

```bash
git diff --check
```

Application content or data checks:

```bash
npm run typecheck
npm run test:gate
npm run build
```

Image version live verification:

```bash
npm run check:image-sboms       # Manual, read-only; exits nonzero when any evidence is missing
npm run update:image-versions   # Regenerate; exits zero even with unavailable images
```

`check:image-sboms` verifies cosign signatures and SPDX referrer existence for
every registered image. It performs no documentation or source-tree fallbacks.
Missing evidence means the website does not display that product's versions.

The live smoke test runs in the release-paced `Update Live Data` workflow
(`.github/workflows/update-content.yml`) on `dakota-release` or
`server-release` repository dispatches or manual `workflow_dispatch`, not on a
timer. It verifies against
the live registry and files deduplicated issues. A registry or signature
regression may therefore wait until the next Dakota or Server release to be
reported;
run `check:image-sboms` between releases for a manual, read-only check. It
writes nothing and deploys nothing.

The modes have different success semantics:

| Command | Exit | Meaning | Outputs |
|---|---:|---|---|
| `update:image-versions` | `0` | Verification completed; missing publisher evidence is sanitized and recorded | Written atomically |
| `check:image-sboms` | `0` | No image is unavailable | Nothing written |
| `check:image-sboms` | `1` | At least one image is unavailable | Nothing written |
| either | `2` | Tooling/transport failure — verification could not run | Nothing written, nothing deployed |

Exit `2` is never a reason to re-run with the check disabled. A missing `oras`
or `cosign` binary, a timeout, a throttled registry, or malformed tool output
all block promotion on purpose: an outage must not be published as "this
product has no verified versions".

Full code checks:

```bash
npm run lint
npm run typecheck
npm run test:gate
npm run build
```

## Common Rationalizations

| Rationalization | Reality |
|---|---|
| "The build passed, so it works." | A build does not run route initialization. An eager `import.meta.glob()` manifest failure only appears in a browser. |
| "The suite is red anyway, so this failure is expected." | `test:gate` judges against a recorded baseline. Re-derive the count from `tests/known-failures.txt`; never decide safety from a bare `test:run`. |
| "The deploy is green, so my change is live." | Match the SHA. A green run for a different commit says nothing about yours. |
| "My change is missing from the browser, so the code is wrong." | Identify the process on the port first. A stale `vite preview` serves a frozen `dist/` and never hot-reloads. |
| "Nothing references this file, so it is dead code." | `WolvesComicReader.vue` serves non-Wolves albums too. A `/wolves/` smoke test will not notice their loss. |

## Red Flags

- Completion is based only on a local build.
- A different commit's deployment is cited.
- Unrelated generated changes are staged.
- A deletion is committed while a manifest still references the missing file.
- Only a build is checked for a route that eagerly loads runtime data.
- `git add .` or `git add -A` is used.
- More than one dev server is listening, or a `vite preview` is up during source
  work.
- A change is called missing from the browser before the serving process and its
  port were identified.
- `npm run test:run` output is used to decide whether a change is safe.
- `tests/known-failures.txt` is re-recorded in the same commit as the change that
  added the failures.
- Something is deleted as "dead code" without checking the non-Wolves
  experiences that share `WolvesComicReader.vue`.
- Workflows with deploy or repository write credentials use `npm install` instead
  of `npm ci`, risking unreviewed lockfile drift in credentialed jobs.

## Verification

For playlist dependency changes in website CI, check the live metadata audit's
skip condition and the workflow's remaining uses of `yt-dlp`. The audit is a
manual check and skips when `CI` is set, so the unit-test job does not need
`yt-dlp` to run the playlist tests.

```bash
git grep -n -e 'skipIf.*hasYtDlp' -e 'yt-dlp' -- .github/workflows/ci.yml src/tests/wolvesBackCatalogue.test.ts
```

Check the installed dependency paths with `npm ls ws katex`.

For locale-bundle inventory changes, keep every supported locale in
`SUPPORTED_LOCALES` in `src/tests/useLocale.test.ts`, rather than adding
branch-specific exceptions to the expected value. Re-derive the bundled
inventory with the focused check:

```bash
npx vitest run src/tests/useLocale.test.ts
```

After squash merge, verify the merged commit:

```bash
git fetch upstream main
sha=$(git rev-parse upstream/main)
gh run list --repo projectbluefin/website \
  --workflow "Deploy to GitHub Pages" --commit "$sha" --limit 1 \
  --json databaseId,headSha,status,conclusion,url
```

Production is complete only when the deploy run has the same merged SHA,
status `completed`, and conclusion `success`. For multi-entry builds, also smoke-test every path
listed in `../../reference/production-entrypoints.md`; adding an HTML entry alone
is insufficient unless the Vite Rollup input and directory redirect include it.
For runtime manifests, the browser smoke must assert both a non-empty rendered
body and zero `pageerror` events.

## References

Procedure lives here; the detail each area has already cost the repo lives in
these references. Load only the one the change needs.

| Reference | Covers |
|---|---|
| [`references/baseline-gate.md`](references/baseline-gate.md) | Why `test:gate` is the signal, `tests/known-failures.txt`, and re-recording rules. |
| [`references/wolves-show-validation.md`](references/wolves-show-validation.md) | Why a green suite proves nothing about the show, and Wolves timing validation. |
| [`references/component-tests.md`](references/component-tests.md) | Component test patterns and the traps that shipped past them. |
| [`references/dev-server-hygiene.md`](references/dev-server-hygiene.md) | "I don't see my change": ports, stale `vite preview`, HMR proof. |
| [`references/ci-signals.md`](references/ci-signals.md) | Cache keys as part of the cache path list, and red integration branches. |

- `../../reference/production-entrypoints.md`
- `../../architecture/runtime-data-flow.md`
