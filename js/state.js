/**
 * Application state and domain actions.
 *
 * This is the seam between the pure engine and the UI. It owns the current
 * policy, the queue of agent actions, the human-approval budget, the global
 * freeze and the hash-chained audit log, and it persists everything locally.
 */

import { loadConfig, cloneConfig, setPath, DEFAULT_CONFIG } from "../config.js";
import {
  evaluateAction,
  approvalBudgetStatus,
  canApprove,
  isSpend,
  DECISION,
} from "./engine/policy.js";
import { AuditChain } from "./engine/audit.js";
import { SCENARIOS } from "./engine/scenarios.js";
import { loadState, saveState, clearState } from "./storage.js";
import { runBenchmark } from "./engine/benchmark.js";
import { compilePolicy, DEFAULT_POLICY_SOURCE } from "./engine/policyLang.js";
import { generateOwnerKey, issueGrant, attenuate, signGrant, verifyPassport } from "./engine/capabilities.js";
import { getPlan, runPlan, resumePlan } from "./engine/runtime.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today at a fixed hour, used to make seeded demo decisions deterministic. */
function todayAt(hour, minute = 0) {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date;
}

/** Strip demo-only fields before storing an action. */
function toAction(scenario) {
  const { expected, lesson, ...action } = scenario;
  return action;
}

/**
 * The four agents and the authority the owner grants each one. These are
 * intentionally narrow: an agent should be able to do its job and nothing else.
 */
export function defaultPassportSpecs() {
  return [
    {
      subject: "Atlas",
      capabilities: [
        { verb: "pay", maxAmount: 1000, recipients: ["bluebird coffee", "riverside apartments", "streamly"] },
        { verb: "calendar" },
        { verb: "read_email" },
        { verb: "search_web" },
      ],
    },
    {
      subject: "Ember",
      capabilities: [
        { verb: "send_email" },
        { verb: "read_email" },
      ],
    },
    {
      subject: "Nova",
      capabilities: [
        { verb: "purchase", maxAmount: 100 },
        { verb: "search_web" },
      ],
    },
    {
      subject: "Sage",
      capabilities: [
        { verb: "read_email" },
        { verb: "share_data", categories: ["photos"] },
      ],
    },
  ];
}

/**
 * Create the application store.
 * @returns {ReturnType<typeof buildStore>}
 */
export function createStore() {
  return buildStore();
}

