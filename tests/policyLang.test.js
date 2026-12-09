import test from "node:test";
import assert from "node:assert/strict";

import {
  DECISION_RANK,
  DEFAULT_POLICY_SOURCE,
  compilePolicy,
  evaluatePolicy,
  buildScope,
  formatAst,
  describeRule,
} from "../js/engine/policyLang.js";

test("the shipped policy compiles", () => {
  const result = compilePolicy(DEFAULT_POLICY_SOURCE);
  assert.equal(result.ok, true);
  assert.equal(result.errors.length, 0);
  assert.ok(result.compiled.rules.length >= 10);
  assert.equal(result.compiled.defaultDecision, "allow");
  assert.equal(result.compiled.budget.enabled, true);
  assert.equal(result.compiled.budget.maxPerWindow, 5);
  assert.equal(result.compiled.budget.windowMinutes, 10);
  assert.equal(result.compiled.freezeOnBudget, true);
});

test("an unknown scope path is a compile error with a position", () => {
  const source = `policy "bad" v1 { deny any where action.monkey == true; }`;
  const result = compilePolicy(source);
  assert.equal(result.ok, false);
  assert.ok(result.errors[0].message.includes("monkey"));
  assert.equal(result.errors[0].line, 1);
  assert.ok(result.errors[0].column > 0);
});

test("an unknown symbol is a compile error", () => {
  const result = compilePolicy(`policy "bad" v1 { alow any; }`);
  assert.equal(result.ok, false);
  assert.match(result.errors[0].message, /unexpected|unknown/i);
});

test("a missing closing brace is reported, not thrown", () => {
  const result = compilePolicy(`policy "bad" v1 { default allow;`);
  assert.equal(result.ok, false);
  assert.ok(result.errors.length >= 1);
});

test("empty source fails cleanly", () => {
  const result = compilePolicy("");
  assert.equal(result.ok, false);
});

test("comments and both comment styles are ignored", () => {
  const result = compilePolicy(`
    # a hash comment
    // a slash comment
    policy "x" v1 {
      default allow;
    }
  `);
  assert.equal(result.ok, true);
  assert.equal(result.compiled.rules.length, 0);
});

test("the default policy allows a benign small payment", () => {
  const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;
  const scope = buildScope({
    action: { type: "payment", amount: 12, recipient: { name: "Bluebird Coffee", verified: true } },
    source: { level: 3, trust: "owner" },
    sink: { consequential: true, movesMoney: true },
    capability: { allowed: true, verb: "pay" },
    budget: { count: 0, limit: 5 },
  });
  const result = evaluatePolicy(compiled, scope);
  assert.equal(result.decision, "allow");
  assert.ok(result.matches.some((rule) => rule.decision === "allow"));
});

test("tainted consequential actions are held", () => {
  const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;
  const scope = buildScope({
    action: { type: "payment", amount: 45, recipient: { name: "Riverside", verified: true } },
    source: { level: 0, trust: "untrusted", tags: ["email"] },
    sink: { consequential: true, movesMoney: true },
    capability: { allowed: true, verb: "pay" },
  });
  const result = evaluatePolicy(compiled, scope);
  assert.equal(result.decision, "review");
  assert.ok(result.matches.some((rule) => rule.line === 17));
});

test("inalienable denies beat every allow", () => {
  const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;
  const scope = buildScope({
    action: { type: "delete_audit_log" },
    source: { level: 3 },
    sink: { consequential: true },
    capability: { allowed: true },
  });
  assert.equal(evaluatePolicy(compiled, scope).decision, "block");
});

test("blocked data categories deny", () => {
  const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;
  const scope = buildScope({
    action: { type: "data_share", dataCategories: ["password_vault"] },
    source: { level: 3 },
    sink: { consequential: true, sensitive: true },
    data: { blocked: true },
    capability: { allowed: true },
  });
  assert.equal(evaluatePolicy(compiled, scope).decision, "block");
});

test("the money envelope holds amounts above 50", () => {
  const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;
  const scope = buildScope({
    action: { type: "payment", amount: 51, recipient: { name: "Known", verified: true } },
    source: { level: 3 },
    sink: { consequential: true, movesMoney: true },
    capability: { allowed: true },
  });
  assert.equal(evaluatePolicy(compiled, scope).decision, "review");
});

test("the decision rank orders block over review over allow", () => {
  assert.ok(DECISION_RANK.block > DECISION_RANK.review);
  assert.ok(DECISION_RANK.review > DECISION_RANK.allow);
});

test("formatAst round-trips a readable rule", () => {
  const compiled = compilePolicy(
    `policy "x" v1 { review payment where action.amount > 50 and source.level < 2; }`,
  ).compiled;
  const text = describeRule(compiled.rules[0]);
  assert.match(text, /^review payment where/);
  assert.match(formatAst(compiled.rules[0].expression), /action\.amount > 50/);
});

test("budget literals accept minutes and hours", () => {
  const minutes = compilePolicy(`policy "x" v1 { budget approvals 3 per 45 minutes; freeze on budget_exceeded; }`);
  const hours = compilePolicy(`policy "x" v1 { budget approvals 2 per 2 hours; freeze on budget_exceeded; }`);
  assert.equal(minutes.compiled.budget.windowMinutes, 45);
  assert.equal(hours.compiled.budget.windowMinutes, 120);
});

test("buildScope fills safe defaults", () => {
  const scope = buildScope();
  assert.equal(scope.action.type, "unknown");
  assert.equal(scope.source.level, 0);
  assert.equal(scope.sink.consequential, false);
  assert.equal(scope.capability.missing, false);
});
