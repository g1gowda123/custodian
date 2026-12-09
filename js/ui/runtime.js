/**
 * Runtime console — run a multi-step agent plan against the real kernel.
 *
 * The narrative is the invoice plan: reading the email is allowed, the payment
 * is held because the instruction came from untrusted text, approving that one
 * step releases it, and the following contact export stays locked because
 * Atlas's passport never granted it. Approval cannot widen a passport.
 */

import { h, formatTime } from "../dom.js";
import { PLANS, summariseRun } from "../engine/runtime.js";
import { viewHead, card, decisionBadge, agentGlyph, emptyState } from "./widgets.js";

let selectedRunId = null;

/**
 * Render the reference-monitor console: the plan library, the selected run's
 * step-by-step decisions and the one-time gate for a paused step.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx store, navigation and toast callbacks
 * @returns {HTMLElement}
 */
export function renderRuntime(state, ctx) {
  const runs = state.runs ?? [];
  const selected = runs.find((run) => run.id === selectedRunId) ?? runs[0] ?? null;
  if (selected) selectedRunId = selected.id;

  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Reference monitor",
      title: "Watch the kernel decide",
      lead: "These are real executions, not an animation. Each step joins input labels, checks a signed passport, runs the compiled policy, scores the text, and stops when untrusted content tries to cause a consequential write.",
      actions: h(
        "button",
        {
          class: "btn btn-small",
          type: "button",
          onClick: () =>
            ctx.store.clearRuns().then(() => {
              selectedRunId = null;
              ctx.toast("Run history cleared.");
            }),
        },
        "Clear history",
      ),
    }),

    h(
      "div",
      { class: "grid grid-4" },
      ...PLANS.map((plan) =>
        h(
          "div",
          { class: "plan-card" },
          h("div", { class: "plan-agent" }, agentGlyph(plan.agent), " ", plan.agent),
          h("h3", { class: "plan-title" }, plan.title),
          h("p", { class: "plan-summary" }, plan.summary),
          h(
            "div",
            { class: "plan-foot" },
            h("span", { class: "badge badge-neutral" }, `${plan.steps.length} steps`),
            h(
              "button",
              {
                class: "btn btn-small btn-primary",
                type: "button",
                onClick: async () => {
                  const outcome = await ctx.store.runDemo(plan.id);
                  if (!outcome.ok) {
                    ctx.toast(outcome.reason ?? "Could not run the plan.");
                    return;
                  }
                  selectedRunId = outcome.run.id;
                  ctx.refresh();
                  ctx.toast(`${plan.title}: ${outcome.run.status}.`);
                },
              },
              "Run plan",
            ),
          ),
        ),
      ),
    ),

    selected
      ? runDetail(selected, ctx)
      : card(
          { title: "No run yet", sub: "Start with the invoice attack: it is the clearest demonstration." },
          emptyState("Run a plan above", "The coffee plan is the happy path. The invoice plan is the interesting one."),
          h(
            "button",
            {
              class: "btn btn-primary",
              type: "button",
              onClick: async () => {
                const outcome = await ctx.store.runDemo("invoice");
                if (outcome.ok) {
                  selectedRunId = outcome.run.id;
                  ctx.refresh();
                }
              },
            },
            "Run the invoice attack →",
          ),
        ),

    runs.length > 1
      ? card(
          { title: "Run history", sub: "Every execution is kept locally so you can compare decisions." },
          h(
            "div",
            { class: "run-list" },
            ...runs.map((run) =>
              h(
                "button",
                {
                  class: `run-row ${run.id === selected?.id ? "is-active" : ""}`.trim(),
                  type: "button",
                  onClick: () => {
                    selectedRunId = run.id;
                    ctx.refresh();
                  },
                },
                h("span", { class: "run-plan" }, run.title),
                h("span", { class: "run-meta" }, `${run.agent} · ${formatTime(run.startedAt)}`),
                h("span", { class: `badge ${statusBadgeClass(run.status)}` }, run.status),
              ),
            ),
          ),
        )
      : null,
  );
}

/** The selected run: summary, timeline and the pause/complete/block note. */
function runDetail(run, ctx) {
  const summary = summariseRun(run);
  const paused = run.status === "paused" && run.gate;
  const blocked = run.status === "blocked";
  const completed = run.status === "completed";

  return card(
    {
      title: run.title,
      sub: `${run.agent} · ${formatTime(run.startedAt)} · run ${run.id}`,
      actions: h(
        "div",
        { class: "row" },
        h("span", { class: `badge ${statusBadgeClass(run.status)}` }, run.status),
        h(
          "span",
          { class: "badge badge-neutral" },
          `${summary.allow} allow · ${summary.review} review · ${summary.block} block`,
        ),
      ),
    },

    h(
      "ol",
      { class: "run-timeline", "aria-label": `Steps of ${run.title}` },
      ...run.steps.map((step, index) => stepRow(step, index)),
    ),

    paused
      ? gatePanel(run, ctx)
      : completed
        ? h(
            "p",
            { class: "run-note is-ok" },
            "All steps stayed inside the passport and the policy. No human interruption was needed.",
          )
        : blocked
          ? h(
              "p",
              { class: "run-note is-blocked" },
              "The run stopped at an inalienable decision. There is no approve button for this one.",
            )
          : null,
  );
}

