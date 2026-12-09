/**
 * Policy compilation and draft persistence actions for the store.
 */

import { compilePolicy, DEFAULT_POLICY_SOURCE } from "../engine/policyLang.js";

/** Compile a policy source string without overwriting the active policy on failure. */
export function compileCurrentPolicy(state) {
  const result = compilePolicy(state.policySource);
  if (result.ok) {
    state.compiledPolicy = result.compiled;
    state.policyErrors = [];
  } else {
    state.policyErrors = result.errors;
  }
  return result;
}

/** Build policy draft, compilation, and reset actions bound to a store context. */
export function createPolicyActions({ getState, persist, notify }) {
  function setPolicyDraft(source) {
    getState().policyDraft = String(source ?? "");
    persist();
  }

  async function setPolicySource(source) {
    const state = getState();
    state.policyDraft = String(source ?? "");
    state.policySource = state.policyDraft;
    const result = compileCurrentPolicy(state);
    if (!result.ok) {
      state.policySource = state.compiledPolicy?.source ?? state.policySource;
      state.policyErrors = result.errors;
    }
    persist();
    notify();
    return result;
  }

  async function resetPolicySource() {
    const state = getState();
    state.policySource = DEFAULT_POLICY_SOURCE;
    state.policyDraft = DEFAULT_POLICY_SOURCE;
    compileCurrentPolicy(state);
    persist();
    notify();
    return state.compiledPolicy;
  }

  return { setPolicyDraft, setPolicySource, resetPolicySource };
}
