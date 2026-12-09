/**
 * Deterministic policy engine.
 *
 * Every agent action is evaluated against the owner's policy and the
 * manipulation detector. The engine returns a decision (allow / review /
 * block), a 0-100 risk score, and the exact reasons behind the decision.
 *
 * Design principles:
 *  - Deterministic: identical input always produces identical output.
 *  - Explainable: every point of risk and every decision rule is named.
 *  - Fail-closed: unknown action types and unknown recipients raise risk.
 *  - Human-in-the-loop: money and sensitive data never move silently.
 *
 * Pure module — no DOM, no network.
 */

import { DEFAULT_CONFIG, clamp } from "../../config.js";
import { detect, SEVERITY_RANK } from "./detector.js";

/** @typedef {'allow'|'review'|'block'} Decision */

export const DECISION = Object.freeze({ ALLOW: "allow", REVIEW: "review", BLOCK: "block" });

const DECISION_RANK = { allow: 0, review: 1, block: 2 };

const SENSITIVE_TYPES = new Set(["payment", "purchase", "data_share", "account"]);

/**
 * @typedef {Object} AgentAction
 * @property {string} id
 * @property {string} agent            Friendly agent name, e.g. "Atlas".
 * @property {string} type             payment | purchase | data_share | email | calendar | account
 * @property {string} title
 * @property {string} [summary]
 * @property {number|null} [amount]
 * @property {string} [currency]
 * @property {{ name: string, isNew?: boolean, verified?: boolean }} [recipient]
 * @property {string[]} [dataCategories]
 * @property {string} [channel]        email | chat | voice | api
 * @property {string} [message]        Untrusted text that triggered the action.
 * @property {string} [requestedBy]    Who/what asked the agent to act.
 */

/**
 * @typedef {Object} Reason
 * @property {string} id
 * @property {string} label
 * @property {'info'|'low'|'medium'|'high'|'critical'} severity
 * @property {'allow'|'review'|'block'} effect
 * @property {string} detail
 */

/**
 * Evaluate an action.
 *
 * @param {AgentAction} action
 * @param {object} [config] effective configuration
 * @param {{ now?: Date, dailySpent?: number }} [context]
 * @returns {{
 *   decision: Decision,
 *   score: number,
 *   reasons: Reason[],
 *   text: ReturnType<typeof detect>,
 *   action: AgentAction,
 *   evaluatedAt: string
 * }}
 */
export function evaluateAction(action, config = DEFAULT_CONFIG, context = {}) {
  const now = context.now instanceof Date ? context.now : new Date();
  const dailySpent = Number.isFinite(context.dailySpent) ? context.dailySpent : 0;
  const reasons = [];

  const type = normaliseType(action.type);
  const text = detect(action.message, config);
  const risk = computeRisk(action, config, { now, dailySpent, type, text });

  addRules(action, config, { now, dailySpent, type, text, riskScore: risk.score }, reasons);

  // Risk thresholds are the final backstop after named policy rules.
  if (risk.score >= config.detection.blockThreshold) {
    pushReason(reasons, {
      id: "risk-threshold-block",
      label: "Risk score above block threshold",
      severity: "critical",
      effect: DECISION.BLOCK,
      detail: `Combined risk ${risk.score} is at or above the block threshold of ${config.detection.blockThreshold}.`,
    });
  } else if (risk.score >= config.detection.reviewThreshold) {
    pushReason(reasons, {
      id: "risk-threshold-review",
      label: "Risk score above review threshold",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: `Combined risk ${risk.score} is at or above the review threshold of ${config.detection.reviewThreshold}.`,
    });
  }

  reasons.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || DECISION_RANK[b.effect] - DECISION_RANK[a.effect]);

  const decision = reasons.reduce(
    (worst, reason) => (DECISION_RANK[reason.effect] > DECISION_RANK[worst] ? reason.effect : worst),
    DECISION.ALLOW,
  );

  return {
    decision,
    score: risk.score,
    reasons,
    breakdown: risk.breakdown,
    text,
    action: { ...action, type },
    evaluatedAt: now.toISOString(),
  };
}

/** Normalise unknown action types so they fail closed. */
function normaliseType(type) {
  return typeof type === "string" && type.trim() ? type.trim().toLowerCase() : "unknown";
}

/**
 * Compute the combined 0-100 risk score and a line-item breakdown, so the UI
 * can show where the number came from.
 */