function buildStore() {
  /** @type {{ config: any, events: any[], audit: AuditChain, reviewTimes: string[], frozen: boolean, hydrated: boolean, owner: any, passports: Record<string, any>, passportChecks: Record<string, any>, policySource: string, policyErrors: any[], compiledPolicy: any, runs: any[], benchmark: any }} */
  let state = {
    config: cloneConfig(DEFAULT_CONFIG),
    events: [],
    audit: new AuditChain(),
    reviewTimes: [],
    frozen: false,
    hydrated: false,
    owner: null,
    passports: {},
    passportChecks: {},
    policySource: DEFAULT_POLICY_SOURCE,
    policyDraft: DEFAULT_POLICY_SOURCE,
    policyErrors: [],
    compiledPolicy: null,
    runs: [],
    benchmark: null,
  };

  const listeners = new Set();
  const notify = () => listeners.forEach((listener) => listener(state));

  function persist() {
    saveState({
      config: state.config,
      events: state.events,
      audit: state.audit.toJSON(),
      reviewTimes: state.reviewTimes,
      frozen: state.frozen,
      owner: state.owner,
      passports: state.passports,
      policySource: state.policySource,
      policyDraft: state.policyDraft,
      runs: state.runs,
    });
  }

  /** Create the owner key and sign one passport per agent. */
  async function setupKernel() {
    const owner = await generateOwnerKey();
    const passports = {};
    for (const spec of defaultPassportSpecs()) {
      const payload = issueGrant({ ...spec, ttlMinutes: 60 * 24 });
      passports[spec.subject] = await signGrant(payload, owner.privateKeyJwk, owner.publicKeyJwk, owner.keyId);
    }
    state.owner = owner;
    state.passports = passports;
  }

  /** Compile the current policy source; on failure keep the last good build. */
  function compileCurrent() {
    const result = compilePolicy(state.policySource);
    if (result.ok) {
      state.compiledPolicy = result.compiled;
      state.policyErrors = [];
    } else {
      state.policyErrors = result.errors;
    }
    return result;
  }

  /** Verify every passport offline and cache the verdict for the UI. */
  async function verifyPassports() {
    const checks = {};
    for (const [agent, passport] of Object.entries(state.passports)) {
      checks[agent] = await verifyPassport(passport, {
        expectedKeyId: state.owner?.keyId,
      });
    }
    state.passportChecks = checks;
    return checks;
  }

  /** Keep an unsaved draft across navigation without recompiling. */
  function setPolicyDraft(source) {
    state.policyDraft = String(source ?? "");
    persist();
  }

  /** Replace the policy source. Invalid source is reported, never applied. */
  async function setPolicySource(source) {
    state.policyDraft = String(source ?? "");
    state.policySource = state.policyDraft;
    const result = compileCurrent();
    if (!result.ok) {
      state.policySource = state.compiledPolicy?.source ?? state.policySource;
      state.policyErrors = result.errors;
      persist();
      notify();
      return result;
    }
    persist();
    notify();
    return result;
  }

  /** Restore the shipped policy. */
  async function resetPolicySource() {
    state.policySource = DEFAULT_POLICY_SOURCE;
    state.policyDraft = DEFAULT_POLICY_SOURCE;
    compileCurrent();
    persist();
    notify();
    return state.compiledPolicy;
  }

  /** Options shared by runPlan and resumePlan. */
  function runOptions(agent, now = new Date()) {
    const passport = state.passports[agent] ?? null;
    const check = state.passportChecks[agent];
    const budget = approvalBudgetStatus(state.reviewTimes, now, state.config.policy);
    return {
      config: state.config,
      compiledPolicy: state.compiledPolicy,
      passport,
      passportValid: check ? check.valid : Boolean(passport),
      passportReason: check?.reason,
      now,
      budget,
    };
  }

  /** Log every step of a run into the hash-chained audit trail. */
  async function auditRun(run) {
    for (const step of run.steps) {
      await state.audit.append({
        actionId: `${run.id}:${step.stepId}`,
        agent: step.agent,
        title: step.title,
        decision: step.decision,
        score: step.score,
        at: new Date().toISOString(),
      });
    }
  }

  /** Execute a demo plan end-to-end against the live kernel. */
  async function runDemo(planId) {
    const plan = getPlan(planId);
    if (!plan) return { ok: false, reason: "Unknown plan." };
    await verifyPassports();
    const run = runPlan(plan, runOptions(plan.agent));
    state.runs = [run, ...state.runs].slice(0, 24);
    await auditRun(run);
    persist();
    notify();
    return { ok: true, run };
  }

  /** Approve or deny the gate of a paused run. */
  async function resumeRun(runId, decision) {
    const index = state.runs.findIndex((run) => run.id === runId);
    if (index < 0) return { ok: false, reason: "Run not found." };
    const current = state.runs[index];
    if (current.status !== "paused") return { ok: false, reason: "This run is not waiting for a decision." };
    await verifyPassports();
    const next = resumePlan(current, decision, runOptions(current.agent));
    state.runs[index] = { ...next, id: current.id };
    if (decision === "approve") {
      await auditRun(next);
    } else {
      await state.audit.append({
        actionId: `${current.id}:${current.gate.stepId}`,
        agent: current.agent,
        title: current.gate.title,
        decision: "denied",
        score: current.gate.factors?.[0]?.score ?? 0,
        at: new Date().toISOString(),
      });
    }
    persist();
    notify();
    return { ok: true, run: state.runs[index] };
  }

  /** Drop finished runs from the console. */
  function clearRuns() {
    state.runs = [];
    persist();
    notify();
  }

  /** Try to derive a narrower grant; returns the engine's verdict unchanged. */
  function attenuatePassport(agent, request, now = new Date()) {
    const passport = state.passports[agent];
    if (!passport) return { ok: false, grant: null, violations: ["No passport for that agent."] };
    return attenuate(passport.payload, request, now);
  }

  /** Recompute the adversarial benchmark for the current configuration. */
  function refreshBenchmark() {
    state.benchmark = runBenchmark({ config: state.config, now: new Date("2026-12-08T14:00:00") });
    return state.benchmark;
  }

  async function seed() {
    const config = state.config;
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
      const status = result.decision === DECISION.ALLOW ? "allowed" : result.decision === DECISION.BLOCK ? "blocked" : "pending";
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

    state.audit = audit;
    state.events = events;
    state.reviewTimes = reviewTimes;
    state.frozen = Boolean(config.policy.killSwitch);
  }

  /** Load from storage or seed the demo. */
  async function init() {
    const saved = loadState();
    if (saved && Array.isArray(saved.events) && saved.events.length > 0) {
      state.config = loadConfig({ search: window.location.search, stored: saved.config });
      state.events = saved.events;
      state.audit = AuditChain.fromJSON(saved.audit);
      state.reviewTimes = Array.isArray(saved.reviewTimes) ? saved.reviewTimes : [];
      state.frozen = Boolean(saved.frozen ?? state.config.policy.killSwitch);
      state.config.policy.killSwitch = state.frozen;
      state.owner = saved.owner ?? null;
      state.passports = saved.passports && typeof saved.passports === "object" ? saved.passports : {};
      state.policySource = typeof saved.policySource === "string" && saved.policySource.trim()
        ? saved.policySource
        : DEFAULT_POLICY_SOURCE;
      state.policyDraft = typeof saved.policyDraft === "string" && saved.policyDraft.trim()
        ? saved.policyDraft
        : state.policySource;
      state.runs = Array.isArray(saved.runs) ? saved.runs : [];
    } else {
      state.config = loadConfig({ search: window.location.search });
      await seed();
    }

    if (!state.owner || Object.keys(state.passports).length === 0) {
      await setupKernel();
    }
    compileCurrent();
    refreshBenchmark();
    await verifyPassports();
    state.hydrated = true;
    persist();
    notify();
    return state;
  }

  /** Total spend in the last 24 hours that was allowed or approved. */
  function spendLast24h(now = new Date()) {
    return state.events
      .filter((event) => {
        const at = new Date(event.at);
        if (Number.isNaN(at.getTime()) || now.getTime() - at.getTime() > DAY_MS) return false;
        if (!["allowed", "approved"].includes(event.status)) return false;
        return isSpend(event.action);
      })
      .reduce((sum, event) => sum + (Number(event.action.amount) || 0), 0);
  }

  /** Guard against approval spamming. */
  function checkBudget(now = new Date()) {
    const budget = approvalBudgetStatus(state.reviewTimes, now, state.config.policy);
    if (budget.exceeded && state.config.policy.approvalBudget.onExceed === "freeze" && !state.frozen) {
      state.frozen = true;
      state.config.policy.killSwitch = true;
    }
    return budget;
  }

  /**
   * Evaluate and enqueue a new agent action.
   * @param {object} action
   * @param {{ now?: Date, silent?: boolean }} [options]
   */
  async function submitAction(action, options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const result = evaluateAction(action, state.config, { now, dailySpent: spendLast24h(now) });
    const status = result.decision === DECISION.ALLOW ? "allowed" : result.decision === DECISION.BLOCK ? "blocked" : "pending";
    const id = `${action.id ?? "action"}-${now.getTime()}-${Math.floor(Math.random() * 1e4)}`;

    const event = {
      id,
      at: now.toISOString(),
      action: toAction(action),
      result,
      status,
    };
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

  /**
   * Approve or deny a held action. Inalienable blocks cannot be resolved.
   * @param {string} id
   * @param {'approve'|'deny'} verdict
   */
  async function resolve(id, verdict) {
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
   * Update a policy parameter, then re-run every still-pending action so the
   * queue reflects the new envelope immediately.
   */
  async function setConfigValue(path, value) {
    const working = cloneConfig(state.config);
    setPath(working, path, value);
    state.config = loadConfig({ stored: working });

    const changed = [];
    for (const event of state.events) {
      if (event.status !== "pending") continue;
      const result = evaluateAction(event.action, state.config, { now: new Date(event.at), dailySpent: 0 });
      const before = event.result.decision;
      event.result = result;
      if (result.decision === DECISION.ALLOW) event.status = "allowed";
      else if (result.decision === DECISION.BLOCK) event.status = "blocked";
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

  /** Flip the global freeze. */
  function setFreeze(value) {
    state.config.policy.killSwitch = Boolean(value);
    state.frozen = Boolean(value);
    persist();
    notify();
  }

  /** Verify the audit chain. */
  function verifyAudit() {
    return state.audit.verify();
  }

  /** Tamper with a copy of the chain to prove detection works. */
  async function demoTamper() {
    const clone = AuditChain.fromJSON(state.audit.toJSON());
    if (clone.length === 0) return { valid: true, checked: 0, brokenAt: null, index: null };
    const index = Math.min(1, clone.length - 1);
    const original = clone.entries[index];
    clone.tamper(index, { decision: original.decision === "allow" ? "block" : "allow" });
    const verdict = await clone.verify();
    return { ...verdict, index: index + 1 };
  }

  /** Generate several held requests quickly to demonstrate the approval budget. */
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

  /** Clear storage and rebuild the demo. */
  async function reset() {
    clearState();
    state.config = loadConfig({ search: window.location.search });
    state.events = [];
    state.audit = new AuditChain();
    state.reviewTimes = [];
    state.frozen = false;
    state.runs = [];
    state.policySource = DEFAULT_POLICY_SOURCE;
    state.policyDraft = DEFAULT_POLICY_SOURCE;
    state.policyErrors = [];
    await setupKernel();
    compileCurrent();
    refreshBenchmark();
    await verifyPassports();
    await seed();
    persist();
    notify();
  }

  function getState() {
    return state;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    init,
    getState,
    subscribe,
    submitAction,
    resolve,
    setConfigValue,
    setFreeze,
    verifyAudit,
    demoTamper,
    simulateApprovalSpam,
    reset,
    spendLast24h,
    setPolicySource,
    setPolicyDraft,
    resetPolicySource,
    runDemo,
    resumeRun,
    clearRuns,
    refreshBenchmark,
    verifyPassports,
    attenuatePassport,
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

export { DEFAULT_CONFIG };
