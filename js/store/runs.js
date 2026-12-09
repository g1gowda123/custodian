/**
 * Multi-step agent runtime actions for the store.
 */

import { approvalBudgetStatus } from "../engine/riskEngine.js";
import { getPlan, runPlan, resumePlan } from "../engine/runtime.js";

/** Build options shared by runPlan and resumePlan. */
function buildRunOptions(state, agent, now = new Date()) {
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

/** Append every step of a run to the hash-chained audit trail. */
async function appendRunAudit(audit, run) {
  for (const step of run.steps) {
    await audit.append({
      actionId: `${run.id}:${step.stepId}`,
      agent: step.agent,
      title: step.title,
      decision: step.decision,
      score: step.score,
      at: new Date().toISOString(),
    });
  }
}

/** Build runtime execution actions bound to a store context. */
export function createRunActions({ getState, verifyPassports, persist, notify }) {
  async function runDemo(planId) {
    const plan = getPlan(planId);
    if (!plan) return { ok: false, reason: "Unknown plan." };
    await verifyPassports();
    const state = getState();
    const run = runPlan(plan, buildRunOptions(state, plan.agent));
    state.runs = [run, ...state.runs].slice(0, 24);
    await appendRunAudit(state.audit, run);
    persist();
    notify();
    return { ok: true, run };
  }

  async function resumeRun(runId, decision) {
    const state = getState();
    const index = state.runs.findIndex((run) => run.id === runId);
    if (index < 0) return { ok: false, reason: "Run not found." };
    const current = state.runs[index];
    if (current.status !== "paused") return { ok: false, reason: "This run is not waiting for a decision." };
    if (decision === "approve" && current.gate?.approvable === false) {
      return { ok: false, reason: "Approval cannot widen this passport. Issue a new grant first." };
    }

    await verifyPassports();
    const next = resumePlan(current, decision, buildRunOptions(state, current.agent));
    state.runs[index] = { ...next, id: current.id };
    if (decision === "approve") {
      await appendRunAudit(state.audit, next);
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

  function clearRuns() {
    getState().runs = [];
    persist();
    notify();
  }

  return { runDemo, resumeRun, clearRuns };
}
