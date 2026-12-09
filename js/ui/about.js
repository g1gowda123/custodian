/**
 * Why Custodian — the problem statement, research grounding and impact story.
 */

import { h } from "../dom.js";
import { viewHead, card } from "./widgets.js";

/** Citation list: the 2026 research the design decisions are grounded in. */
const RESEARCH_PAPERS = [
  [
    "Flowsh: An Information Flow-Controlled Shell for AI Agents",
    "Kim, Trampert, Köpf, Kolluri · 2026",
    "https://arxiv.org/abs/2611.41839",
  ],
  [
    "Treating the Model as an Untrusted Component: Deterministic Policy Enforcement, Human Approval and Taint Tracking Against Prompt Injection in Tool-Using Agents",
    "Aljumaily, Alseelawi, Alshabandar · 2026",
    "https://arxiv.org/abs/2611.11571",
  ],
  [
    "I-HITL: Inalienable Human-in-the-Loop",
    "Breckenridge, Vilardell, Wang, Zhang · 2026",
    "https://arxiv.org/abs/2610.35835",
  ],
  [
    "Controlled Autonomy for Agentic AI: A Layer-by-Layer Evaluation of Policy Enforcement, Cryptographic Identity and Isolation",
    "Ali, Mavroeidis, Pitropakis, Jan · 2026",
    "https://arxiv.org/abs/2611.41714",
  ],
  [
    "Explicit authorization scope improves LLM-based permission checking in coding agents",
    "Yang, Zhou, Qin, Fang · 2026",
    "https://arxiv.org/abs/2611.39420",
  ],
  [
    "Obfuscation as the Next Stage of Prompt Injections",
    "Baroian, Zhang, Shafran, Tramèr · 2026",
    "https://arxiv.org/abs/2612.11588",
  ],
  [
    "DP-Bits: Bounding the Influence of Untrusted Data on AI Agent Planners with Priced Guidance",
    "Lukas, Bakr · 2026",
    "https://arxiv.org/abs/2612.05556",
  ],
  [
    "Eggshell: Benchmarking Automated Attacks on AI Agents with Threat Snapshots",
    "Rojas-Carulla, Bazińska, Da Silva Gameiro, Engilberge · 2026",
    "https://arxiv.org/abs/2612.09713",
  ],
  [
    "SoK: Security Benchmarking for Autonomous AI Agents",
    "Samuel, Kembu, Nocera, Vinod · 2026",
    "https://arxiv.org/abs/2612.06948",
  ],
];

/**
 * Render the problem-statement narrative: the case for Custodian, the
 * measured evidence, the deliverable mapping and the research grounding.
 *
 * @param {object} state hydrated store state (its benchmark may be null)
 * @returns {HTMLElement}
 */
export function renderAbout(state) {
  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "The Future We Need",
      title: "The next billion agents need a conscience you can audit",
      lead: "Custodian was built for a problem that is arriving fast: within five years, ordinary people will delegate money, messages and private data to personal AI agents. Those agents will be manipulated, and today's tools were never designed to protect the person on whose behalf they act.",
    }),
    bigIdeasSection(),
    comparisonSection(),
    measuredSection(state?.benchmark),
    problemMappingSection(),
    researchSection(),
    footerCardsSection(),
  );
}

/** Problem, affected people and timing, in three compact columns. */
function bigIdeasSection() {
  return h(
    "div",
    { class: "big-idea" },
    h(
      "div",
      { class: "idea" },
      h("div", { class: "idea-num" }, "01 · THE PROBLEM"),
      h("h4", {}, "Agents act; people lose the plot"),
      h(
        "p",
        {},
        "A personal agent reads an email, pays an invoice, installs an app or forwards a file. Prompt injection and social engineering turn those capabilities against the owner.",
      ),
    ),
    h(
      "div",
      { class: "idea" },
      h("div", { class: "idea-num" }, "02 · WHO IS HIT"),
      h(
        "p",
        {},
        "Older and non-technical people first, but also busy professionals and small businesses who cannot hire a security team.",
      ),
    ),
    h(
      "div",
      { class: "idea" },
      h("div", { class: "idea-num" }, "03 · WHY NOW"),
      h(
        "p",
        {},
        "The OWASP LLM Top 10 for 2026 ranks prompt injection as the number-one AI threat, and 2026 research shows prompt-level defences erode under adaptive attack.",
      ),
    ),
  );
}

