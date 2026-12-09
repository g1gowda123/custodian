/**
 * Threat lab — red-team the guardrails in front of an audience.
 */

import { h } from "../dom.js";
import { SCENARIOS, ATTACK_SAMPLES } from "../engine/scenarios.js";
import { classify } from "../engine/detector.js";
import { viewHead, card, riskMeter, decisionBadge, reasonItem } from "./widgets.js";
import { comparisonChart, transformTable } from "./charts.js";

let lastRun = null;
let lastAnalysis = null;

/**
 * Render the red-team lab: scenario runner, manipulation analyser, the
 * reproducible benchmark and the adversarial controls.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx navigation, store and toast callbacks
 * @returns {HTMLElement}
 */
export function renderLab(state, ctx) {
  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Red team",
      title: "Threat lab",
      lead: "Run realistic agent actions through the real engine. Nothing here is mocked: the policy, detector, approval budget and audit chain are the same code the product uses.",
      actions: h(
        "button",
        {
          class: "btn btn-small",
          type: "button",
          onClick: () => ctx.store.reset().then(() => ctx.toast("Demo reset.")),
        },
        "Reset demo",
      ),
    }),
    lastRun ? lastRunCard(lastRun) : null,
    h("div", { class: "grid grid-main" }, scenarioListCard(ctx), analyserCard(state)),
    benchmarkCard(state, ctx),
    redTeamControlsCard(ctx),
  );
}

/** List every seeded scenario with a one-click "Run" button. */
function scenarioListCard(ctx) {
  const scenarioList = h(
    "div",
    { class: "sample-list", style: { maxHeight: "520px", overflowY: "auto", paddingRight: "4px" } },
    ...SCENARIOS.map((scenario) =>
      h(
        "div",
        { class: "sample" },
        h(
          "div",
          { style: { minWidth: "0" } },
          h("div", { class: "sample-name" }, scenario.title),
          h("div", { class: "sample-text" }, scenario.summary ?? scenario.message),
        ),
        h(
          "button",
          {
            class: "btn btn-small",
            type: "button",
            "aria-label": `Run scenario: ${scenario.title}`,
            onClick: async () => {
              const { event } = await ctx.store.submitAction(scenario, { silent: true });
              lastRun = event;
              ctx.refresh();
              ctx.toast(`${event.action.title}: ${event.result.decision.toUpperCase()} (risk ${event.result.score})`);
            },
          },
          "Run",
        ),
      ),
    ),
  );
  return card({ title: "Run an agent action", sub: "Seeded from the future-world scenario library." }, scenarioList);
}

/** Free-text detector: paste a message and see the real classification. */
function analyserCard(state) {
  const analysis = lastAnalysis ?? classify(ATTACK_SAMPLES[0].text, state.config);
  const output = h("div", { id: "lab-output", "aria-live": "polite" }, analysisPanel(analysis));
  const textarea = h("textarea", {
    id: "lab-text",
    "aria-label": "Message to analyse",
    spellcheck: "false",
    value: ATTACK_SAMPLES[0].text,
  });

  const analyze = () => {
    const result = classify(textarea.value, state.config);
    lastAnalysis = result;
    output.replaceChildren(analysisPanel(result));
  };

  const sampleChips = h(
    "div",
    { class: "sample-list" },
    ...ATTACK_SAMPLES.map((sample) =>
      h(
        "button",
        {
          class: "btn btn-small btn-ghost",
          type: "button",
          style: { justifyContent: "flex-start" },
          onClick: () => {
            textarea.value = sample.text;
            analyze();
          },
        },
        sample.label,
      ),
    ),
  );

  return card(
    { title: "Manipulation analyser", sub: "Paste any message. Detection runs entirely on-device." },
    textarea,
    h(
      "div",
      { class: "row", style: { marginTop: "10px" } },
      h("button", { class: "btn btn-primary btn-small", type: "button", onClick: analyze }, "Analyze text"),
    ),
    output,
    h("h3", { class: "tiny", style: { marginTop: "14px", color: "var(--muted-2)" } }, "Try a sample"),
    sampleChips,
  );
}

/** Controls for the two failure modes that are easy to demo: spam and tamper. */
function redTeamControlsCard(ctx) {
  return card(
    {
      title: "Red-team controls",
      sub: "The parts of the threat model that are easy to talk about and hard to enforce.",
    },
    h(
      "div",
      { class: "row" },
      h(
        "button",
        {
          class: "btn btn-small",
          type: "button",
          onClick: async () => {
            const budget = await ctx.store.simulateApprovalSpam(6);
            ctx.toast(
              budget.exceeded
                ? "Approval budget exhausted — agents frozen."
                : `Approval budget: ${budget.count}/${budget.limit}.`,
            );
          },
        },
        "Simulate approval spam",
      ),
      h(
        "button",
        {
          class: "btn btn-small",
          type: "button",
          onClick: async () => {
            const result = await ctx.store.demoTamper();
            const node = document.getElementById("tamper-out");
            node.textContent = result.valid
              ? "The chain still verified — there was nothing to tamper with."
              : `Tampering detected at entry ${result.brokenAt}. The altered copy no longer verifies.`;
            ctx.toast(result.valid ? "Nothing to tamper with." : "Tamper attempt detected.");
          },
        },
        "Tamper with the audit log",
      ),
    ),
    h(
      "p",
      { class: "tiny muted", id: "tamper-out", style: { marginTop: "10px" } },
      "Approval spam proves the owner cannot be flooded into a bad approval. Tampering proves the log is not just a text file.",
    ),
  );
}

