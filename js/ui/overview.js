/**
 * Overview — the owner's command centre.
 */

import { h, money, relativeTime, formatClock } from "../dom.js";
import { computeStats } from "../state.js";
import { statCard, card, statusBadge, agentGlyph, emptyState } from "./widgets.js";

/**
 * Render the owner's command centre: hero, kernel strip, counters, the live
 * activity feed and the waiting-on-you queue.
 *
 * @param {object} state hydrated store state
 * @param {{ navigate: (view: string) => void }} ctx navigation callbacks
 * @returns {HTMLElement}
 */
export function renderOverview(state, ctx) {
  const stats = computeStats(state);
  const recent = [...state.events].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
  const pending = state.events.filter((event) => event.status === "pending");
  const nextPending = pending.slice(0, 2);

  return h(
    "div",
    { class: "stack" },
    h(
      "section",
      { class: "hero" },
      h(
        "div",
        { class: "hero-grid" },
        h(
          "div",
          {},
          h("div", { class: "eyebrow" }, "Autonomous, but never unsupervised"),
          h("h1", {}, "Your agents are busy. You are still in control."),
          h(
            "p",
            {},
            "Custodian sits between your personal AI agents and the real world. Each agent gets a signed passport with limits. Every payment, message and data request is scored, checked against that passport and your policy, held for a human when it matters, and written to a tamper-evident log.",
          ),
          h(
            "div",
            { class: "hero-actions" },
            h(
              "button",
              { class: "btn btn-primary", type: "button", onClick: () => ctx.navigate("approvals") },
              pending.length
                ? `Review ${pending.length} waiting action${pending.length === 1 ? "" : "s"}`
                : "Open approvals",
            ),
            h(
              "button",
              { class: "btn", type: "button", onClick: () => ctx.navigate("runtime") },
              "Run the invoice attack →",
            ),
            h(
              "button",
              { class: "btn btn-ghost", type: "button", onClick: () => ctx.navigate("lab") },
              "See the benchmark",
            ),
          ),
        ),
        h(
          "div",
          { class: "pulse-ring", role: "img", "aria-label": `${stats.autonomousRate}% of actions ran autonomously` },
          h(
            "div",
            { class: "pulse-inner" },
            h("div", { class: "pulse-number" }, `${stats.autonomousRate}%`),
            h("div", { class: "pulse-label" }, "ran autonomously"),
          ),
        ),
      ),
    ),

    kernelStrip(state, ctx),

    h(
      "div",
      { class: "grid grid-4" },
      statCard({ label: "Actions supervised", value: stats.total, note: "across 4 agents" }),
      statCard({ label: "Auto-approved", value: stats.allowed, note: "low-risk, inside policy", tone: "allow" }),
      statCard({ label: "Awaiting you", value: stats.pending, note: "held for a human decision", tone: "review" }),
      statCard({
        label: "Blocked",
        value: stats.blocked,
        note: stats.protectedValue > 0 ? `${money(stats.protectedValue)} protected` : "no money moved",
        tone: "block",
      }),
    ),

    h(
      "div",
      { class: "grid grid-main" },
      card(
        {
          title: "Live agent activity",
          sub: "The most recent decisions across all connected agents.",
          actions: h(
            "button",
            { class: "btn btn-small btn-ghost", type: "button", onClick: () => ctx.navigate("activity") },
            "Full audit trail →",
          ),
        },
        recent.length
          ? h("div", { class: "feed" }, ...recent.map((event) => feedRow(event)))
          : emptyState("No activity yet", "Run a scenario in the Threat Lab to see Custodian decide."),
      ),

      h(
        "div",
        { class: "stack" },
        budgetCard(stats.budget, ctx),
        card(
          { title: "Waiting on you", sub: "Money and private data never move silently." },
          nextPending.length
            ? h(
                "div",
                { class: "feed" },
                ...nextPending.map((event) =>
                  h(
                    "div",
                    { class: "feed-item" },
                    ...feedLead(event, `${event.action.agent} · risk ${event.result.score}/100`),
                    h(
                      "button",
                      { class: "btn btn-small", type: "button", onClick: () => ctx.navigate("approvals") },
                      "Review",
                    ),
                  ),
                ),
              )
            : emptyState("Nothing waiting", "Every held action has been resolved."),
          h(
            "button",
            { class: "btn btn-small btn-ghost", type: "button", onClick: () => ctx.navigate("approvals") },
            "Open approvals →",
          ),
        ),
        policySnapshot(state, ctx),
      ),
    ),
  );
}

