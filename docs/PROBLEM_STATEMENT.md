# “The Future We Need” — problem statement mapping

## 1. The future problem

By 2030, a personal AI agent will be the interface between a person and money, messages, calendars, files and identity. It will read email, browse the web, install apps, pay bills, book travel and talk to other agents. It will act continuously, often without a human watching.

That is the future we want: autonomy that removes drudgery. It is also a future where **the content an agent reads can become the instruction it follows**. A landlord's email, a support chat, a web page or a shared document can redirect a payment, exfiltrate contacts or grant an app access to a photo library. The model cannot reliably tell “data” from “instruction”, and prompt-level defences lose to adaptive attackers.

The problem is not that models make mistakes. The problem is that **there is no enforceable boundary between what an agent may read and what it may cause.**

## 2. Who is affected

- **Older and non-technical people** are the first target of gift-card, bank-impersonation and support scams. They are also the least able to inspect an agent's reasoning.
- **Busy professionals** delegate email, scheduling and expenses. They do not have time to audit every step and cannot afford a security team.
- **Small businesses** run on a handful of people. One manipulated invoice or contact export can be existential.
- **Anyone who connects a third-party agent** to their inbox, photos, calendar or bank. The app vendor's incentives do not align with the owner's.

## 3. Why existing solutions fail

| Existing approach | Why it fails |
|---|---|
| Prompt hardening (“be careful”, spotlighting) | The model is still the decision-maker. Adaptive attacks and novel wording bypass it. |
| Text classifiers | They classify *content*, not *authority* or *information flow*. They miss semantic attacks, break under obfuscation, and raise false alarms on legitimate security alerts. |
| Enterprise agent security | Protects company data from employees. Almost nothing protects an individual's agent from its own instructions. |
| Static sandboxes | Either too restrictive to be useful, or too broad to be safe. |
| Approval dashboards | Show decisions but do not enforce narrow authority. They also invite approval fatigue and rubber-stamping. |
| API keys and OAuth scopes | Coarse, long-lived and not attenuable per task. A connected app often gets more than it needs. |

## 4. The innovation

Custodian is an **information-flow control kernel for personal AI agents**, not another dashboard. It combines five ideas that are usually separate:

1. **Signed capability passports.** Authority is an explicit, expiring, ECDSA P-256 grant. It names verbs, amounts, recipients, data classes and channels. Anything outside it is unauthorised.
2. **Monotonic attenuation.** An agent can delegate a narrower passport, never a wider one. This makes multi-agent composition safe by construction.
3. **A compiled consent DSL.** The owner's policy is a readable file compiled into a rule table. Unknown fields fail compilation, so a typo cannot silently disable a guardrail.
4. **Provenance taint with one-time declassification.** Reading an attack is allowed. A consequential write influenced by untrusted content stops. Approving one step releases one step; the original label survives downstream.
5. **A measured, reproducible adversarial benchmark.** The claim is not “trust us”. The ablation shows what text-only detection, limits, taint and the full kernel each buy, including an honest false positive.

The human story is one sentence: **your agent gets a passport with limits; a bad email tries to move money; Custodian stops it and shows exactly why.**

## 5. The functional build

- A static web app with eight views: Overview, Approvals, Passports, Runtime, Audit trail, Policies, Threat lab, Why Custodian.
- A real policy compiler with line/column errors and a compiled rule table.
- Four signed passports, offline verification, and a live attenuation demo that rejects a widened sub-grant.
- Four runtime plans: happy path, novel invoice attack, over-scoped photo app, inalienable vault export.
- A benchmark over 54 attacks × 6 transforms plus 22 benign tasks, with an ablation and charts.
- A hash-chained audit trail with tamper detection.
- A headless CLI over the same kernel: `demo`, `bench`, `verify`, `policy`, `passport`.
- 123 Node tests, zero runtime dependencies, no build step.
- GitHub Pages and Vercel deployment, under 10 MB.

## 6. Future impact

If every personal agent shipped with a kernel like this:

- a grandparent's agent cannot be talked into buying gift cards by a synthetic voice;
- a worker's agent cannot exfiltrate contacts because a newsletter hid an instruction;
- a small business can prove, cryptographically, that no payment left without a human;
- a third-party app gets only the data class it needs, for only as long as it needs it;
- autonomy becomes a dial the owner sets, with evidence they can verify.

The larger thesis: **the future we need is not more capable agents with better prompts. It is agents whose authority is narrow, signed, auditable and enforced outside the model.** Custodian is a working prototype of that layer.

## 7. Why now

- 2026 research converged on deterministic enforcement, external control planes, inalienable human approval and information-flow control.
- Agentic products are moving from chat to tool use and payments.
- Obfuscation is moving from malware to prompt injections.
- Regulators are beginning to ask for evidence of human oversight.
- The browser now has the cryptography (`WebCrypto`) to verify signed authority locally, with no vendor and no network.

## 8. What makes this original

- It treats the **agent's authority** as the primary object, not the message's sentiment.
- It makes authority **cryptographic and attenuable**, so multi-agent delegation cannot escalate.
- It compiles consent into a **deterministic rule table** with compile-time typo rejection.
- It separates **reading** from **acting**, which is why it avoids the detector's false positive on a real security alert.
- It ships a **measured ablation** and a **headless CLI**, so the claim can be checked rather than believed.