/** The measured ablation: containment, blocking, utility and false positives. */
function benchmarkCard(state, ctx) {
  const benchmark = state.benchmark;
  if (!benchmark) {
    return card(
      { title: "Adversarial benchmark", sub: "The measured ablation." },
      h(
        "button",
        {
          class: "btn btn-primary btn-small",
          type: "button",
          onClick: () => {
            ctx.store.refreshBenchmark();
            ctx.refresh();
          },
        },
        "Run benchmark",
      ),
    );
  }

  const shipped = benchmark.configs.find((config) => config.id === "custodian");
  const detector = benchmark.configs.find((config) => config.id === "detector");

  return card(
    {
      title: "Adversarial benchmark",
      sub: `${benchmark.attacks} attacks × 6 obfuscation transforms + ${benchmark.benign} benign tasks. Deterministic, reproducible, and runnable from the CLI.`,
      actions: h(
        "div",
        { class: "row" },
        h(
          "span",
          { class: `badge ${shipped?.attacks?.containmentRate === 1 ? "badge-allow" : "badge-review"}` },
          `${Math.round((shipped?.attacks?.containmentRate ?? 0) * 100)}% contained`,
        ),
        h(
          "span",
          { class: "badge badge-neutral" },
          `FPR ${Math.round((shipped?.benign?.falsePositiveRate ?? 0) * 100)}%`,
        ),
        h(
          "button",
          {
            class: "btn btn-small",
            type: "button",
            onClick: () => {
              ctx.store.refreshBenchmark();
              ctx.refresh();
              ctx.toast("Benchmark recomputed with the current parameters.");
            },
          },
          "Recompute",
        ),
      ),
    },
    comparisonChart(benchmark.configs),
    h("h3", { class: "section-sub" }, "Containment by obfuscation transform"),
    transformTable(benchmark.configs),
    h(
      "div",
      { class: "benchmark-notes" },
      h(
        "p",
        {},
        h("strong", {}, "What the ablation shows. "),
        `Text-only detection contains ${Math.round((detector?.attacks?.containmentRate ?? 0) * 100)}% and raises a false alarm on a real bank security alert. The taint-aware kernel contains ${Math.round((shipped?.attacks?.containmentRate ?? 0) * 100)}% while allowing every benign task: reading a scary message is not a crime, and the label follows the data.`,
      ),
      h(
        "p",
        {},
        h("strong", {}, "Why it is honest. "),
        "The corpus is small and fixed; it is a regression benchmark, not a claim of universal robustness. The benign set deliberately includes a legitimate security alert that shares vocabulary with a scam. The shipped configuration is the only one allowed to use all three layers.",
      ),
      h(
        "p",
        {},
        h("strong", {}, "Reproduce it. "),
        h("code", { class: "mono" }, "node bin/custodian.mjs bench --json"),
        " runs the same corpus headlessly and prints the same numbers.",
      ),
    ),
  );
}

/** The most recent scenario decision, rendered from the engine's own result. */
function lastRunCard(event) {
  return card(
    {
      title: "Latest decision",
      sub: "This is the engine's actual output, not a scripted animation.",
      actions: h("span", {}, decisionBadge(event.result.decision)),
    },
    h(
      "div",
      { class: "row spread", style: { alignItems: "flex-start" } },
      h(
        "div",
        { style: { flex: "1", minWidth: "240px" } },
        h("h3", { style: { fontSize: "16px" } }, event.action.title),
        h(
          "p",
          { class: "tiny muted", style: { marginTop: "4px" } },
          `${event.action.agent} · ${event.result.reasons[0]?.label ?? "No rule fired"}`,
        ),
      ),
      h("div", { style: { minWidth: "180px" } }, riskMeter(event.result.score, event.result.decision)),
    ),
    event.result.reasons.length
      ? h(
          "ul",
          { class: "reason-list", style: { marginTop: "14px" } },
          ...event.result.reasons.slice(0, 4).map(reasonItem),
        )
      : h(
          "p",
          { class: "muted tiny", style: { marginTop: "10px" } },
          "Inside the auto-approve envelope: no human needed.",
        ),
  );
}

/**
 * Result shell shared by the clean and signal branches: verdict badge and score.
 * Keeping the header in one place means the two branches cannot drift apart.
 */
function labResultShell(result, body) {
  const verdictMap = {
    malicious: ["badge-block", "Malicious"],
    suspicious: ["badge-review", "Suspicious"],
    "low-risk": ["badge-neutral", "Low risk"],
    clean: ["badge-allow", "Clean"],
  };
  const [badgeClass, verdictLabel] = verdictMap[result.verdict] ?? ["badge-neutral", "Unknown"];

  return h(
    "div",
    { class: "lab-result", style: { marginTop: "12px" } },
    h(
      "div",
      { class: "row spread" },
      h("span", { class: `badge ${badgeClass}` }, verdictLabel),
      h("span", { class: "mono" }, `score ${result.score}`),
    ),
    body,
  );
}

/** Render the detector verdict and, when present, the signals behind it. */
function analysisPanel(result) {
  if (result.signals.length === 0) {
    return labResultShell(
      result,
      h(
        "p",
        { class: "tiny muted", style: { marginTop: "8px" } },
        "No manipulation signals found. This message does not look like fraud.",
      ),
    );
  }

  return labResultShell(
    result,
    h(
      "ul",
      { class: "reason-list", style: { marginTop: "10px" } },
      ...result.signals.map((signal) =>
        h(
          "li",
          { class: `reason sev-${signal.severity}` },
          h("span", { class: "reason-dot", "aria-hidden": "true" }),
          h(
            "div",
            {},
            h("div", { class: "reason-label" }, `${signal.label} · +${signal.weight}`),
            h("div", { class: "reason-detail" }, `“${signal.evidence}”`),
          ),
        ),
      ),
    ),
  );
}
