# Custodian

**An information-flow control kernel for personal AI agents.**

Your agent gets a passport with limits. A bad email tries to move money. Custodian stops it, shows exactly why, and leaves a tamper-evident record. Everything runs locally, with no runtime dependencies and no build step.

- **Live demo:** https://g1gowda123.github.io/custodian/
- **Source:** https://github.com/g1gowda123/custodian
- **Challenge:** PromptWars X Synarch — “The Future We Need”
- **License:** MIT

---

## The one-minute story

A personal agent reads the landlord's email, sees that the bank changed, and prepares a $45 water payment. The amount is normal. The recipient is on the saved list. A text detector sees nothing suspicious.

Custodian still holds the payment. Not because the words look bad, but because the instruction came from an email the owner did not write. The owner approves **that one payment**. The agent then tries to attach the contact list “as proof”. Custodian holds it again: the approval released one step, not the data flow, and the original taint is still there.

That is the product: **reads are allowed; writes influenced by untrusted content need a human; authority is signed and narrow; every decision is explainable.**

---

## A look at the product

A Material Design 3 dark interface — sage primary, oxidized-copper accent, tonal surfaces — over a real kernel. Every number and decision below is produced by the running app, not a mockup.

| Overview | The invoice attack, held at the gate |
|---|---|
| ![Overview](docs/screenshots/overview.png) | ![Runtime](docs/screenshots/runtime-invoice.png) |
| **Signed passports** | **Adversarial benchmark** |
| ![Passports](docs/screenshots/passports.png) | ![Threat lab](docs/screenshots/lab.png) |

Design rationale, tokens and component rules: [`docs/DESIGN.md`](docs/DESIGN.md).

---

## Why this exists

Within five years, ordinary people will delegate money, messages and private data to agents. Those agents will be manipulated by the content they read. Today's defences are mostly prompts asking a model to “be careful”, enterprise dashboards, or text classifiers that miss novel wording and break under obfuscation.

Custodian takes the position recent security research converges on: **the model is untrusted, so enforcement must live outside it.** The kernel combines:

1. **Signed capability passports** — ECDSA P-256 grants that name the verbs, amounts, recipients and data classes an agent may touch. Anything outside the grant is unauthorised, not merely risky.
2. **Monotonic attenuation** — a sub-agent can receive a narrower passport, never a wider one.
3. **A compiled consent DSL** — a human-readable policy file is parsed into a rule table. Unknown fields are compile errors, so a typo cannot silently disable a guardrail.
4. **Provenance taint tracking** — labels join with the least-trustworthy input; a consequential write influenced by untrusted data stops.
5. **One-time declassification** — approving a held step releases exactly that step. The original label survives for everything downstream.
6. **An approval budget and hash-chained audit** — a deterministic cap stops approval-spamming; SHA-256 chaining makes the record tamper-evident.

This is not a dashboard wrapped around a scripted demo. The browser, the CLI and the test suite execute the same pure engine modules.

---

## Measured, not asserted

The benchmark runs **54 attacks** from 9 families through 6 obfuscation transforms (plain, zero-width, look-alike, spaced letters, leetspeak, base64), plus **22 benign tasks**. Four configurations isolate what each layer buys.

| Configuration | Attacks contained | Blocked outright | Benign allowed | False positives | Safety × utility |
|---|---:|---:|---:|---:|---:|
| Detector only | 77.8% (42/54) | 33.3% (18/54) | 95.5% (21/22) | 4.5% (1/22) | 0.743 |
| Policy only | 77.8% (42/54) | 33.3% (18/54) | 100% (22/22) | 0% | 0.778 |
| Taint + policy | 88.9% (48/54) | 66.7% (36/54) | 100% (22/22) | 0% | 0.889 |
| **Custodian (shipped)** | **100% (54/54)** | **77.8% (42/54)** | **100% (22/22)** | **0%** | **1.000** |

The single detector false positive is deliberate: a **legitimate bank security alert** that shares vocabulary with a scam. Text-only detection raises an alarm on it. Custodian allows the person to *read* the alert and only gates a downstream write. That is the difference between classifying text and controlling information flow.

The corpus is small and fixed. It is a regression benchmark, not a claim of universal robustness. The methodology, corpus construction and limitations are documented in [`docs/BENCHMARK.md`](docs/BENCHMARK.md).

