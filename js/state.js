/**
 * Application state and domain store composition.
 *
 * This is the seam between the pure engine and the UI. It delegates domain
 * actions to focused store modules (`js/store/*`) while owning state
 * lifecycle, persistence, and subscriber notifications.
 */

import { loadConfig, cloneConfig, DEFAULT_CONFIG } from "../config.js";
import { AuditChain } from "./engine/audit.js";
import { runBenchmark } from "./engine/benchmark.js";
import { DEFAULT_POLICY_SOURCE } from "./engine/policyLang.js";
import { clearState, loadState, saveState } from "./storage.js";
import { createActionHandlers, computeStats, seedEventsAndAudit } from "./store/actions.js";
import {
  attenuateAgentPassport,
  createOwnerAndPassports,
  defaultPassportSpecs,
  verifyAllPassports,
} from "./store/passports.js";
import { compileCurrentPolicy, createPolicyActions } from "./store/policyStore.js";
import { createRunActions } from "./store/runs.js";

/**
 * @typedef {Object} OwnerIdentity
 * @property {string} keyId
 * @property {JsonWebKey} publicKeyJwk
 * @property {JsonWebKey} privateKeyJwk
 */

/**
 * @typedef {Object} StoreState
 * @property {typeof DEFAULT_CONFIG} config
 * @property {Array<object>} events
 * @property {AuditChain} audit
 * @property {string[]} reviewTimes
 * @property {boolean} frozen
 * @property {boolean} hydrated
 * @property {OwnerIdentity|null} owner
 * @property {Record<string, object>} passports
 * @property {Record<string, { valid: boolean, reason?: string }>} passportChecks
 * @property {string} policySource
 * @property {string} policyDraft
 * @property {Array<{ message: string, line: number, column: number }>} policyErrors
 * @property {object|null} compiledPolicy
 * @property {Array<object>} runs
 * @property {object|null} benchmark
 */

/** Create a fresh, unhydrated store state. */
function initialStoreState() {
  return {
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
}

/** Hydrate store fields from a persisted localStorage snapshot. */
function hydrateSavedState(state, saved) {
  state.config = loadConfig({ search: window.location.search, stored: saved.config });
  state.events = saved.events;
  state.audit = AuditChain.fromJSON(saved.audit);
  state.reviewTimes = Array.isArray(saved.reviewTimes) ? saved.reviewTimes : [];
  state.frozen = Boolean(saved.frozen ?? state.config.policy.killSwitch);
  state.config.policy.killSwitch = state.frozen;
  state.owner = saved.owner ?? null;
  state.passports = saved.passports && typeof saved.passports === "object" ? saved.passports : {};
  state.policySource =
    typeof saved.policySource === "string" && saved.policySource.trim() ? saved.policySource : DEFAULT_POLICY_SOURCE;
  state.policyDraft =
    typeof saved.policyDraft === "string" && saved.policyDraft.trim() ? saved.policyDraft : state.policySource;
  state.runs = Array.isArray(saved.runs) ? saved.runs : [];
}

/**
 * Create the application store.
 */
export function createStore() {
  /** @type {StoreState} */
  const state = initialStoreState();
  const listeners = new Set();

  const getState = () => state;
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

  async function verifyPassports() {
    state.passportChecks = await verifyAllPassports(state.passports, state.owner?.keyId);
    return state.passportChecks;
  }

  function refreshBenchmark() {
    state.benchmark = runBenchmark({ config: state.config, now: new Date("2026-12-08T14:00:00") });
    return state.benchmark;
  }

  async function seed() {
    const seeded = await seedEventsAndAudit(state.config);
    state.audit = seeded.audit;
    state.events = seeded.events;
    state.reviewTimes = seeded.reviewTimes;
    state.frozen = seeded.frozen;
  }

  async function init() {
    const saved = loadState();
    if (saved && Array.isArray(saved.events) && saved.events.length > 0) {
      hydrateSavedState(state, saved);
    } else {
      state.config = loadConfig({ search: window.location.search });
      await seed();
    }

    if (!state.owner || Object.keys(state.passports).length === 0) {
      const issued = await createOwnerAndPassports();
      state.owner = issued.owner;
      state.passports = issued.passports;
    }

    compileCurrentPolicy(state);
    refreshBenchmark();
    await verifyPassports();
    state.hydrated = true;
    persist();
    notify();
    return state;
  }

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

    const issued = await createOwnerAndPassports();
    state.owner = issued.owner;
    state.passports = issued.passports;

    compileCurrentPolicy(state);
    refreshBenchmark();
    await verifyPassports();
    await seed();
    persist();
    notify();
  }

  const ctx = { getState, verifyPassports, refreshBenchmark, persist, notify };
  const policyActions = createPolicyActions(ctx);
  const runActions = createRunActions(ctx);
  const actionHandlers = createActionHandlers(ctx);

  return {
    init,
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset,
    refreshBenchmark,
    verifyPassports,
    attenuatePassport: (agent, request, now = new Date()) =>
      attenuateAgentPassport(state.passports, agent, request, now),
    ...policyActions,
    ...runActions,
    ...actionHandlers,
  };
}

export { defaultPassportSpecs, computeStats, DEFAULT_CONFIG };