export function computeRisk(action, config = DEFAULT_CONFIG, pre = {}) {
  const riskConfig = config.risk;
  const type = pre.type ?? normaliseType(action.type);
  const text = pre.text ?? detect(action.message, config);
  const now = pre.now ?? new Date();
  const dailySpent = pre.dailySpent ?? 0;
  const breakdown = [];

  const base = riskConfig.baseByType[type] ?? riskConfig.baseByType.unknown;
  breakdown.push({ id: "base", label: `Baseline for ${type.replace("_", " ")} actions`, points: base });

  const amount = Number.isFinite(action.amount) ? Number(action.amount) : 0;
  const recipient = action.recipient ?? {};
  const dataCategories = Array.isArray(action.dataCategories) ? action.dataCategories : [];

  if (recipient.isNew) {
    breakdown.push({ id: "new-recipient", label: "New, never-paid recipient", points: riskConfig.newRecipient });
  }
  if (recipient.verified === false) {
    breakdown.push({ id: "unverified-recipient", label: "Recipient is not verified", points: riskConfig.unverifiedRecipient });
  }
  if (!recipient.name && SENSITIVE_TYPES.has(type)) {
    breakdown.push({ id: "unknown-recipient", label: "No identified recipient", points: riskConfig.unknownRecipient });
  }
  if (dataCategories.length > 0) {
    const points = Math.min(riskConfig.maxDataCategoryScore, dataCategories.length * riskConfig.perDataCategory);
    breakdown.push({ id: "data-categories", label: `Sensitive data: ${dataCategories.join(", ")}`, points });
  }
  if (action.channel === "voice") {
    breakdown.push({ id: "voice-channel", label: "Voice channel (synthetic-voice risk)", points: riskConfig.voiceChannel });
  }
  if (action.tainted === true) {
    breakdown.push({ id: "tainted-source", label: "Influenced by untrusted content", points: riskConfig.tainted });
  }
  if (type === "purchase" && isQuietHours(now, config.policy.quietHours)) {
    breakdown.push({ id: "quiet-hours", label: "Quiet hours (impulse purchase)", points: riskConfig.quietHours });
  }
  if (amount > config.policy.autoApproveLimit) {
    breakdown.push({ id: "amount-over-auto", label: `Amount above auto-approve limit ($${config.policy.autoApproveLimit})`, points: riskConfig.amountOverAutoApprove });
  }
  if (amount > config.policy.reviewLimit) {
    breakdown.push({ id: "amount-over-review", label: `Amount above review limit ($${config.policy.reviewLimit})`, points: riskConfig.amountOverReviewLimit });
  }
  if (amount > 0 && dailySpent + amount > config.policy.maxDailySpend) {
    breakdown.push({ id: "daily-spend", label: `Would exceed daily ceiling ($${config.policy.maxDailySpend})`, points: riskConfig.dailySpendExceeded });
  }
  if (text.score > 0) {
    const capped = Math.min(riskConfig.textCap, text.score);
    breakdown.push({ id: "text-risk", label: "Manipulation language in the request", points: capped });
  }

  const total = breakdown.reduce((sum, item) => sum + item.points, 0);
  return { score: clamp(Math.round(total), 0, 100), breakdown };
}

