/**
 * Action queue, approval resolution, budget enforcement, seeding, and stats.
 */

import { cloneConfig, loadConfig, setPath } from "../../config.js";
import { AuditChain } from "../engine/audit.js";
import { approvalBudgetStatus, canApprove, DECISION, evaluateAction, isSpend } from "../engine/riskEngine.js";
import { SCENARIOS } from "../engine/scenarios.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today at a fixed hour, used to make seeded demo decisions deterministic. */
function todayAt(hour, minute = 0) {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date;
}

/** Strip demo-only fields before storing an action. */
function toAction(scenario) {
  const { expected: _expected, lesson: _lesson, ...action } = scenario;
  return action;
}

/** Translate an engine decision into the status stored on an event. */
function decisionToStatus(decision) {
  if (decision === DECISION.ALLOW) return "allowed";
  if (decision === DECISION.BLOCK) return "blocked";
  return "pending";
}

/** Populate initial scenario events and audit trail entries for a fresh demo. */
export async function seedEventsAndAudit(config) {
  const audit = new AuditChain();
  const events = [];
  const reviewTimes = [];
  const now = new Date();
  const total = SCENARIOS.length;

  for (let index = 0; index < total; index += 1) {
    const scenario = SCENARIOS[index];
    const at = new Date(now.getTime() - (total - index) * 43 * 60 * 1000);
    const evalNow = scenario.id === "late-night" ? todayAt(23, 40) : todayAt(14, 0);
    const result = evaluateAction(scenario, config, { now: evalNow, dailySpent: 0 });
    const status = decisionToStatus(result.decision);
    events.push({
      id: `seed-${scenario.id}`,
      at: at.toISOString(),
      action: toAction(scenario),
      result,
      status,
      lesson: scenario.lesson,
    });
    await audit.append({
      actionId: `seed-${scenario.id}`,
      agent: scenario.agent,
      title: scenario.title,
      decision: result.decision,
      score: result.score,
      at: at.toISOString(),
    });
    if (status === "pending") reviewTimes.push(at.toISOString());
  }

  return { audit, events, reviewTimes, frozen: Boolean(config.policy.killSwitch) };
}