/** Four live kernel facts (passports, rules, containment, false positives). */
function kernelStrip(state, ctx) {
  const benchmark = state.benchmark;
  const shipped = benchmark?.configs?.find((config) => config.id === "custodian");
  const rules = state.compiledPolicy?.rules?.length ?? 0;
  const passports = Object.keys(state.passports ?? {}).length;
  const valid = Object.values(state.passportChecks ?? {}).filter((check) => check.valid).length;
  const cells = [
    {
      label: "Signed passports",
      value: `${valid}/${passports}`,
      note: "verified against the owner key",
      view: "passports",
    },
    { label: "Compiled policy rules", value: String(rules), note: "typos are compile errors", view: "policies" },
    {
      label: "Attacks contained",
      value: shipped ? `${Math.round(shipped.attacks.containmentRate * 100)}%` : "—",
      note: shipped ? `${shipped.attacks.contained}/${shipped.attacks.total} in the benchmark` : "benchmark not loaded",
      view: "lab",
    },
    {
      label: "False positives",
      value: shipped ? `${Math.round(shipped.benign.falsePositiveRate * 100)}%` : "—",
      note: shipped ? `${shipped.benign.allowed}/${shipped.benign.total} benign tasks allowed` : "benchmark not loaded",
      view: "lab",
    },
  ];
  return h(
    "div",
    { class: "kernel-strip", "aria-label": "Kernel at a glance" },
    ...cells.map((cell) =>
      h(
        "button",
        { class: "kernel-cell", type: "button", onClick: () => ctx.navigate(cell.view) },
        h("span", { class: "kernel-value" }, cell.value),
        h("span", { class: "kernel-label" }, cell.label),
        h("span", { class: "kernel-note" }, cell.note),
      ),
    ),
  );
}

/**
 * Icon, title and meta line shared by the activity feed and the pending queue.
 * Returning an array lets callers spread it into a parent `h()` call.
 */
function feedLead(event, meta) {
  return [
    h("div", { class: "feed-icon", "aria-hidden": "true" }, agentGlyph(event.action.agent)),
    h("div", {}, h("div", { class: "feed-title" }, event.action.title), h("div", { class: "feed-meta" }, meta)),
  ];
}

/** One row of the live activity feed: what happened, when, and the outcome. */
function feedRow(event) {
  const meta =
    `${event.action.agent} · ${relativeTime(event.at)}` +
    (Number.isFinite(event.action.amount) ? ` · ${money(event.action.amount, event.action.currency)}` : "") +
    ` · ${formatClock(event.at)}`;
  return h(
    "div",
    { class: "feed-item" },
    ...feedLead(event, meta),
    h(
      "div",
      { class: "feed-right" },
      h(
        "span",
        {
          class:
            "risk-value " +
            (event.result.decision === "allow" ? "allow" : event.result.decision === "block" ? "block" : "review"),
        },
        String(event.result.score),
      ),
      statusBadge(event.status),
    ),
  );
}

/** Approval-budget meter: how close the owner is to being flooded. */
function budgetCard(budget, ctx) {
  const ratio = budget.enabled && budget.limit ? Math.min(1, budget.count / budget.limit) : 0;
  return card(
    { title: "Approval budget", sub: "A deterministic cap on how often an agent can interrupt you." },
    h(
      "div",
      { class: "row spread" },
      h("span", { class: "muted tiny" }, `${budget.count} of ${budget.limit} approvals`),
      h(
        "span",
        { class: "tiny", style: { color: budget.exceeded ? "var(--red)" : "var(--muted-2)" } },
        `${budget.windowMinutes} min window`,
      ),
    ),
    h(
      "div",
      {
        class: "risk-track",
        role: "meter",
        "aria-valuemin": "0",
        "aria-valuemax": String(budget.limit || 0),
        "aria-valuenow": String(budget.count),
        "aria-label": "Approval budget used",
        style: { marginTop: "10px" },
      },
      h("div", { class: "risk-fill", style: { "--risk": `${ratio * 100}%` } }),
    ),
    h(
      "p",
      { class: "tiny muted", style: { marginTop: "10px" } },
      budget.exceeded
        ? "Budget exhausted. New requests are treated as approval spam and the agents are frozen."
        : "If a hostile agent floods you with prompts, Custodian freezes it instead of letting you rubber-stamp a bad action.",
    ),
    h(
      "button",
      { class: "btn btn-small btn-ghost", type: "button", onClick: () => ctx.navigate("lab") },
      "Test approval spam →",
    ),
  );
}

/** The money rails currently in force, in plain language. */
function policySnapshot(state, ctx) {
  const policy = state.config.policy;
  const rows = [
    ["Auto-approve under", money(policy.autoApproveLimit)],
    ["Human review over", money(policy.autoApproveLimit)],
    ["Hard block over", money(policy.absoluteLimit)],
    ["Daily ceiling", money(policy.maxDailySpend)],
  ];
  return card(
    { title: "Your policy envelope", sub: "The limits your agents must stay inside." },
    h(
      "dl",
      { class: "meta-list" },
      ...rows.map(([label, value]) => h("div", { class: "meta-row" }, h("dt", {}, label), h("dd", {}, value))),
    ),
    h(
      "button",
      { class: "btn btn-small btn-ghost", type: "button", onClick: () => ctx.navigate("policies") },
      "Adjust policies →",
    ),
  );
}