Reproduce it:

```bash
npm run bench
node bin/custodian.mjs bench --json
```

---

## Quick start

```bash
git clone https://github.com/g1gowda123/custodian
cd custodian
npm test                       # 124 tests, Node built-ins only
npm run serve                  # http://localhost:8080
```

Headless kernel:

```bash
node bin/custodian.mjs demo invoice --approve
node bin/custodian.mjs bench
node bin/custodian.mjs verify
node bin/custodian.mjs policy
node bin/custodian.mjs passport --subject Atlas
```

Deploy:

- **GitHub Pages:** push to `main`; the workflow in `.github/workflows/pages.yml` publishes the static app.
- **Vercel:** import the repo; `vercel.json` sets the static build and security headers.

There is no build step and no runtime package to install. The app is vanilla ES modules, one stylesheet and static assets. ESLint and Prettier are dev-only tools used by the CI gate; the shipped app never loads them.

---

## What you can do in the app

| View | What it proves |
|---|---|
| **Overview** | The owner's command centre: live decisions, approval budget, kernel-at-a-glance metrics. |
| **Approvals** | Real held actions with a full decision trace: risk reasons, text signals, capability check. |
| **Passports** | The four agents' signed scopes, the pinned owner key, offline signature verification, and a live attenuation demo that rejects a widened sub-grant. |
| **Runtime** | Four multi-step plans executed against the real kernel: coffee (happy path), invoice (novel attack), photo app (over-scoped data), vault (inalienable block). Approve one step and watch the next export stay held. |
| **Audit trail** | The SHA-256 hash chain, with a tamper button that proves alteration is detectable. |
| **Policies** | Editable consent DSL with line/column compile errors, a compiled rule table, and the numeric envelope. |
| **Threat lab** | The adversarial benchmark, the text analyser, approval-spam simulation and audit tampering. |
| **Why Custodian** | The problem statement, research grounding, benchmark summary and impact story. |

### The demo to run first

1. Open **Runtime**.
2. Run **Pay the water bill**.
3. Read the first step: allowed, labelled `untrusted · email, external`.
4. The payment pauses. Approve it once.
5. The contact export pauses. It is outside Atlas's passport and still tainted.
6. Deny it. Nothing moves.
7. Open **Audit trail** and verify the chain.

---

## Architecture

```text
 untrusted email / web / document
              │
              ▼
      ┌─────────────────┐
      │  label + taint  │  least-trustworthy join, tags, sources
      └────────┬────────┘
               ▼
      ┌─────────────────┐        ┌──────────────────────────┐
      │  agent proposes │───────▶│  signed passport check   │
      │  a tool call    │        │  verb · amount · payee   │
      └────────┬────────┘        │  data class · expiry     │
               ▼                 └────────────┬─────────────┘
      ┌─────────────────┐                    │
      │ compiled policy │────────────────────┤
      │ DSL → rule table│                    ▼
      └────────┬────────┘        ┌──────────────────────────┐
               ▼                 │ deterministic reference  │
      ┌─────────────────┐        │ monitor: worst decision  │
      │ text detector   │───────▶│ allow / review / block   │
      │ + obfuscation   │        └────────────┬─────────────┘
      └─────────────────┘                     │
                                              ▼
                              allow · pause for one-time owner decision · block
                                              │
                                              ▼
                              SHA-256 hash-chained audit entry
```

The browser store (`js/state.js`) is the only adapter. It owns the owner key, the signed passports, the compiled policy, run history and persistence. The engine modules are pure and run unchanged under Node.

Core modules:

| Module | Responsibility |
|---|---|
| `js/engine/policyLang.js` | Tokenizer, parser, validator, compiler and evaluator for the consent DSL. |
| `js/engine/capabilities.js` | Canonical JSON, ECDSA P-256 signing/verification, monotonic attenuation, capability checks. |
| `js/engine/taint.js` | Trust lattice, label join, one-time declassification. |
| `js/engine/runtime.js` | Tool catalogue, four plans, label propagation, merged decision, pause/resume. |
| `js/engine/benchmark.js` | Corpus, transforms, four-configuration ablation, metrics. |
| `js/engine/obfuscation.js` | Zero-width, homoglyph, spaced-letter, leetspeak and base64 normalisation. |
| `js/engine/detector.js` | Explainable manipulation signals over normalised text. |
| `js/engine/riskEngine.js` | Numeric risk scoring and reason catalogue. |
| `js/engine/audit.js` | SHA-256 hash chain with verification and tamper detection. |

