/**
 * Approvals — explicit, inalienable human decisions.
 */

import { h, relativeTime, formatTime } from "../dom.js";
import { canApprove } from "../engine/riskEngine.js";
import {
  viewHead,
  statusBadge,
  decisionBadge,
  riskMeter,
  reasonItem,
  agentChip,
  metaRows,
  signalChips,
  emptyState,
  card,
} from "./widgets.js";
import { decisionTrace } from "./trace.js";

/**
 * Render the human-in-the-loop queue: every held action with its evidence and
 * the owner's one-time decision.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx navigation, store and toast callbacks
 * @returns {HTMLElement}
 */
export function renderApprovals(state, ctx) {
  const pending = state.events
    .filter((event) => event.status === "pending")
    .sort((a, b) => new Date(b.at) - new Date(a.at));
  const resolved = state.events
    .filter((event) => ["approved", "denied"].includes(event.status))
    .sort((a, b) => new Date(b.resolvedAt ?? b.at) - new Date(a.resolvedAt ?? a.at))
    .slice(0, 6);

  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Human in the loop",
      title: pending.length
        ? `${pending.length} action${pending.length === 1 ? "" : "s"} need your decision`
        : "Nothing needs you right now",
      lead: "Approval is an explicit act, never a standing delegation an agent can trigger. Inalienable constraints stay locked no matter who asks.",
      actions: [
        h("span", { class: "badge badge-review" }, `${pending.length} pending`),
        h(
          "button",
          { class: "btn btn-small", type: "button", onClick: () => ctx.navigate("lab") },
          "Generate a scenario",
        ),
      ],
    }),

    pending.length
      ? h("div", { class: "stack" }, ...pending.map((event) => approvalCard(event, ctx)))
      : card(
          { title: "Queue clear" },
          emptyState("You are all caught up", "Held actions appear here with the exact reasons behind each decision."),
        ),

    resolved.length
      ? card(
          { title: "Recently resolved", sub: "Your decisions are appended to the tamper-evident log." },
          h(
            "div",
            { class: "feed" },
            ...resolved.map((event) =>
              h(
                "div",
                { class: "feed-item" },
                h("div", { class: "feed-icon", "aria-hidden": "true" }, "✓"),
                h(
                  "div",
                  {},
                  h("div", { class: "feed-title" }, event.action.title),
                  h(
                    "div",
                    { class: "feed-meta" },
                    `${event.action.agent} · resolved ${relativeTime(event.resolvedAt ?? event.at)}`,
                  ),
                ),
                statusBadge(event.status),
              ),
            ),
          ),
        )
      : null,
  );
}

/**
 * One held action: provenance, risk, the exact reasons, and the approve/deny
 * controls. Inalienable blocks render without any approve button.
 */
function approvalCard(event, ctx) {
  const { action, result } = event;
  const check = canApprove(result);
  const reasons = result.reasons.slice(0, 5);

  return h(
    "article",
    { class: "approval" + (result.decision === "block" ? " is-block" : ""), "aria-labelledby": `approval-${event.id}` },
    h(
      "div",
      { class: "approval-head" },
      h(
        "div",
        {},
        h(
          "div",
          { class: "row", style: { marginBottom: "6px" } },
          agentChip(action.agent, action.channel),
          action.tainted ? h("span", { class: "badge badge-taint" }, "Untrusted source") : null,
          h("span", { class: "badge badge-neutral" }, `${formatTime(event.at)} · ${relativeTime(event.at)}`),
        ),
        h("h2", { class: "approval-title", id: `approval-${event.id}` }, action.title),
        h("p", { class: "approval-summary" }, action.summary ?? "An agent wants to act on your behalf."),
      ),
      h(
        "div",
        { style: { minWidth: "200px" } },
        h(
          "div",
          { class: "row spread", style: { marginBottom: "4px" } },
          h("span", { class: "tiny muted" }, "Risk score"),
          decisionBadge(result.decision),
        ),
        riskMeter(result.score, result.decision),
      ),
    ),

    h("div", { style: { marginTop: "14px" } }, decisionTrace(event)),

    h(
      "div",
      { class: "approval-grid" },
      h(
        "div",
        { class: "stack", style: { gap: "12px" } },
        metaRows(action),
        action.message ? h("blockquote", { class: "quote" }, `“${action.message}”`) : null,
        h(
          "div",
          {},
          h("div", { class: "tiny muted", style: { marginBottom: "6px" } }, "Detected manipulation signals"),
          signalChips(result.text),
        ),
      ),
      h(
        "div",
        { class: "stack", style: { gap: "10px" } },
        h(
          "h3",
          { class: "tiny", style: { textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--muted-2)" } },
          "Why Custodian decided this",
        ),
        reasons.length
          ? h("ul", { class: "reason-list" }, ...reasons.map(reasonItem))
          : h("p", { class: "muted tiny" }, "No policy rules fired."),
      ),
    ),

    h(
      "details",
      { class: "tiny muted", style: { marginTop: "12px" } },
      h("summary", {}, "Show the risk breakdown"),
      h(
        "ul",
        { style: { margin: "8px 0 0", paddingLeft: "18px" } },
        ...result.breakdown.map((item) => h("li", {}, `${item.label}: +${item.points}`)),
      ),
    ),

    h(
      "div",
      { class: "approval-actions" },
      check.approvable
        ? [
            h(
              "button",
              {
                class: "btn btn-approve",
                type: "button",
                onClick: async () => {
                  const outcome = await ctx.store.resolve(event.id, "approve");
                  ctx.toast(outcome.ok ? `Approved: ${action.title}` : outcome.reason);
                },
              },
              "Approve once",
            ),
            h(
              "button",
              {
                class: "btn btn-deny",
                type: "button",
                onClick: async () => {
                  const outcome = await ctx.store.resolve(event.id, "deny");
                  ctx.toast(outcome.ok ? `Denied: ${action.title}` : outcome.reason);
                },
              },
              "Deny",
            ),
            h("span", { class: "tiny muted" }, "One-time decision. It is never saved as a standing approval."),
          ]
        : h("span", { class: "lock-note" }, "🔒", check.reason),
    ),
  );
}
