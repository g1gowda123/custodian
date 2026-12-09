/**
 * Decision trace — a small, honest visualisation of how an action flowed
 * through the system: where it came from, which agent proposed it, which
 * capability it would exercise, and what the monitor decided.
 *
 * It is rendered from the real evaluation result, not a mock.
 */

import { h, money } from "../dom.js";

function capabilityLabel(action) {
  const recipient = action.recipient?.name ?? "an unknown recipient";
  switch (action.type) {
    case "payment":
      return `Move ${Number.isFinite(action.amount) ? money(action.amount, action.currency) : "money"} to ${recipient}`;
    case "purchase":
      return `Spend ${Number.isFinite(action.amount) ? money(action.amount, action.currency) : "money"} with ${recipient}`;
    case "data_share":
      return `Share ${(action.dataCategories ?? []).join(", ") || "data"} with ${recipient}`;
    case "account":
      return `Change account state (${recipient})`;
    case "email":
      return `Send a message to ${recipient}`;
    case "calendar":
      return `Change a calendar event`;
    default:
      return action.title ?? "Unknown capability";
  }
}

function sourceLabel(action) {
  if (!action.requestedBy || /^owner$/i.test(action.requestedBy)) return "You";
  return action.requestedBy;
}

/**
 * @param {object} event stored event with { action, result }
 * @returns {HTMLElement}
 */
export function decisionTrace(event) {
  const { action, result } = event;
  const outcomeLabel =
    result.decision === "allow" ? "Auto-approved" : result.decision === "block" ? "Blocked" : "Held for you";
  const outcomeClass =
    result.decision === "allow" ? "is-allow" : result.decision === "block" ? "is-block" : "is-review";

  const nodes = [
    { kind: "source", title: "Source", value: sourceLabel(action), tainted: action.tainted === true },
    { kind: "agent", title: "Agent", value: action.agent },
    {
      kind: "capability",
      title: "Requested capability",
      value: capabilityLabel(action),
      tainted: action.tainted === true,
    },
    { kind: "monitor", title: "Monitor", value: `Deterministic policy · risk ${result.score}/100` },
    { kind: "outcome", title: "Decision", value: outcomeLabel, outcome: outcomeClass },
  ];

  return h(
    "ol",
    { class: "trace", "aria-label": `Decision trace for ${action.title}` },
    ...nodes.map((node) =>
      h(
        "li",
        { class: `trace-node trace-${node.kind} ${node.tainted ? "is-tainted" : ""} ${node.outcome ?? ""}`.trim() },
        h("span", { class: "trace-kind" }, node.title),
        h("span", { class: "trace-value" }, node.value),
        node.tainted ? h("span", { class: "trace-flag" }, "tainted") : null,
      ),
    ),
  );
}