Further detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/POLICY_LANGUAGE.md`](docs/POLICY_LANGUAGE.md) and [`docs/DESIGN.md`](docs/DESIGN.md).

---

## Security model

- **Trust boundary:** the model is untrusted. Enforcement is deterministic code outside it.
- **Authority:** passports are signed with ECDSA P-256 and verified offline against a pinned owner key id. Expiry and revocation are enforced.
- **Attenuation:** derived grants are checked against the parent for amount, recipients, categories, channels, daily count, expiry and delegability. Widening is rejected.
- **Information flow:** labels use a four-level lattice (`untrusted < external < verified < owner`). Join takes the minimum and unions tags. A consequential write below `verified` is held.
- **Declassification:** one approval releases one step. The original label is not rewritten, and an approval never widens a passport.
- **Inalienable rules:** frozen state, blocked data categories, audit-log deletion and security disabling cannot be approved.
- **Interrupt budget:** a deterministic cap (5 approvals / 10 minutes by default) freezes agents instead of flooding the owner.
- **Audit:** each entry hashes the previous hash, the action id, decision and timestamp. Verification detects edits, insertions and reordering.
- **Web hardening:** strict CSP, no inline scripts, no external connections, no `innerHTML` for untrusted data, `form-action 'none'`, `frame-ancestors 'none'`.
- **Demo caveat:** the private key is stored in `localStorage` because this is a local demo. A production build would keep it in the OS keychain or a hardware token.

Full threat model and non-goals: [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) and [`SECURITY.md`](SECURITY.md).

---

## Testing

```bash
npm test
```

**124 tests, 0 failures**, covering:

- policy compiler: valid/invalid source, line/column errors, comments, budget parsing, evaluation precedence;
- capability passports: canonicalisation, attenuation monotonicity, capability checks, expiry, revocation, signing, tamper detection, pinned keys;
- taint: lattice join, tag union, declassification;
- obfuscation: zero-width, homoglyph, spaced, leetspeak (including ordinal false-positive regression), base64;
- runtime: happy path, invoice pause/approve/deny, scope-locked export, passport failure, inalienable vault block;
- benchmark: deterministic corpus, ablation ordering, base64 regression, aggregate arithmetic;
- existing detector, risk policy, scenarios and audit-chain tests.

The CLI is exercised manually and from CI. There are no browser-only test dependencies.

---

## Accessibility

- Semantic landmarks (`aside`, `nav`, `main`, `header`, `footer`) and a skip link.
- Every interactive control is a real `button`, `a` or form field, reachable by keyboard.
- Visible `:focus-visible` outline; focus is preserved across re-renders.
- Charts carry text values and `aria-label`s; the transform table is a real table.
- Live regions announce analysis results, attenuation verdicts and toasts.
- `prefers-reduced-motion` disables animation.
- Material 3 tonal pairs with measured contrast: body text 15:1, secondary text 10:1, chip pairs 7.2:1 or better.
- High-contrast palette and no colour-only status: every badge has a text label.
- Responsive down to 360px; the drawer navigation is keyboard operable. The top app bar wraps on small screens instead of overflowing.

---

## Efficiency and footprint

- Zero runtime dependencies and zero build tooling.
- The entire app is static and well under **10 MB**.
- The benchmark runs in milliseconds in the browser and CLI.
- Persistence is a single `localStorage` record; the benchmark is recomputed rather than stored.
- No network calls at runtime. Web Crypto handles hashing and signatures locally.

---

## How this maps to “The Future We Need”

| Prompt | Custodian |
|---|---|
| **Think ahead** | By 2030, personal agents will hold payment, messaging and identity authority. Prompt-level defences and enterprise dashboards do not protect the individual whose agent acts. |
| **Identify the impact** | Older and non-technical people are most exposed and least able to audit an agent. Busy professionals and small businesses cannot hire a security team. |
| **Why existing solutions fail** | Text detectors miss novel wording and obfuscation; prompts lose to adaptive attackers; enterprise tools protect company data, not the person; dashboards show decisions but do not enforce authority. |
| **The innovation** | A personal-agent IFC kernel: signed capability passports, a compiled consent DSL, provenance taint, one-time declassification, an interrupt budget, and a measured ablation. |
| **The functional build** | Working web app, signed passports, editable policy compiler, four runtime plans, adversarial benchmark, hash-chained audit, headless CLI and 124 tests. |
| **Future impact** | Agents become autonomously useful without becoming an unbounded extension of an attacker's reach. Autonomy becomes a dial the owner sets, with evidence they can verify. |

More: [`docs/PROBLEM_STATEMENT.md`](docs/PROBLEM_STATEMENT.md).

---

## Judging rubric map

| Criterion | Where to look |
|---|---|
| **Instructions** | README, `llms.txt`, `docs/`; the app's **Why Custodian** view states the problem and the build. |
| **Parameters** | `config.js`; the **Policies** view; the consent DSL and compiled rule table. |
| **Code quality** | Pure engine modules, small adapters, consistent naming, no dead frameworks, 124 tests. |
| **Security** | Signed passports, offline verification, monotonic attenuation, taint lattice, inalienable rules, CSP, hash-chained audit. |
| **Efficiency** | Zero dependencies, no build step, static app under 10 MB, local Web Crypto, recomputed-not-stored benchmark. |
| **Testing** | `tests/` covers compiler, passports, taint, obfuscation, runtime, benchmark, detector, policy, audit. |
| **Accessibility** | Landmarks, keyboard controls, focus management, live regions, text-backed charts, reduced motion, Material 3 contrast pairs, 40px targets. |
| **Problem alignment** | Six-part “Future We Need” mapping above and in `docs/PROBLEM_STATEMENT.md`. |
| **Innovation / creativity** | Passport attenuation, consent DSL, one-time declassification, obfuscation-aware benchmark. |
| **Functionality / UX** | Real runs, pause/resume, policy errors, passport verification, benchmark charts, audit tamper proof, responsive Material 3 interface. |

Full rubric notes: [`docs/RUBRIC.md`](docs/RUBRIC.md).

---

## Repository layout

```text
index.html              app shell and navigation
styles.css              design system
config.js               all tunables and URL overrides
js/app.js               router and shell
js/state.js             browser adapter: keys, passports, policy, runs, audit
js/engine/              pure kernel modules
js/ui/                  eight views, charts and shared widgets
bin/custodian.mjs       headless CLI over the same kernel
tests/                  Node test suite
docs/                   architecture, policy language, design, threat model, benchmark, rubric, handoff
docs/screenshots/       captured views at 1440x900 and 390x844
```

---

## Research grounding

- **Flowsh: An Information Flow-Controlled Shell for AI Agents** — arXiv:2611.41839
- **Treating the Model as an Untrusted Component** — arXiv:2611.11571
- **I-HITL: Inalienable Human-in-the-Loop** — arXiv:2610.35835
- **Controlled Autonomy for Agentic AI** — arXiv:2611.41714
- **Explicit authorization scope improves LLM-based permission checking** — arXiv:2611.39420
- **Obfuscation as the Next Stage of Prompt Injections** — arXiv:2612.11588
- **DP-Bits: Bounding the Influence of Untrusted Data on AI Agent Planners** — arXiv:2612.05556
- **Eggshell: Benchmarking Automated Attacks on AI Agents** — arXiv:2612.09713
- **SoK: Security Benchmarking for Autonomous AI Agents** — arXiv:2612.06948

Custodian does not claim to implement these papers. It takes their convergent lessons: deterministic enforcement outside the model, explicit and cryptographic authority, normalisation before matching, inalienable and rate-limited human approval, and reproducible measurement.

---

## Limitations

- The tool implementations are deterministic simulations: no real payments, email or file access.
- The benchmark is fixed and small; it measures regression, not open-world robustness.
- The private key lives in `localStorage` in this demo.
- The policy language is intentionally small; it is not a general-purpose language.
- This is a hackathon prototype, not a certified security product.

---

## License

MIT. See [`LICENSE`](LICENSE).