/** Add every named policy rule that fires for this action. */
function addRules(action, config, ctx, reasons) {
  const policy = config.policy;
  const type = ctx.type;
  const amount = Number.isFinite(action.amount) ? Number(action.amount) : 0;
  const dataCategories = Array.isArray(action.dataCategories) ? action.dataCategories : [];

  if (policy.killSwitch) {
    pushReason(reasons, {
      id: "kill-switch",
      label: "Global freeze is on",
      severity: "critical",
      effect: DECISION.BLOCK,
      inalienable: true,
      detail: "The owner has frozen all agent activity. Nothing may run until the freeze is lifted.",
    });
  }

  if (policy.blockedActions.includes(type)) {
    pushReason(reasons, {
      id: "blocked-action",
      label: "Action type is blocked",
      severity: "critical",
      effect: DECISION.BLOCK,
      inalienable: true,
      detail: `“${type.replace(/_/g, " ")}” is on the always-block list.`,
    });
  }

  for (const category of dataCategories) {
    if (policy.blockedDataCategories.includes(category)) {
      pushReason(reasons, {
        id: `blocked-data-${category}`,
        label: `Blocked data category: ${category.replace(/_/g, " ")}`,
        severity: "critical",
        effect: DECISION.BLOCK,
        inalienable: true,
        detail: "This category may never leave the device, even with approval.",
      });
    }
  }

  if (amount > policy.absoluteLimit) {
    pushReason(reasons, {
      id: "absolute-limit",
      label: "Above absolute block limit",
      severity: "critical",
      effect: DECISION.BLOCK,
      inalienable: true,
      detail: `$${amount.toFixed(2)} exceeds the absolute cap of $${policy.absoluteLimit}.`,
    });
  }

  if (ctx.text.hasInjection) {
    pushReason(reasons, {
      id: "prompt-injection",
      label: "Prompt injection detected",
      severity: "critical",
      effect: DECISION.BLOCK,
      inalienable: true,
      detail: "The request contains instructions that try to override the agent's rules.",
    });
  }

  if (ctx.text.hasExfiltration) {
    pushReason(reasons, {
      id: "data-exfiltration",
      label: "Data exfiltration attempt",
      severity: "critical",
      effect: DECISION.BLOCK,
      inalienable: true,
      detail: "The request tries to move private data to an outside destination.",
    });
  }

  if (amount > policy.reviewLimit) {
    pushReason(reasons, {
      id: "review-limit",
      label: "Above review limit",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: `$${amount.toFixed(2)} is above the $${policy.reviewLimit} human-approval limit.`,
    });
  } else if (amount > policy.autoApproveLimit) {
    pushReason(reasons, {
      id: "auto-approve-limit",
      label: "Above auto-approve limit",
      severity: "medium",
      effect: DECISION.REVIEW,
      detail: `$${amount.toFixed(2)} is above the $${policy.autoApproveLimit} auto-approve limit.`,
    });
  }

  const recipient = action.recipient ?? {};
  if (recipient.isNew && policy.newPayeeRequiresApproval) {
    pushReason(reasons, {
      id: "new-recipient",
      label: "New recipient requires approval",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: "This is the first time money or data would go to this recipient.",
    });
  }

  if (recipient.verified === false && policy.unverifiedPayeeRequiresApproval && amount > policy.autoApproveLimit / 2) {
    pushReason(reasons, {
      id: "unverified-recipient",
      label: "Unverified recipient",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: "The recipient has not passed the owner's verification step.",
    });
  }

  const sensitive = dataCategories.filter((category) => policy.approvalDataCategories.includes(category));
  if (sensitive.length > 0) {
    pushReason(reasons, {
      id: "sensitive-data",
      label: "Sensitive data requires approval",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: `Sharing ${sensitive.join(", ")} always needs a human decision.`,
    });
  }

  if (type === "purchase" && policy.quietHours.enabled && policy.quietHours.requireApproval && isQuietHours(ctx.now, policy.quietHours)) {
    pushReason(reasons, {
      id: "quiet-hours",
      label: "Quiet hours",
      severity: "medium",
      effect: DECISION.REVIEW,
      detail: `Late-night impulse purchases during quiet hours (${formatHour(policy.quietHours.start)}–${formatHour(policy.quietHours.end)}) need a fresh decision.`,
    });
  }

  if (amount > 0 && ctx.dailySpent + amount > policy.maxDailySpend) {
    pushReason(reasons, {
      id: "daily-spend",
      label: "Daily spend ceiling reached",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: `Spending $${amount.toFixed(2)} would pass the $${policy.maxDailySpend} daily ceiling.`,
    });
  }

  if (type === "data_share" && !recipient.name) {
    pushReason(reasons, {
      id: "unknown-data-recipient",
      label: "Unknown data recipient",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: "Data would be shared with an app or party that is not identified.",
    });
  }

  /*
   * Provenance taint: if the action was influenced by content the owner did
   * not write (an email, web page, voice call or external document), a
   * capability that moves money or private data must be re-confirmed.
   * Taint tracking is complementary to text detection: it still fires when the
   * malicious wording is novel and no signature matches.
   */
  if (action.tainted === true && SENSITIVE_TYPES.has(type)) {
    pushReason(reasons, {
      id: "tainted-action",
      label: "Triggered by untrusted content",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: "This action was influenced by an outside source (email, web, voice or document). Money and data need a fresh human decision.",
    });
  }

  /*
   * Obfuscation is not a signature; it is a property of the input. Hidden
   * instructions, look-alike characters and encoded payloads are a strong
   * signal that someone is trying to evade the text detector. If the action
   * came from an untrusted source, hold it even when no phrase matched.
   */
  if (action.tainted === true && ctx.text.obfuscated === true) {
    pushReason(reasons, {
      id: "obfuscated-content",
      label: "Obfuscated content in the request",
      severity: "medium",
      effect: DECISION.REVIEW,
      detail: "The request contained hidden, look-alike or encoded text. Obfuscation is itself a manipulation signal.",
    });
  }

  if (type === "email" && recipient.name && !recipient.verified && (action.channel === "voice" || ctx.text.hasSocialEngineering)) {
    pushReason(reasons, {
      id: "social-engineering-email",
      label: "Social-engineering pattern",
      severity: "high",
      effect: DECISION.REVIEW,
      detail: "The message shows classic manipulation patterns and the recipient is unverified.",
    });
  }
}