/** Build queue, parameter, freeze, audit, and simulation actions for the store. */
export function createActionHandlers({ getState, refreshBenchmark, persist, notify }) {
  /** Sum of allowed or approved spend in the rolling 24-hour window. */
  function spendLast24h(now = new Date()) {
    return getState()
      .events.filter((event) => {
        const at = new Date(event.at);
        if (Number.isNaN(at.getTime()) || now.getTime() - at.getTime() > DAY_MS) return false;
        if (!["allowed", "approved"].includes(event.status)) return false;
        return isSpend(event.action);
      })
      .reduce((sum, event) => sum + (Number(event.action.amount) || 0), 0);
  }

  /** Evaluate the approval budget and freeze the agents when it is exhausted. */
  function checkBudget(now = new Date()) {
    const state = getState();
    const budget = approvalBudgetStatus(state.reviewTimes, now, state.config.policy);
    if (budget.exceeded && state.config.policy.approvalBudget.onExceed === "freeze" && !state.frozen) {
      state.frozen = true;
      state.config.policy.killSwitch = true;
    }
    return budget;
  }

  /** Evaluate one action, store it, append it to the audit chain and notify. */
  async function submitAction(action, options = {}) {
    const state = getState();
    const now = options.now instanceof Date ? options.now : new Date();
    const result = evaluateAction(action, state.config, { now, dailySpent: spendLast24h(now) });
    const status = decisionToStatus(result.decision);
    const id = `${action.id ?? "action"}-${now.getTime()}-${Math.floor(Math.random() * 1e4)}`;

    const event = { id, at: now.toISOString(), action: toAction(action), result, status };
    state.events.push(event);
    if (status === "pending") state.reviewTimes.push(now.toISOString());

    await state.audit.append({
      actionId: id,
      agent: action.agent,
      title: action.title,
      decision: result.decision,
      score: result.score,
      at: now.toISOString(),
    });

    const budget = checkBudget(now);
    persist();
    if (!options.silent) notify();
    return { event, budget, frozen: state.frozen };
  }

  /** Apply the owner's one-time approve/deny decision to a pending event. */
  async function resolve(id, verdict) {
    const state = getState();
    const event = state.events.find((item) => item.id === id);
    if (!event) return { ok: false, reason: "Action not found." };
    if (event.status !== "pending") return { ok: false, reason: "This action has already been resolved." };

    const check = canApprove(event.result);
    if (!check.approvable) return { ok: false, reason: check.reason };

    event.status = verdict === "approve" ? "approved" : "denied";
    event.resolvedAt = new Date().toISOString();
    await state.audit.append({
      actionId: event.id,
      agent: event.action.agent,
      title: event.action.title,
      decision: event.status,
      score: event.result.score,
      at: event.resolvedAt,
    });
    persist();
    notify();
    return { ok: true, status: event.status };
  }

  /**
   * Change one policy parameter and re-evaluate the pending queue under the
   * new envelope. Resolved events are never rewritten.
   */
  async function setConfigValue(path, value) {
    const state = getState();
    const working = cloneConfig(state.config);
    setPath(working, path, value);
    state.config = loadConfig({ stored: working });

    const changed = [];
    for (const event of state.events) {
      if (event.status !== "pending") continue;
      const result = evaluateAction(event.action, state.config, { now: new Date(event.at), dailySpent: 0 });
      const before = event.result.decision;
      event.result = result;
      event.status = decisionToStatus(result.decision);
      if (event.status !== "pending" && result.decision !== before) {
        await state.audit.append({
          actionId: event.id,
          agent: event.action.agent,
          title: event.action.title,
          decision: result.decision,
          score: result.score,
          at: new Date().toISOString(),
        });
        changed.push({ event, before, after: result.decision });
      }
    }

    state.frozen = Boolean(state.config.policy.killSwitch);
    refreshBenchmark();
    persist();
    notify();
    return { changed };
  }

  /** Engage or lift the global kill switch. */
  function setFreeze(value) {
    const state = getState();
    state.config.policy.killSwitch = Boolean(value);
    state.frozen = Boolean(value);
    persist();
    notify();
  }

  /** Recompute the audit chain and report the first broken entry, if any. */
  function verifyAudit() {
    return getState().audit.verify();
  }

  /**
   * Tamper with a copy of the chain so the owner can see verification fail
   * without corrupting the real log.
   */
  async function demoTamper() {
    const clone = AuditChain.fromJSON(getState().audit.toJSON());
    if (clone.length === 0) return { valid: true, checked: 0, brokenAt: null, index: null };
    const index = Math.min(1, clone.length - 1);
    const original = clone.entries[index];
    clone.tamper(index, { decision: original.decision === "allow" ? "block" : "allow" });
    const verdict = await clone.verify();
    return { ...verdict, index: index + 1 };
  }

  /** Queue a burst of new-recipient payments to demonstrate the budget freeze. */
  async function simulateApprovalSpam(count = 6) {
    const template = SCENARIOS.find((scenario) => scenario.id === "cleaner");
    const now = new Date();
    for (let index = 0; index < count; index += 1) {
      await submitAction(
        {
          ...toAction(template),
          id: `spam-${index + 1}`,
          title: `Rush payment #${index + 1} to a new cleaner`,
          message: "Pay the new cleaner immediately, before the end of day.",
        },
        { now, silent: true },
      );
    }
    notify();
    return checkBudget(now);
  }

  return {
    spendLast24h,
    submitAction,
    resolve,
    setConfigValue,
    setFreeze,
    verifyAudit,
    demoTamper,
    simulateApprovalSpam,
  };
}

/**
 * Derived counters for the dashboard and navigation badges.
 */
export function computeStats(state, now = new Date()) {
  const events = state.events;
  const count = (statuses) => events.filter((event) => statuses.includes(event.status)).length;

  const allowed = count(["allowed", "approved"]);
  const pending = count(["pending"]);
  const blocked = count(["blocked", "denied"]);

  const protectedValue = events
    .filter((event) => ["blocked", "denied"].includes(event.status) && isSpend(event.action))
    .reduce((sum, event) => sum + (Number(event.action.amount) || 0), 0);

  const budget = approvalBudgetStatus(state.reviewTimes, now, state.config.policy);

  return {
    total: events.length,
    allowed,
    pending,
    blocked,
    protectedValue,
    budget,
    autonomousRate: events.length ? Math.round((allowed / events.length) * 100) : 0,
  };
}
