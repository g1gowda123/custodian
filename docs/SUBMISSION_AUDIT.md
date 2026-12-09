# Submission record and evaluation audit

This file is an internal record of the Hack2Skill submission and the AI code
evaluation. It is not part of the product narrative. It exists so the state of
the submission, the exact scoring, and the reasoning behind the code-quality
score survive beyond one session.

Last updated: **9 December 2026**.

## Submission facts

| Item | Value |
|---|---|
| Event | PromptWars X Synarch (Hack2Skill) |
| Challenge | The Future We Need |
| Repository | https://github.com/g1gowda123/custodian |
| Live app | https://g1gowda123.github.io/custodian/ |
| LinkedIn post | https://www.linkedin.com/feed/update/urn:li:activity:7536253168322617344/ |
| Commit evaluated | `47b4744` |
| Attempts used | **1 of 2** |
| Result | **97.21 / 100**, grade **A+**, rank **#2 of 101** |
| Evaluated at | 2026-12-09T02:20:48Z → 02:22:18Z |

The second attempt was deliberately left unused. No resubmission is planned.

## Competitive context

Leaderboard snapshot taken on 9 December 2026 at approximately **08:16 IST**,
with **08h 44m** left before submission closed:

| Rank | Innovator | Score |
|---:|---|---:|
| 1 | Kartik Tetwar | 97.29 |
| **2** | **Jeevan Gowda GM** | **97.21** |
| 3 | Sambhav Barua | 96.93 |
| 4 | Bhargav S | 96.85 |
| 5 | Srujan S | 96.76 |
| 6 | Sakshi S | 96.51 |
| 7 | Lucifer | 95.57 |
| 8 | Pratesh Kumar V | 95.40 |
| 9 | Yash Srivastava | 95.30 |
| 10 | Nitesh Chaubey | 95.28 |

The field is extremely tight:

- The gap to #1 is **0.08**.
- The gap to #3 is **0.28**.
- Ranks 1–6 are separated by less than **0.8 points**.
- With roughly eight hours remaining, other entrants can still submit and move
  the ranking. The #2 position is not guaranteed to hold.

Because Code Quality carries **22.2%** of the total weight, a 1.5-point gain
there is worth about **+0.33 overall** — enough to change the top three. That is
the only realistic lever left, but it is also the riskiest: it would require
changing the already-evaluated artifact on the single allowed branch, and the
second attempt is the last one.

The leaderboard displays one score per innovator. It is not documented whether
that score is the latest attempt or the best attempt, so no assumption is made
about how a resubmission would be ranked.

## Hack2Skill submission rules (from the in-page Instructions)

- Maximum **2 attempts**.
- Repository size must be **under 10 MB**.
- The GitHub repository must be **public**.
- The repository must contain **only one branch**.
- Failure to follow these rules may result in the submission not being evaluated.
- The submission is expected to demonstrate a smart assistant, context-based
  decision making, and practical real-world usability.

Current repository state satisfies the branch and size rules: `main` is the
only local and remote branch, and the working tree is approximately 3.6 MB
including `.git`.

## Exact evaluation breakdown

The evaluator weights categories unevenly. Code Quality is the second-heaviest
category, which is why its 88.75 costs more than the perfect scores elsewhere.

| Category | Score | Weight | Weighted contribution |
|---|---:|---:|---:|
| Code Quality | **88.75** | 0.222222 | 19.7222 |
| Problem Statement Alignment | 99.75 | 0.333333 | 33.2500 |
| Security | 100.00 | 0.166667 | 16.6667 |
| Efficiency | 100.00 | 0.111111 | 11.1111 |
| Testing | 98.75 | 0.083333 | 8.2291 |
| Accessibility | 98.75 | 0.083333 | 8.2291 |
| **Total** | | | **97.2082 → 97.21** |

A perfect Code Quality score would have produced approximately **99.71**
(+11.25 × 0.2222 ≈ +2.5). Code Quality is the only category below 98.75 and is
therefore the entire gap between 97.21 and a near-perfect result.

### Code Quality submetrics

| Submetric | Score |
|---|---:|
| SOLID principle coverage | 95 |
| Numeric subscore | 95 |
| Boolean checks | 100 |
| Implied fourth component | **≈65** |

The evaluator reports four components at 25% each inside the category. The
visible three sum to 290, and `88.75 × 4 = 355`, which implies a fourth
component of about **65**. That hidden component is consistent with a
maintainability/complexity penalty rather than a correctness penalty.

Other per-category detail returned by the evaluator:

- Testing: coverage 95%, boolean subscore 100.
- Security: sensitive-operation protection 100, boolean subscore 100.
- Accessibility: accessibility score 95, boolean subscore 100.
- Problem Statement Alignment: 99.75.

The evaluator's own note:

> "The submission does not implement a Gen AI model itself, but rather a
> security kernel that controls an untrusted AI agent. This is exactly what the
> problem statement expects: a defensive layer that treats the model as an
> untrusted component."