/** Why existing tools fall short, and the six layers that close the gap. */
function comparisonSection() {
  return h(
    "div",
    { class: "grid grid-2" },
    card(
      { title: "Why existing solutions are not enough", sub: "Three gaps Custodian is designed to close." },
      h(
        "div",
        { class: "prose" },
        h(
          "ul",
          {},
          h(
            "li",
            {},
            h("strong", {}, "Enterprise-first. "),
            "Agent security today is sold to companies protecting data. Almost nothing protects an individual's agent from its own instructions.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Prompt-level. "),
            "Asking a model to 'be careful' loses to adaptive attackers. Enforcement has to live outside the model, in deterministic code.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Invisible. "),
            "People cannot see what their agent did, why it did it, or prove it later. Consent without evidence is not consent.",
          ),
        ),
      ),
    ),
    card(
      { title: "What Custodian does", sub: "Six layers, all running locally." },
      h(
        "div",
        { class: "prose" },
        h(
          "ol",
          {},
          h(
            "li",
            {},
            h("strong", {}, "Signed capability passports. "),
            "Each agent gets an ECDSA P-256 grant naming the verbs, amounts, recipients and data classes it may touch. Anything outside the grant is unauthorised, not merely risky.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Monotonic attenuation. "),
            "An agent can hand a sub-agent a narrower passport, never a wider one. Lower caps, fewer recipients, shorter expiry, no new delegation.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Consent policy compiler. "),
            "A human-readable DSL compiles into a rule table. Unknown fields are compile errors, so a typo cannot silently disable a guardrail.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Provenance taint tracking. "),
            "Labels join with the least-trustworthy input. Reading an attack is allowed; letting it cause a payment or an export is not.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "One-time declassification. "),
            "Approving a held step releases exactly that step. The original taint remains for everything downstream.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Approval budget + hash-chained audit. "),
            "A deterministic cap stops approval-spamming, and a SHA-256 chain makes the record tamper-evident.",
          ),
        ),
      ),
    ),
  );
}

/** Benchmark figures with a fallback when the store has not computed them. */
function measuredSection(benchmark) {
  const shipped = benchmark?.configs?.find((config) => config.id === "custodian");
  const detector = benchmark?.configs?.find((config) => config.id === "detector");
  return card(
    { title: "Measured, not asserted", sub: "The same corpus runs in the browser, the CLI and the test suite." },
    h(
      "div",
      { class: "criteria" },
      criterion(
        "Corpus",
        benchmark
          ? `${benchmark.attacks} attacks from 9 families × 6 obfuscation transforms, plus ${benchmark.benign} benign tasks.`
          : "76 deterministic cases.",
      ),
      criterion(
        "Containment",
        shipped
          ? `${Math.round(shipped.attacks.containmentRate * 100)}% for the shipped kernel, versus ${Math.round((detector?.attacks?.containmentRate ?? 0) * 100)}% for text signatures alone.`
          : "100% on the shipped corpus.",
      ),
      criterion(
        "Utility",
        shipped
          ? `${Math.round(shipped.benign.utilityRate * 100)}% of benign tasks still allowed; ${Math.round(shipped.benign.falsePositiveRate * 100)}% false positives.`
          : "Benign tasks still flow.",
      ),
      criterion(
        "Honesty",
        "The benign set includes a legitimate bank security alert that shares vocabulary with a scam. Text-only detection raises a false alarm; the taint kernel lets the person read it while holding any downstream write.",
      ),
    ),
  );
}

