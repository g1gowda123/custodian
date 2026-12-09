# Judging rubric map

This file points each criterion to concrete evidence in the repository and the running app.

## Instructions

| Evidence | Location |
|---|---|
| One-minute story and demo path | `README.md` — “The one-minute story”, “The demo to run first” |
| Full problem-statement mapping | `docs/PROBLEM_STATEMENT.md`, **Why Custodian** view |
| Policy language reference | `docs/POLICY_LANGUAGE.md`, **Policies** view |
| Architecture and extension points | `docs/ARCHITECTURE.md` |
| Machine-readable summary | `llms.txt` |
| Deployment instructions | `README.md` — Quick start, `docs/HANDOFF.md` |

## Parameters

| Evidence | Location |
|---|---|
| All tunables in one place | `config.js` |
| URL overrides | `?autoApprove=100&blockThreshold=55&freeze=1` |
| Editable consent policy | **Policies → Consent policy compiler** |
| Compiled rule table | Same view; `describeRule` output |
| Budget parameters | `budget approvals 5 per 10 minutes;` in `DEFAULT_POLICY_SOURCE` |
| Passport scopes | `defaultPassportSpecs()` in `js/state.js`, **Passports** view |
| Benchmark configuration | `CONFIG_META` in `js/engine/benchmark.js` |

## Code quality

| Evidence | Location |
|---|---|
| Pure kernel modules with explicit options | `js/engine/*` |
| Small browser adapter, no framework | `js/state.js`, `js/app.js` |
| Consistent naming and comments explaining *why* | All engine modules |
| No dead code or second security implementation | CLI imports the same modules |
| Deterministic functions; `now` injected | `runPlan`, `evaluateAction`, `runBenchmark` |
| 124 tests, 0 failures | `tests/` |

## Security

| Evidence | Location |
|---|---|
| ECDSA P-256 signed passports | `js/engine/capabilities.js` |
| Canonical JSON for signatures | `canonicalize` |
| Offline verification and pinned key id | `verifyPassport` |
| Monotonic attenuation | `attenuate`, tested for amount, recipients, categories, expiry, delegability |
| Four-level taint lattice | `js/engine/taint.js` |
| Consequential write gate | `js/engine/runtime.js` |
| One-time declassification | `declassify`, `resumePlan` |
| Inalienable rules | `DEFAULT_POLICY_SOURCE` |
| Interrupt budget and freeze | `approvalBudgetStatus`, `checkBudget` |
| Hash-chained audit | `js/engine/audit.js` |
| Strict CSP, no inline scripts | `index.html` |
| Threat model, residual risks | `docs/THREAT_MODEL.md`, `SECURITY.md` |
| Security tests | `capabilities.test.js`, `runtime.test.js`, `audit.test.js` |

## Efficiency

| Evidence | Location |
|---|---|
| Zero runtime dependencies | `package.json` |
| No build step | Static ES modules |
| Under 10 MB | `du -sh .`; static assets only |
| Local Web Crypto | No network calls |
| Benchmark recomputed, not stored | `js/state.js` |
| Deterministic, small corpus | `js/engine/benchmark.js` |
| CLI available | `bin/custodian.mjs` |

## Testing

| Area | Test file |
|---|---|
| Policy compiler | `tests/policyLang.test.js` |
| Capability passports | `tests/capabilities.test.js` |
| Taint lattice | `tests/taint.test.js` |
| Obfuscation | `tests/obfuscation.test.js` |
| Runtime plans | `tests/runtime.test.js` |
| Benchmark | `tests/benchmark.test.js` |
| Detector | `tests/detector.test.js` |
| Numeric policy | `tests/policy.test.js` |
| Scenarios | `tests/scenarios.test.js` |
| Audit chain | `tests/audit.test.js` |

Run: `npm test`.

## Accessibility

| Evidence | Location |
|---|---|
| Semantic landmarks and skip link | `index.html` |
| Keyboard-operable controls | All interactive elements are `button`/`a`/form fields |
| Visible focus and focus preservation | `styles.css` `:focus-visible`, `js/app.js` focus restore |
| Live regions | toasts, analyser output, attenuation output |
| Text-backed charts | `js/ui/charts.js` (`role="img"`, `aria-label`, printed values) |
| Real data table | `transformTable` |
| Reduced motion | `styles.css` `@media (prefers-reduced-motion: reduce)` |
| High-contrast palette and no colour-only status | Material 3 tonal pairs in `styles.css`; `docs/DESIGN.md` |
| Responsive layout | `styles.css` breakpoints; drawer nav; wrapping top app bar |
| Touch targets and focus rings | 40px primary actions; 3px `:focus-visible` ring |

## Problem statement alignment

| Prompt | Evidence |
|---|---|
| Think ahead | `docs/PROBLEM_STATEMENT.md` §1 |
| Identify the impact | §2 |
| Why existing solutions fail | §3, **Why Custodian** view |
| Innovation | §4, passport/attenuation/compiler/taint/benchmark |
| Functional build | §5, the running app and CLI |
| Future impact | §6 |

## Jury criteria

| Criterion | Evidence |
|---|---|
| **Innovation** | Information-flow kernel for personal agents; signed attenuable passports; compiled consent DSL; one-time declassification; obfuscation-aware benchmark. |
| **Creativity** | The invoice story; “reads are fine, writes are not”; one approval does not release the next step; live widening rejection. |
| **Problem-solving** | Directly addresses semantic attacks that text detectors miss and approval fatigue that dashboards invite. |
| **Functionality** | Real policy compiler, passport verification, four runtime plans with pause/resume, benchmark charts, audit tamper proof, CLI. |
| **User experience** | Plain-language labels, decision traces, risk meters, guided demo path, no setup, local-first. |
| **Overall execution** | 124 tests, docs for every subsystem, deployment config, zero dependencies, consistent visual design. |

## What to click in a 3-minute review

1. **Overview** — see the kernel-at-a-glance strip.
2. **Runtime → Pay the water bill → Run plan** — read step 1, approve step 3, see step 4 stay held.
3. **Passports → Try to widen it to $5,000** — see monotonic attenuation reject it.
4. **Policies → break a field → Compile & apply** — see a line/column error and the last good policy remain active.
5. **Threat lab → Adversarial benchmark** — see the ablation and the honest detector false positive.
6. **Audit trail → Verify → Tamper** — see the chain detect alteration.