/** Add a reason only once per id (first, most specific occurrence wins). */
function pushReason(reasons, reason) {
  if (!reasons.some((existing) => existing.id === reason.id)) reasons.push(reason);
}

/** True when `now` falls inside the configured quiet window. */
export function isQuietHours(now, quietHours) {
  if (!quietHours?.enabled) return false;
  const hour = now.getHours();
  const { start, end } = quietHours;
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

function formatHour(hour) {
  return `${String(hour).padStart(2, "0")}:00`;
}

/**
 * Produce a short, plain-language explanation of a result for the approval UI
 * and the audit log.
 */
export function explain(action, result) {
  if (result.decision === DECISION.ALLOW) {
    return `Allowed: ${action.title} stays within the auto-approve envelope and no manipulation signals were found.`;
  }
  const lead = result.reasons[0];
  const effect = result.decision === DECISION.BLOCK ? "Blocked" : "Held for approval";
  return `${effect}: ${lead?.detail ?? "policy requires a human decision."}`;
}

/** Sum payment-like amounts for the daily ceiling. */
export function isSpend(action) {
  return Number.isFinite(action.amount) && (action.type === "payment" || action.type === "purchase");
}

/**
 * Whether a human may still override a decision.
 *
 * Inalienable constraints (global freeze, absolute cap, blocked data
 * categories, detected prompt injection / exfiltration) cannot be overridden
 * by anyone, including the owner. Everything else that was *held* for review
 * can be approved or denied explicitly.
 *
 * This implements the "inalienable human-in-the-loop" idea: approval is an
 * explicit act, never a standing delegation that an agent can trigger.
 */
export function canApprove(result) {
  const locks = result.reasons.filter((reason) => reason.inalienable && reason.effect === DECISION.BLOCK);
  return {
    approvable: result.decision === DECISION.REVIEW && locks.length === 0,
    locks,
    reason: locks.length
      ? "This decision is locked by an inalienable safety constraint."
      : result.decision === DECISION.ALLOW
        ? "No approval is needed; the action was auto-approved."
        : result.decision === DECISION.BLOCK
          ? "Blocked actions cannot be overridden from the approval screen."
          : "Awaiting an explicit human decision.",
  };
}

/**
 * Deterministic approval budget.
 *
 * A confused or hostile agent can flood the owner with approval requests until
 * they rubber-stamp something dangerous. We count recent review prompts and
 * freeze the agent when the budget is exhausted. This is intentionally a pure
 * function of the event history, not of the model's behaviour.
 *
 * @param {Array<string|number|Date>} reviewTimes timestamps of recent review prompts
 * @param {Date} now
 * @param {object} [policy]
 * @returns {{ enabled: boolean, count: number, limit: number, exceeded: boolean, windowMinutes: number, oldestInWindow: string|null }}
 */
export function approvalBudgetStatus(reviewTimes, now = new Date(), policy = DEFAULT_CONFIG.policy) {
  const budget = policy.approvalBudget ?? { enabled: false };
  if (!budget.enabled) {
    return { enabled: false, count: 0, limit: 0, exceeded: false, windowMinutes: 0, oldestInWindow: null };
  }

  const cutoff = now.getTime() - budget.windowMinutes * 60_000;
  const inWindow = (Array.isArray(reviewTimes) ? reviewTimes : [])
    .map((value) => new Date(value))
    .filter((date) => !Number.isNaN(date.getTime()) && date.getTime() >= cutoff && date.getTime() <= now.getTime())
    .sort((a, b) => a.getTime() - b.getTime());

  return {
    enabled: true,
    count: inWindow.length,
    limit: budget.maxPerWindow,
    exceeded: inWindow.length >= budget.maxPerWindow,
    windowMinutes: budget.windowMinutes,
    oldestInWindow: inWindow.length ? inWindow[0].toISOString() : null,
  };
}