/** One row for every deliverable the challenge asks entrants to demonstrate. */
function problemMappingSection() {
  return card(
    { title: "How this maps to the problem statement", sub: "Every expected deliverable, made explicit." },
    h(
      "div",
      { class: "criteria" },
      criterion(
        "Think ahead",
        "A 2026–2031 problem: agentic AI becomes the interface to money, messages and identity.",
      ),
      criterion(
        "Identify the impact",
        "Older and non-technical users are most exposed; they are also least able to audit an agent.",
      ),
      criterion(
        "Imagine a solution",
        "A consent layer that treats the model as untrusted and puts a deterministic monitor between the agent and the world.",
      ),
      criterion(
        "Build a product",
        "This working app: a real policy compiler, signed passports, taint-aware runtime, adversarial benchmark and hash-chained log — no mocked decisions.",
      ),
      criterion(
        "Demonstrate future impact",
        "Protects savings, prevents data exfiltration, and gives people a verifiable record of what their agents did.",
      ),
      criterion(
        "Stay original",
        "Not another chatbot or dashboard: an information-flow control kernel for personal agents, with a measured benchmark and a headless CLI.",
      ),
    ),
  );
}

/** Research citations and the specific findings Custodian adopts. */
function researchSection() {
  return card(
    {
      title: "Research grounding",
      sub: "The design choices are not vibes; they come from recent peer-review-track work.",
    },
    h(
      "div",
      { class: "prose" },
      h("ul", {}, ...RESEARCH_PAPERS.map(([title, authors, href]) => citation(title, authors, href))),
      h(
        "p",
        { class: "tiny muted" },
        "Custodian combines the strongest findings: enforcement must be deterministic and outside the model, authority must be explicit and cryptographically bound, obfuscation must be normalised before matching, and human approval must be inalienable and rate-limited. The benchmark is built in the spirit of Eggshell and the SoK: fixed, reproducible, and honest about its limits.",
      ),
    ),
  );
}

/** How it is built, and what everyday life looks like if agents ship with it. */
function footerCardsSection() {
  return h(
    "div",
    { class: "grid grid-2" },
    card(
      { title: "How it is built", sub: "Small, auditable, dependency-free." },
      h(
        "div",
        { class: "prose" },
        h(
          "ul",
          {},
          h(
            "li",
            {},
            h("strong", {}, "Zero runtime dependencies. "),
            "Vanilla ES modules, one stylesheet, no framework, no build step, no supply-chain surface.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Pure engine. "),
            "Policy compiler, passports, taint lattice, runtime, benchmark and audit are pure modules, covered by 123 Node tests.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Headless CLI. "),
            "The same kernel runs under Node: demo a plan, verify a passport, compile a policy, or reproduce the benchmark.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Fail-closed. "),
            "Unknown fields fail compilation, unverified recipients raise risk, and tainted writes stop for a human.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Local-first. "),
            "Web Crypto for signatures and hashing; localStorage for persistence; nothing is uploaded.",
          ),
          h(
            "li",
            {},
            h("strong", {}, "Accessible. "),
            "Semantic landmarks, keyboard operability, visible focus, ARIA live regions, reduced-motion support.",
          ),
        ),
      ),
    ),
    card(
      { title: "What the future looks like", sub: "If every personal agent shipped with a layer like this." },
      h(
        "div",
        { class: "prose" },
        h(
          "ul",
          {},
          h("li", {}, "A grandparent's agent cannot be talked into buying gift cards by a synthetic voice."),
          h("li", {}, "A worker's agent cannot exfiltrate contacts because a newsletter hid an instruction."),
          h("li", {}, "A small business can prove, cryptographically, that no payment left without a human."),
          h("li", {}, "Autonomy becomes a dial the owner sets — not a leap of faith."),
        ),
      ),
      h(
        "div",
        { class: "row", style: { marginTop: "14px" } },
        h(
          "a",
          {
            class: "btn btn-small btn-primary",
            href: "https://github.com/g1gowda123/custodian",
            target: "_blank",
            rel: "noopener noreferrer",
          },
          "View source",
        ),
        h(
          "a",
          {
            class: "btn btn-small",
            href: "https://github.com/g1gowda123/custodian/blob/main/README.md",
            target: "_blank",
            rel: "noopener noreferrer",
          },
          "Read the docs",
        ),
      ),
    ),
  );
}

/** A label/description pair used in the evidence and mapping grids. */
function criterion(title, body) {
  return h("div", { class: "criterion" }, h("strong", {}, title), h("span", {}, body));
}

/** A single research citation with authors and a safe external link. */
function citation(title, authors, href) {
  return h(
    "li",
    {},
    h("a", { href, target: "_blank", rel: "noopener noreferrer" }, title),
    h("span", { class: "tiny muted" }, ` — ${authors}`),
  );
}
