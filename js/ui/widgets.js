/**
 * Shared presentational components.
 * Everything takes plain data and returns a DOM node. No global state.
 */

import { h, DECISION_META, STATUS_META, money, shortHash } from "../dom.js";

/** Decision badge (allow / review / block). */
export function decisionBadge(decision, override) {
  const meta = DECISION_META[decision] ?? DECISION_META.review;
  return h("span", { class: `badge ${meta.badge}` }, override ?? meta.label);
}

/** Stored-status badge (pending / allowed / approved / blocked / denied). */
export function statusBadge(status) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  return h("span", { class: `badge ${meta.badge}` }, meta.label);
}

/** Risk meter with a numeric score. */
export function riskMeter(score, decision) {
  const tone = DECISION_META[decision]?.tone ?? "review";
  return h(
    "div",
    { class: "risk" },
    h(
      "div",
      {
        class: "risk-track",
        role: "meter",
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        "aria-valuenow": String(score),
        "aria-label": `Risk score ${score} out of 100`,
      },
      h("div", { class: "risk-fill", style: { "--risk": `${Math.max(0, Math.min(100, score))}%` } }),
    ),
    h("span", { class: `risk-value ${tone}` }, String(score)),
  );
}

/** A single policy/engine reason. */
export function reasonItem(reason) {
  return h(
    "li",
    { class: `reason sev-${reason.severity}` },
    h("span", { class: "reason-dot", "aria-hidden": "true" }),
    h(
      "div",
      {},
      h("div", { class: "reason-label" }, reason.label, reason.inalienable ? " · locked" : ""),
      h("div", { class: "reason-detail" }, reason.detail),
    ),
  );
}

/** Section heading used at the top of each view. */
export function viewHead({ eyebrow, title, lead, actions }) {
  return h(
    "div",
    { class: "view-head" },
    h(
      "div",
      {},
      eyebrow ? h("div", { class: "eyebrow" }, eyebrow) : null,
      h("h1", { class: "view-title" }, title),
      lead ? h("p", { class: "view-lead" }, lead) : null,
    ),
    actions ? h("div", { class: "row" }, actions) : null,
  );
}

/** Generic card with an optional title/subtitle header. */
export function card({ title, sub, actions, className = "" }, ...children) {
  return h(
    "section",
    { class: `card ${className}`.trim() },
    title
      ? h(
          "div",
          { class: "card-head" },
          h("div", {}, h("h2", { class: "card-title" }, title), sub ? h("p", { class: "card-sub" }, sub) : null),
          actions ?? null,
        )
      : null,
    ...children,
  );
}

/** Stat tile. */
export function statCard({ label, value, note, tone }) {
  return h(
    "div",
    { class: `stat ${tone ?? ""}`.trim() },
    h("div", { class: "stat-label" }, label),
    h("div", { class: "stat-value" }, String(value)),
    note ? h("div", { class: "stat-note" }, note) : null,
  );
}

/** Friendly empty state. */
export function emptyState(title, body) {
  return h("div", { class: "empty" }, h("strong", {}, title), h("span", {}, body));
}

/** Agent glyph from the agent name. */
export function agentGlyph(agent) {
  const glyphs = { Atlas: "▲", Ember: "✦", Nova: "◈", Sage: "◉" };
  return glyphs[agent] ?? "◆";
}

/** A small agent chip used in feeds and approvals. */
export function agentChip(agent, channel) {
  return h(
    "span",
    { class: "badge badge-neutral" },
    h("span", { "aria-hidden": "true" }, agentGlyph(agent)),
    ` ${agent}${channel ? ` · ${channel}` : ""}`,
  );
}

/** Evidence chips for detected text signals. */
export function signalChips(text) {
  if (!text || text.signals.length === 0)
    return h("span", { class: "muted tiny" }, "No manipulation signals detected.");
  return h(
    "div",
    { class: "signal-chips" },
    ...text.signals.map((signal) =>
      h(
        "span",
        { class: `badge ${signal.severity === "critical" ? "badge-block" : "badge-review"}`, title: signal.evidence },
        `${signal.label} +${signal.weight}`,
      ),
    ),
  );
}

/** Key/value rows for an action's structured metadata. */
export function metaRows(action) {
  const rows = [
    ["Agent", action.agent],
    ["Type", String(action.type).replace(/_/g, " ")],
    ["Requested by", action.requestedBy ?? "—"],
    ["Channel", action.channel ?? "—"],
    [
      "Recipient",
      action.recipient
        ? `${action.recipient.name}${action.recipient.isNew ? " (new)" : ""}${action.recipient.verified === false ? " · unverified" : ""}`
        : "—",
    ],
    ["Amount", Number.isFinite(action.amount) ? money(action.amount, action.currency) : "—"],
    [
      "Data",
      Array.isArray(action.dataCategories) && action.dataCategories.length ? action.dataCategories.join(", ") : "—",
    ],
  ];

  return h(
    "dl",
    { class: "meta-list" },
    ...rows.map(([label, value]) => h("div", { class: "meta-row" }, h("dt", {}, label), h("dd", {}, value))),
  );
}

/** Short hash as a code element. */
export function hashCode(hash) {
  return h("span", { class: "hash", title: hash }, shortHash(hash));
}
