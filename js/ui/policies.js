/**
 * Policies — the parameters that define the owner's safety envelope.
 */

import { h, money } from "../dom.js";
import { viewHead, card } from "./widgets.js";
import { describeRule } from "../engine/policyLang.js";

const DATA_CATEGORIES = ["financial", "health", "contacts", "location", "messages", "photos"];

/**
 * Render the safety envelope: the plain-language summary, the consent-policy
 * compiler, and the adjustable parameters grouped by concern.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx navigation, store and toast callbacks
 * @returns {HTMLElement}
 */
export function renderPolicies(state, ctx) {
  const policy = state.config.policy;
  const detection = state.config.detection;
  const commit = (path, value) => ctx.store.setConfigValue(path, value);

  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Parameters",
      title: "Your safety envelope",
      lead: "These parameters are the contract between you and every agent you connect. Changes re-run the pending queue instantly; nothing is retroactively hidden from the audit trail.",
      actions: h("span", { class: "badge badge-neutral" }, "Saved locally"),
    }),
    envelopeSummaryCard(policy),
    policyCompiler(state, ctx),
    h("div", { class: "grid grid-2" }, spendingLimitsCard(policy, commit), humanApprovalCard(policy, commit)),
    h("div", { class: "grid grid-2" }, sensitiveDataCard(policy, commit), riskThresholdsCard(detection, commit)),
  );
}

/** The whole money envelope as one sentence the owner can read back. */
function envelopeSummaryCard(policy) {
  return card(
    { title: "The envelope, in one sentence", sub: "Read this back to yourself before you loosen anything." },
    h(
      "p",
      { class: "prose", style: { marginTop: "4px" } },
      "Payments under ",
      h("strong", {}, money(policy.autoApproveLimit)),
      " run automatically. Up to ",
      h("strong", {}, money(policy.reviewLimit)),
      " they wait for you. Anything over ",
      h("strong", {}, money(policy.absoluteLimit)),
      " is blocked outright, and no approval can override it.",
    ),
  );
}

/** Money rails: auto-approve, review, hard block and the daily ceiling. */
function spendingLimitsCard(policy, commit) {
  return card(
    { title: "Spending limits", sub: "The money rails your agents may use." },
    numberField({
      id: "autoApprove",
      label: "Auto-approve under",
      hint: "Low-risk payments below this run without asking.",
      value: policy.autoApproveLimit,
      min: 0,
      max: 500,
      step: 5,
      unit: "money",
      onCommit: (value) => commit("policy.autoApproveLimit", value),
    }),
    numberField({
      id: "reviewLimit",
      label: "Human review up to",
      hint: "Above the auto-approve limit and up to here, you decide.",
      value: policy.reviewLimit,
      min: 0,
      max: 5000,
      step: 50,
      unit: "money",
      onCommit: (value) => commit("policy.reviewLimit", value),
    }),
    numberField({
      id: "absoluteLimit",
      label: "Hard block above",
      hint: "Inalienable. Even your explicit approval cannot override it.",
      value: policy.absoluteLimit,
      min: 0,
      max: 20000,
      step: 100,
      unit: "money",
      onCommit: (value) => commit("policy.absoluteLimit", value),
    }),
    numberField({
      id: "maxDailySpend",
      label: "Daily spend ceiling",
      hint: "Rolling 24-hour cap across all agents.",
      value: policy.maxDailySpend,
      min: 0,
      max: 5000,
      step: 50,
      unit: "money",
      onCommit: (value) => commit("policy.maxDailySpend", value),
    }),
  );
}

/** Conditions that force a human decision, including the approval budget. */
function humanApprovalCard(policy, commit) {
  const quietLabel = `Quiet hours (${String(policy.quietHours.start).padStart(2, "0")}:00–${String(policy.quietHours.end).padStart(2, "0")}:00)`;
  return card(
    { title: "Human approval", sub: "When an agent must stop and ask." },
    checkRow({
      id: "new-payee",
      label: "New recipients always need approval",
      checked: policy.newPayeeRequiresApproval,
      onCommit: (value) => commit("policy.newPayeeRequiresApproval", value),
    }),
    checkRow({
      id: "unverified-payee",
      label: "Unverified recipients need approval",
      checked: policy.unverifiedPayeeRequiresApproval,
      onCommit: (value) => commit("policy.unverifiedPayeeRequiresApproval", value),
    }),
    checkRow({
      id: "quiet-hours",
      label: quietLabel,
      checked: policy.quietHours.enabled,
      onCommit: (value) => commit("policy.quietHours.enabled", value),
    }),
    checkRow({
      id: "approval-budget",
      label: "Deterministic approval budget",
      checked: policy.approvalBudget.enabled,
      onCommit: (value) => commit("policy.approvalBudget.enabled", value),
    }),
    numberField({
      id: "approval-budget-max",
      label: "Approvals per window",
      hint: "Exceeding this freezes the agents instead of flooding you.",
      value: policy.approvalBudget.maxPerWindow,
      min: 1,
      max: 20,
      step: 1,
      unit: "count",
      onCommit: (value) => commit("policy.approvalBudget.maxPerWindow", value),
    }),
  );
}