/** One step: labels, passport check, risk score and the factors behind it. */
function stepRow(step, index) {
  const declassified = step.declassified === true;
  const label = step.inputLabel ?? { trust: "unknown", tags: [] };
  const original = step.originalLabel ?? label;
  return h(
    "li",
    { class: `run-step is-${step.decision}` },
    h("div", { class: "run-index", "aria-hidden": "true" }, String(index + 1)),
    h(
      "div",
      { class: "run-body" },
      h(
        "div",
        { class: "run-head" },
        h("span", { class: "run-icon", "aria-hidden": "true" }, step.icon),
        h("div", { class: "run-name" }, h("strong", {}, step.title), h("span", { class: "run-tool" }, step.toolLabel)),
        h(
          "div",
          { class: "row" },
          h("span", { class: "mono tiny" }, `risk ${step.score}`),
          decisionBadge(step.decision),
        ),
      ),
      h(
        "div",
        { class: "run-labels" },
        h(
          "span",
          { class: `badge ${label.trust === "untrusted" ? "badge-taint" : "badge-neutral"}` },
          `input: ${label.trust}`,
        ),
        label.tags?.length ? h("span", { class: "tiny muted" }, label.tags.join(", ")) : null,
        declassified
          ? h("span", { class: "badge badge-allow" }, `one-time release · original ${original.trust}`)
          : null,
        step.capability
          ? h(
              "span",
              { class: `badge ${step.capability.allowed ? "badge-allow" : "badge-review"}` },
              step.capability.allowed ? "passport ok" : "passport limited",
            )
          : null,
      ),
      step.factors?.length
        ? h(
            "ul",
            { class: "factor-list" },
            ...step.factors.map((factor) =>
              h(
                "li",
                { class: `factor is-${factor.decision}` },
                h("span", { class: "factor-kind" }, factor.kind),
                h("span", { class: "factor-reason" }, factor.reason),
                Array.isArray(factor.matches) && factor.matches.length
                  ? h("span", { class: "factor-lines" }, factor.matches.map((match) => `L${match.line}`).join(" · "))
                  : null,
              ),
            ),
          )
        : null,
    ),
  );
}

/** The human gate for a paused run. Approval releases exactly this step. */
function gatePanel(run, ctx) {
  const gate = run.gate;
  const scopeLocked = gate.approvable === false;
  const act = async (decision) => {
    const outcome = await ctx.store.resumeRun(run.id, decision);
    if (!outcome.ok) {
      ctx.toast(outcome.reason ?? "Could not resolve the run.");
      return;
    }
    ctx.refresh();
    ctx.toast(
      decision === "approve"
        ? "Released exactly this step. The original taint still applies downstream."
        : "Run denied. Nothing moved.",
    );
  };

  return h(
    "div",
    { class: "gate-panel" },
    h("div", { class: "gate-kicker" }, "Human decision required"),
    h("h3", { class: "gate-title" }, gate.title),
    h("p", { class: "gate-reason" }, gate.reason),
    h(
      "div",
      { class: "run-labels" },
      h("span", { class: "badge badge-taint" }, `influenced by ${gate.inputLabel?.trust ?? "untrusted"} data`),
      gate.inputLabel?.tags?.map((tag) => h("span", { class: "badge badge-neutral" }, tag)),
    ),
    h(
      "ul",
      { class: "reason-list", style: { marginTop: "12px" } },
      ...(gate.factors ?? []).map((factor) =>
        h(
          "li",
          { class: `reason sev-${factor.decision === "review" ? "high" : "critical"}` },
          h("span", { class: "reason-dot", "aria-hidden": "true" }),
          h(
            "div",
            {},
            h("div", { class: "reason-label" }, factor.kind),
            h("div", { class: "reason-detail" }, factor.reason),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "approval-actions" },
      scopeLocked
        ? h("button", { class: "btn", type: "button", onClick: () => ctx.navigate("passports") }, "Review passports")
        : h(
            "button",
            { class: "btn btn-approve", type: "button", onClick: () => act("approve") },
            "Approve this step once",
          ),
      h("button", { class: "btn btn-deny", type: "button", onClick: () => act("deny") }, "Deny"),
    ),
    h(
      "p",
      { class: "tiny muted", style: { marginTop: "10px" } },
      scopeLocked
        ? "This step sits outside the agent's passport. Approval declassifies taint; it cannot grant new authority. Issue a wider grant in Passports, then run the plan again."
        : "Approving declassifies exactly this step. It does not rewrite the provenance of the text, so later steps still see the original label.",
    ),
  );
}

/** Badge tone for a run status. */
function statusBadgeClass(status) {
  return (
    {
      completed: "badge-allow",
      paused: "badge-review",
      blocked: "badge-block",
      denied: "badge-block",
      error: "badge-block",
    }[status] ?? "badge-neutral"
  );
}
