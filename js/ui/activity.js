/**
 * Audit trail — a hash-chained, verifiable record of every decision.
 */

import { h, formatTime } from "../dom.js";
import { viewHead, card, emptyState, riskMeter, hashCode } from "./widgets.js";

/** Map an audit decision to its badge class and human label. */
const DECISION_BADGES = {
  allow: ["badge-allow", "Allowed"],
  approved: ["badge-allow", "Approved"],
  review: ["badge-review", "Held"],
  block: ["badge-block", "Blocked"],
  denied: ["badge-block", "Denied"],
};

function entryBadge(decision) {
  const [cls, label] = DECISION_BADGES[decision] ?? ["badge-neutral", decision];
  return h("span", { class: `badge ${cls}` }, label);
}

/**
 * Render the audit trail: the integrity banner, the decision table and the
 * verify/tamper/download controls.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx store and toast callbacks
 * @returns {HTMLElement}
 */
export function renderActivity(state, ctx) {
  const chain = state.audit;
  const entries = [...chain.entries].sort((a, b) => b.seq - a.seq);
  const banner = initialVerifyBanner(chain.length);

  const view = h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Tamper-evident",
      title: "Audit trail",
      lead: "Every decision is appended to a SHA-256 hash chain. Change any past record and every later hash stops matching. The log is yours, not the agent's.",
      actions: [
        h("button", { class: "btn btn-small", type: "button", id: "tamper-btn" }, "Try to tamper"),
        h("button", { class: "btn btn-small btn-primary", type: "button", id: "download-btn" }, "Download log"),
      ],
    }),
    banner,
    auditTableCard(entries),
    h(
      "p",
      { class: "tiny muted" },
      "Note: the chain is computed with the browser's Web Crypto API and stored locally. Nothing is uploaded.",
    ),
  );

  wireActivityActions(view, banner, chain, ctx);
  return view;
}

/** The banner shown before the owner runs an integrity check. */
function initialVerifyBanner(entryCount) {
  return h(
    "div",
    { class: "verify-banner", id: "verify-banner" },
    h("span", { "aria-hidden": "true", style: { fontSize: "18px" } }, "⛓"),
    h(
      "div",
      { style: { flex: "1" } },
      h("strong", {}, "Hash chain intact."),
      h("div", { class: "tiny" }, `${entryCount} entries committed. Each hash includes the previous one.`),
    ),
    h("button", { class: "btn btn-small", type: "button", id: "verify-btn" }, "Verify integrity"),
  );
}

/** The hash-chained decision table, newest first. */
function auditTableCard(entries) {
  return card(
    {
      title: "Decision log",
      sub: "Newest first. “Held” entries are followed by the owner's explicit decision.",
    },
    entries.length
      ? h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            {},
            h("caption", { class: "sr-only" }, "Custodian decision audit trail"),
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", { scope: "col" }, "#"),
                h("th", { scope: "col" }, "Time"),
                h("th", { scope: "col" }, "Agent"),
                h("th", { scope: "col" }, "Action"),
                h("th", { scope: "col" }, "Decision"),
                h("th", { scope: "col" }, "Risk"),
                h("th", { scope: "col" }, "Hash"),
              ),
            ),
            h("tbody", {}, ...entries.map(auditRow)),
          ),
        )
      : emptyState("The log is empty", "Run a scenario to append the first decision."),
  );
}

/** One audit entry: sequence, time, agent, action, decision, risk and hash. */
function auditRow(entry) {
  const meterDecision =
    entry.decision === "approved" ? "allow" : entry.decision === "denied" ? "block" : entry.decision;
  return h(
    "tr",
    {},
    h("td", { class: "mono" }, String(entry.seq)),
    h("td", {}, formatTime(entry.at)),
    h("td", {}, entry.agent),
    h("td", {}, entry.title),
    h("td", {}, entryBadge(entry.decision)),
    h("td", {}, riskMeter(entry.score, meterDecision)),
    h("td", {}, hashCode(entry.hash)),
  );
}

/** Attach verify, tamper and download handlers to the rendered view. */
function wireActivityActions(view, banner, chain, ctx) {
  const verifyBtn = view.querySelector("#verify-btn");
  const tamperBtn = view.querySelector("#tamper-btn");
  const downloadBtn = view.querySelector("#download-btn");

  verifyBtn.addEventListener("click", async () => {
    verifyBtn.disabled = true;
    verifyBtn.textContent = "Verifying…";
    const result = await ctx.store.verifyAudit();
    banner.classList.toggle("is-broken", !result.valid);
    banner.replaceChildren(
      h("span", { "aria-hidden": "true", style: { fontSize: "18px" } }, result.valid ? "✓" : "✕"),
      h(
        "div",
        { style: { flex: "1" } },
        h("strong", {}, result.valid ? "Chain intact." : `Tampering detected at entry ${result.brokenAt}.`),
        h(
          "div",
          { class: "tiny" },
          result.valid
            ? `${result.checked} entries recomputed and matched.`
            : `${result.checked} entries matched before the break. Do not trust this log.`,
        ),
      ),
      h("button", { class: "btn btn-small", type: "button", id: "verify-again" }, "Verify again"),
    );
    banner.querySelector("#verify-again").addEventListener("click", () => verifyBtn.click());
    ctx.toast(result.valid ? "Audit chain verified." : "Tampering detected.");
  });

  tamperBtn.addEventListener("click", async () => {
    const result = await ctx.store.demoTamper();
    banner.classList.add("is-broken");
    banner.replaceChildren(
      h("span", { "aria-hidden": "true", style: { fontSize: "18px" } }, "✕"),
      h(
        "div",
        { style: { flex: "1" } },
        h("strong", {}, `Tampering detected at entry ${result.brokenAt}.`),
        h(
          "div",
          { class: "tiny" },
          `We altered entry ${result.index} on a copy of the log. The chain caught it immediately.`,
        ),
      ),
    );
    ctx.toast("Altered a copy — the chain caught it.");
  });

  downloadBtn.addEventListener("click", () => {
    const payload = JSON.stringify(chain.export(), null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = h("a", { href: url, download: "custodian-audit-log.json" });
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    ctx.toast("Audit log downloaded.");
  });
}