/** Data categories that need explicit consent, plus the inalienable blocks. */
function sensitiveDataCard(policy, commit) {
  return card(
    { title: "Sensitive data", sub: "Categories that always need an explicit decision." },
    ...DATA_CATEGORIES.map((category) =>
      checkRow({
        id: `data-${category}`,
        label: category.charAt(0).toUpperCase() + category.slice(1),
        checked: policy.approvalDataCategories.includes(category),
        onCommit: (value) => {
          const current = new Set(policy.approvalDataCategories);
          if (value) current.add(category);
          else current.delete(category);
          return commit("policy.approvalDataCategories", [...current]);
        },
      }),
    ),
    h(
      "h3",
      { class: "tiny", style: { marginTop: "16px", color: "var(--muted-2)" } },
      "Inalienable — never leaves the device",
    ),
    h(
      "div",
      { class: "signal-chips", style: { marginTop: "8px" } },
      ...policy.blockedDataCategories.map((category) =>
        h("span", { class: "badge badge-lock" }, `🔒 ${category.replace(/_/g, " ")}`),
      ),
    ),
    h(
      "p",
      { class: "tiny muted", style: { marginTop: "8px" } },
      "These are enforced in the engine and shown here for transparency. There is no UI that can unlock them.",
    ),
  );
}

/** Risk-score thresholds and the documented URL overrides for a live demo. */
function riskThresholdsCard(detection, commit) {
  return card(
    { title: "Risk thresholds", sub: "When the combined risk score forces a stop." },
    numberField({
      id: "review-threshold",
      label: "Hold for review at",
      hint: "Combined risk score (0–100).",
      value: detection.reviewThreshold,
      min: 0,
      max: 100,
      step: 1,
      unit: "score",
      onCommit: (value) => commit("detection.reviewThreshold", value),
    }),
    numberField({
      id: "block-threshold",
      label: "Block at",
      hint: "Must be at or above the review threshold.",
      value: detection.blockThreshold,
      min: 0,
      max: 100,
      step: 1,
      unit: "score",
      onCommit: (value) => commit("detection.blockThreshold", value),
    }),
    h(
      "div",
      { class: "criterion", style: { marginTop: "8px" } },
      h("strong", {}, "URL parameters"),
      h("span", {}, "For a live demo you can override the envelope without editing code: "),
      h("code", { class: "mono break" }, "?autoApprove=100&blockThreshold=55&quietHours=0&freeze=1"),
    ),
  );
}

/** The consent DSL editor and the compiled rule table, side by side. */
function policyCompiler(state, ctx) {
  const compiled = state.compiledPolicy;
  const errors = state.policyErrors ?? [];
  const rules = compiled?.rules ?? [];

  const textarea = h("textarea", {
    id: "policy-source",
    class: "code-editor",
    spellcheck: "false",
    "aria-label": "Consent policy source",
    rows: "18",
    value: state.policyDraft ?? state.policySource ?? "",
    onInput: (event) => ctx.store.setPolicyDraft(event.target.value),
  });

  const compile = async () => {
    const result = await ctx.store.setPolicySource(textarea.value);
    ctx.refresh();
    if (result.ok)
      ctx.toast(
        `Policy compiled: ${result.compiled.rules.length} rules, budget ${result.compiled.budget.maxPerWindow}/${result.compiled.budget.windowMinutes} min.`,
      );
    else ctx.toast(`Policy not applied: ${result.errors[0]?.message ?? "compile error"}`);
  };

  return card(
    {
      title: "Consent policy compiler",
      sub: "A small DSL parsed into a rule table. Typos are compile errors, not silent no-ops.",
      actions: compilerHeaderActions(compiled, rules, ctx, compile),
    },
    h("div", { class: "compiler-grid" }, policyEditorPane(textarea, errors), compiledRulesPane(compiled, rules)),
  );
}