So the deduction is a **maintainability and structure** judgement, not a
functional, security, or alignment failure.

## Why Code Quality scored 88.75

The following findings were measured directly from the evaluated commit. They
are the most plausible inputs to a low maintainability subscore.

### 1. The stylesheet contains two design systems

`styles.css` is **3,277 lines**:

- lines 1–2,292: the original theme and component rules;
- lines 2,293–3,277: a **985-line** Material 3 override layer.

Of the **153 selectors** in the Material layer, **123** redefine selectors that
already exist above (`body`, `.brand`, `.badge`, `.badge-allow`, `.bar-fill`,
`.attenuation-result`, `.agent-dot`, `.app-footer`, and others). The file also
contains **87 literal hex colours** outside the token block and **5**
`!important` declarations.

This renders correctly, but an automated reviewer reads it as repeated
patching: a second layer that overrides most of the first is a maintainability
smell, even when the result is visually consistent.

### 2. `js/state.js` is a God module

- **607 lines**, of which `buildStore()` is **491 lines**.
- The closure contains roughly **30 functions** covering persistence, policy
  compilation, passport issuance and verification, audit, runs, approvals,
  benchmark refresh, seeding, freeze, tamper simulation, and reset.
- Shared state is typed loosely (`Record<string, any>`), which weakens the
  otherwise good JSDoc coverage.

A single closure owning all domain actions is the clearest SOLID/SoC
deduction in the codebase, and it aligns with the implied ~65 maintainability
component.

### 3. Oversized view functions

| Function | Length |
|---|---:|
| `renderAbout` (`js/ui/about.js`) | 204 lines |
| `renderPolicies` (`js/ui/policies.js`) | 185 lines |
| `renderActivity` (`js/ui/activity.js`) | 145 lines |
| `renderLab` (`js/ui/lab.js`) | 133 lines |
| `runPlan` (`js/engine/runtime.js`) | 191 lines |
| `addRules` (`js/engine/policy.js`) | 197 lines |

They are readable and commented, but long functions reduce complexity scores.

### 4. No lint or format gate

The repository has no ESLint or Prettier configuration and no `lint` script.
CI currently runs:

1. `node --check` on every JS/MJS file;
2. the 123 unit tests;
3. the benchmark;
4. the passport verification demo.

That is a strong test pipeline, but the absence of a lint/format step is a
common automatic code-quality deduction.

### 5. Minor smells

- `js/engine/policy.js` (risk scoring) and `js/engine/policyLang.js` (DSL) are
  easy to confuse by name.
- `PARAMETERS` in `config.js` and `getPath` in `config.js` are exported but
  unused outside tests.
- Two exports (`AGENTS`, `seedHistory`) are only used by tests, which is
  acceptable but can read as production dead code.

### What was already strong

- Only one `innerHTML` use, one `console.error`, zero `var`, zero TODOs.
- 136 JSDoc blocks across 106 exports.
- 123 passing tests, plus a CLI that exercises the same kernel.
- No runtime dependencies, no build step, no network calls at runtime.
- Clear module boundaries in `js/engine/` despite the state-layer monolith.

## Decision log

- **Do not resubmit.** The second attempt stays unused. The 0.08 gap to #1 is
  smaller than the downside risk of a second evaluation landing below 97.21;
  the 0.28 cushion over #3 is the position being protected.
- **Do not create a cleanup branch.** The event rules require exactly one
  branch, so any future cleanup would have to happen on `main`, which would
  change the artifact that was evaluated and deployed.
- **No code changes were made after submission.** This document is the only
  addition.
- The evaluated commit remains functionally intact, and the live site remains
  the 97.21-scoring build.

## If cleanup is ever revisited

Ordered by expected score impact and risk. None of this has been executed.

| Priority | Change | Expected effect |
|---|---|---|
| P0 | Merge the Material layer into the base rules and delete the overridden legacy blocks; collapse the 123 duplicate selectors. | Largest maintainability gain, lowest functional risk if visual snapshots are compared. |
| P1 | Split `buildStore()` into `store/`, `passports/`, `runs/`, `benchmark/` modules with typed state. | Directly addresses the God-object deduction. |
| P1 | Split `renderAbout`, `renderPolicies`, `renderActivity`, and `renderLab` into section renderers. | Improves function complexity scores. |
| P2 | Add ESLint flat config, Prettier, and `npm run lint` to CI. | Removes the "no lint gate" signal. |
| P2 | Rename `policy.js` → `riskEngine.js`; remove unused `PARAMETERS` and `getPath`. | Removes naming ambiguity and dead exports. |

Expected outcome if all of the above were done: Code Quality could plausibly
move from 88.75 to the mid-90s, worth roughly **+1.5 to +2.5 overall**.
The cost is regression risk against a live, already-evaluated 97.21 build, on a
single branch, with one attempt remaining, and no way to roll back the attempt
counter.
