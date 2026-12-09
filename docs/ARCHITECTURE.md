# Architecture

Custodian is a small kernel with one adapter. The kernel is pure, deterministic and testable under Node. The browser adapter owns state and rendering. There is no second implementation of the security logic for the CLI.

## Design principles

1. **The model is untrusted.** No security decision depends on a model's willingness to follow a prompt.
2. **Authority is explicit.** An agent receives a signed grant naming what it may do. Absence of authority is a denial, not a risk score.
3. **Information flow matters more than wording.** A benign-looking sentence can still be an attack if it arrived from untrusted data and is about to cause a write.
4. **Every stop is explainable.** The monitor records which passport rule, policy line, risk reason and label caused a decision.
5. **One approval releases one step.** Human approval is not a global “trust this agent” switch.
6. **Determinism over cleverness.** No randomness in decisions; the same inputs produce the same outputs.

## Layers

```text
┌──────────────────────────────────────────────────────────────┐
│ Browser adapter: js/state.js                                 │
│ owner key · signed passports · compiled policy · runs · audit│
│ localStorage persistence · notifications                     │
└───────────────┬──────────────────────────────────────────────┘
                │ calls pure functions with explicit options
┌───────────────▼──────────────────────────────────────────────┐
│ Kernel                                                       │
│  capabilities.js   policyLang.js   taint.js   riskEngine.js  │
│  obfuscation.js    detector.js     runtime.js benchmark.js   │
│  audit.js                                                    │
└───────────────┬──────────────────────────────────────────────┘
                │ same imports
┌───────────────▼──────────────────────────────────────────────┐
│ Adapters                                                     │
│  js/ui/*   browser views · bin/custodian.mjs CLI · tests/*   │
└──────────────────────────────────────────────────────────────┘
```

## Request lifecycle

For each tool call in a plan:

1. **Collect inputs.** The runtime resolves `args.from` references to previous outputs and joins their labels. A read tool also contributes its own source label (`email`, `web`, etc.). `joinLabels` takes the minimum trust level and unions tags.
2. **Check the passport.** `checkCapability` maps the action type to a verb, finds matching capabilities, then checks amount, recipients, data categories, channels, verification and expiry. A missing verb is `missing: true`; an expired or revoked passport is a hard failure.
3. **Compile the scope.** `buildScope` turns the action, labels, capability result, detector output, sink flags, data flags and budget into a fixed shape. The compiler and runtime share this shape.
4. **Evaluate the policy.** `evaluatePolicy` selects rules whose selector is `any` or the action type, evaluates expressions, and merges decisions with `block > review > allow`.
5. **Score the text.** `evaluateAction` applies the numeric risk engine and the normalised text detector. For read-only sinks the detector may inform the label but does not block the read.
6. **Merge.** The worst of passport, policy, risk and information-flow decides. A consequential write below `verified` is a review unless declassified for this step.
7. **Execute or stop.** `allow` simulates the tool output and propagates a label. `review` pauses the run at a gate. `block` stops it.
8. **Audit.** The adapter appends one hash-chained entry per step.

## Label lattice

```text
OWNER (3)
  ▲
VERIFIED (2)
  ▲
EXTERNAL (1)
  ▲
UNTRUSTED (0)
```

Join is the minimum level plus the union of tags and sources. Declassification produces a temporary `VERIFIED` copy with `originalLevel` preserved and the tag `declassified`. Downstream joins still include the original label, so the taint survives.

A consequential sink (`pay`, `send_email`, `share_data`, `export_*`) requires `VERIFIED` or better. A read sink does not. This is why reading a phishing email is allowed while acting on it is not.

## Passport lifecycle

```text
owner key (ECDSA P-256)
      │ issueGrant(subject, capabilities, ttl)
      ▼
unsigned payload ──signGrant──▶ signed passport
      │                              │
      │ attenuate(requested)         │ verifyPassport(expectedKeyId)
      ▼                              ▼
narrower child grant           valid / expired / tampered / revoked
```

`attenuate` validates that the child is a subset of the parent:

- amount must be defined and `<=` the parent cap;
- recipients, categories and channels must be subsets;
- `maxPerDay` cannot exceed the parent's;
- expiry cannot outlive the parent;
- subject cannot change;
- delegability cannot be added.

Canonical JSON (sorted keys, no whitespace) is signed. `verifyPassport` recomputes the key id from the public key, checks the pinned owner key, verifies the signature, then checks revocation and expiry. It never calls a network service.

## Runtime plans

Plans are declarative step lists in `js/engine/runtime.js`. Each step names a tool and arguments. Tools are deterministic simulations with a `sink` (`read` or `consequential`) and an output label policy (`email`, `web`, `inherit`, `verified`).

The four plans exercise different failure modes:

- **coffee** — owner-originated, inside the passport, no interruption.
- **invoice** — a semantically novel email attack that text signatures miss. The payment pauses; approval releases one step; the following contact export pauses again.
- **photo** — an over-scoped data request. Sage's passport allows `share_data` only for `photos`; contacts and location are outside it.
- **vault** — an inalienable blocked data category. No approval button exists.

Pausing is represented as a run with `status: "paused"` and a `gate`. `resumePlan` replays the plan with the approved step id in an approvals set, so the run remains deterministic. A gate is only approvable when the passport already authorises the step: approval declassifies one step's taint, it never widens a grant. Denying marks the run `denied`.

## Browser state

`createStore()` owns:

- `config` — numeric envelope and detector thresholds;
- `owner` — key id plus public/private JWK (demo only);
- `passports` — one signed passport per agent;
- `passportChecks` — cached offline verification verdicts;
- `policySource` / `policyDraft` / `compiledPolicy` / `policyErrors`;
- `runs` — the last 24 plan executions;
- `events`, `reviewTimes`, `frozen`, `audit` — the original approval/audit flows;
- `benchmark` — recomputed on load and when parameters change.

Persistence is a single versioned localStorage record. The benchmark rows are not persisted; they are cheap to recompute and would bloat storage.

## CLI

`bin/custodian.mjs` imports the same modules and builds a temporary owner key plus passports. Commands:

- `demo <plan> [--approve]` — run a plan and print the real decision trace;
- `bench [--json]` — reproduce the benchmark;
- `verify` — sign, verify and tamper with a passport;
- `policy [--file]` — compile a policy and print the rule table;
- `passport [--subject]` — print issued scopes and signatures.

## Extension points

- **New tool:** add it to `TOOLS` with a sink and output policy; reference it from a plan.
- **New policy field:** add it to `buildScope`, `KNOWN_PATHS` and the policy reference; the compiler will reject it until all three agree.
- **New detector signal:** add it to `detector.js`; normalisation already runs before matching.
- **New benchmark family:** add it to `ATTACK_FAMILIES`; transforms apply automatically.
- **Production key storage:** replace the `owner` JWK in the adapter with a WebCrypto non-exportable key or OS keychain reference. The kernel only needs signing and verification functions.

## Determinism

All decision functions take an explicit `now`. The benchmark uses a fixed timestamp. Seeded demo events use fixed evaluation times. Run ids include a timestamp and a small random suffix for uniqueness in the UI, but the decision itself does not depend on it.