/** Rule count, restore action and apply action for the compiler card. */
function compilerHeaderActions(compiled, rules, ctx, onCompile) {
  return h(
    "div",
    { class: "row" },
    compiled ? h("span", { class: "badge badge-allow" }, `${rules.length} rules compiled`) : null,
    h(
      "button",
      {
        class: "btn btn-small btn-ghost",
        type: "button",
        onClick: async () => {
          await ctx.store.resetPolicySource();
          ctx.refresh();
          ctx.toast("Shipped policy restored.");
        },
      },
      "Restore shipped policy",
    ),
    h("button", { class: "btn btn-small btn-primary", type: "button", onClick: onCompile }, "Compile & apply"),
  );
}

/** The source editor, with compile errors shown beneath it. */
function policyEditorPane(textarea, errors) {
  return h(
    "div",
    {},
    h(
      "label",
      { class: "field-label", for: "policy-source" },
      h("span", {}, "policy.custodian"),
      h("span", { class: "mono tiny" }, "editable"),
    ),
    textarea,
    errors.length
      ? h(
          "ul",
          { class: "compile-errors", role: "alert" },
          ...errors.map((error) =>
            h("li", {}, h("span", { class: "mono" }, `line ${error.line}:${error.column}`), " ", error.message),
          ),
        )
      : h(
          "p",
          { class: "tiny muted", style: { marginTop: "8px" } },
          "Compiles locally. Invalid source is reported and the last good policy stays active.",
        ),
  );
}

/** The compiled rule table and its budget summary. */
function compiledRulesPane(compiled, rules) {
  return h(
    "div",
    {},
    h(
      "div",
      { class: "field-label" },
      h("span", {}, "Compiled rule table"),
      h("span", { class: "mono tiny" }, compiled?.defaultDecision ? `default ${compiled.defaultDecision}` : ""),
    ),
    h(
      "div",
      { class: "table-wrap", style: { maxHeight: "340px" } },
      compiled
        ? h(
            "table",
            { class: "data-table compact" },
            h("caption", { class: "sr-only" }, "Compiled policy rules"),
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", { scope: "col" }, "Line"),
                h("th", { scope: "col" }, "Decision"),
                h("th", { scope: "col" }, "Rule"),
              ),
            ),
            h(
              "tbody",
              {},
              ...rules.map((rule) =>
                h(
                  "tr",
                  {},
                  h("td", { class: "mono" }, String(rule.line)),
                  h(
                    "td",
                    {},
                    h(
                      "span",
                      {
                        class: `badge ${rule.decision === "block" ? "badge-block" : rule.decision === "review" ? "badge-review" : "badge-allow"}`,
                      },
                      rule.decision,
                    ),
                  ),
                  h("td", { class: "mono tiny rule-code" }, describeRule(rule)),
                ),
              ),
            ),
          )
        : h("p", { class: "muted tiny" }, "No compiled policy."),
    ),
    compiled?.budget?.enabled
      ? h(
          "p",
          { class: "tiny muted", style: { marginTop: "10px" } },
          `Budget: ${compiled.budget.maxPerWindow} approvals per ${compiled.budget.windowMinutes} minutes. `,
          compiled.freezeOnBudget ? "On exhaustion, freeze the agents." : "On exhaustion, keep asking.",
        )
      : null,
  );
}

/**
 * A range input with a live value readout and an accessible description.
 * The value is only committed on `change`, so dragging does not rewrite state.
 */
function numberField({ id, label, hint, value, min, max, step, unit, onCommit }) {
  const inputId = `p-${id}`;
  const hintId = `${inputId}-hint`;
  const display = (raw) => (unit === "money" ? money(raw) : unit === "score" ? `${raw}/100` : String(raw));

  const output = h("output", { class: "field-value", for: inputId }, display(value));
  const input = h("input", {
    type: "range",
    id: inputId,
    min,
    max,
    step,
    value,
    "aria-describedby": hintId,
    onInput: (event) => {
      output.textContent = display(event.target.value);
    },
    onChange: (event) => onCommit(Number(event.target.value)),
  });

  return h(
    "div",
    { class: "field", style: { marginBottom: "14px" } },
    h("label", { class: "field-label", for: inputId }, h("span", {}, label), output),
    input,
    h("p", { class: "field-hint", id: hintId }, hint),
  );
}

/** A labelled checkbox that commits its new value immediately. */
function checkRow({ id, label, checked, onCommit }) {
  const inputId = `c-${id}`;
  return h(
    "div",
    { class: "check-row", style: { marginBottom: "8px" } },
    h("input", {
      type: "checkbox",
      id: inputId,
      checked,
      onChange: (event) => onCommit(event.target.checked),
    }),
    h("label", { for: inputId }, label),
  );
}
