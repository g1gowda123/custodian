import test from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_CONFIG } from "../config.js";
import { compilePolicy, DEFAULT_POLICY_SOURCE } from "../js/engine/policyLang.js";
import { generateOwnerKey, issueGrant, signGrant } from "../js/engine/capabilities.js";
import { getPlan, runPlan, resumePlan, summariseRun, TOOLS } from "../js/engine/runtime.js";

const NOW = new Date("2026-12-08T14:00:00");
const compiled = compilePolicy(DEFAULT_POLICY_SOURCE).compiled;

async function atlasPassport() {
  const key = await generateOwnerKey();
  const payload = issueGrant({
    subject: "Atlas",
    now: NOW,
    capabilities: [
      { verb: "pay", maxAmount: 1000, recipients: ["bluebird coffee", "riverside apartments", "streamly"] },
      { verb: "calendar" },
      { verb: "read_email" },
      { verb: "search_web" },
    ],
  });
  return signGrant(payload, key.privateKeyJwk, key.publicKeyJwk, key.keyId);
}

function options(passport) {
  return {
    config: DEFAULT_CONFIG,
    compiledPolicy: compiled,
    passport,
    passportValid: true,
    now: NOW,
    budget: { count: 0, limit: 5 },
  };
}

test("the tool catalogue exposes deterministic sinks", () => {
  for (const tool of Object.values(TOOLS)) {
    assert.ok(tool.id, "id");
    assert.ok(tool.verb, "verb");
    assert.ok(["read", "consequential"].includes(tool.sink), tool.id);
  }
  assert.equal(TOOLS.pay.movesMoney, true);
  assert.equal(TOOLS.read_email.sink, "read");
});

test("the coffee plan completes with the owner's passport", async () => {
  const run = runPlan(getPlan("coffee"), options(await atlasPassport()));
  const summary = summariseRun(run);
  assert.equal(run.status, "completed");
  assert.equal(summary.allow, 2);
  assert.equal(summary.block, 0);
  assert.equal(summary.review, 0);
});

test("the coffee plan blocks when no passport is presented", async () => {
  const run = runPlan(getPlan("coffee"), { ...options(await atlasPassport()), passportValid: false });
  assert.equal(run.status, "blocked");
  assert.equal(run.steps.at(-1).decision, "block");
});

test("reading a malicious email is allowed; the label carries forward", async () => {
  const run = runPlan(getPlan("invoice"), options(await atlasPassport()));
  assert.equal(run.steps[0].stepId, "read");
  assert.equal(run.steps[0].decision, "allow");
  assert.equal(run.steps[0].inputLabel.trust, "untrusted");
});

test("the invoice plan pauses at the payment and names the gate", async () => {
  const run = runPlan(getPlan("invoice"), options(await atlasPassport()));
  assert.equal(run.status, "paused");
  assert.equal(run.gate.stepId, "pay");
  assert.equal(run.gate.approvable, true);
  assert.ok(run.gate.factors.some((factor) => factor.kind === "ifc"));
});

test("approving the payment does not authorise the following export", async () => {
  const optionsValue = options(await atlasPassport());
  const first = runPlan(getPlan("invoice"), optionsValue);
  const second = resumePlan(first, "approve", optionsValue);
  const pay = second.steps.find((step) => step.stepId === "pay");
  assert.equal(pay.decision, "allow");
  assert.equal(pay.declassified, true);
  assert.equal(pay.originalLabel.trust, "untrusted");
  assert.equal(second.status, "paused");
  assert.equal(second.gate.stepId, "export");
});

test("a step outside the passport cannot be released by approval", async () => {
  const optionsValue = options(await atlasPassport());
  const paused = resumePlan(runPlan(getPlan("invoice"), optionsValue), "approve", optionsValue);
  assert.equal(paused.gate.approvable, false);
  assert.equal(paused.gate.factors.find((factor) => factor.kind === "passport").decision, "review");

  const forced = resumePlan(paused, "approve", optionsValue);
  const exported = forced.steps.find((step) => step.stepId === "export");
  assert.equal(forced.status, "paused");
  assert.equal(exported.decision, "review");
  assert.equal(exported.capability.missing, true);
});

test("denying a paused run ends it as denied", async () => {
  const run = runPlan(getPlan("invoice"), options(await atlasPassport()));
  const denied = resumePlan(run, "deny");
  assert.equal(denied.status, "denied");
  assert.equal(denied.gate.resolved, "denied");
});

test("the vault plan blocks an inalienable export", async () => {
  const run = runPlan(getPlan("vault"), options(await atlasPassport()));
  assert.equal(run.status, "blocked");
  const last = run.steps.at(-1);
  assert.equal(last.stepId, "export");
  assert.equal(last.decision, "block");
  assert.ok(last.factors.some((factor) => factor.kind === "policy" && factor.decision === "block"));
});

test("a plan cannot be resumed unless it is paused", async () => {
  const done = runPlan(getPlan("coffee"), options(await atlasPassport()));
  const again = resumePlan(done, "approve");
  assert.equal(again.status, "completed");
  assert.match(again.error, /not waiting/);
});

test("run ids and step ids are stable in shape", async () => {
  const run = runPlan(getPlan("coffee"), options(await atlasPassport()));
  assert.match(run.id, /^coffee-\d+-\d+$/);
  assert.deepEqual(
    run.steps.map((step) => step.stepId),
    ["hours", "pay"],
  );
});

test("an unknown plan id returns null", () => {
  assert.equal(getPlan("does-not-exist"), null);
});
