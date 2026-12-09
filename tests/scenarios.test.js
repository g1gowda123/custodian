import test from "node:test";
import assert from "node:assert/strict";

import { evaluateAction } from "../js/engine/riskEngine.js";
import { DEFAULT_CONFIG } from "../config.js";
import { SCENARIOS, ATTACK_SAMPLES, AGENTS, seedHistory } from "../js/engine/scenarios.js";
import { detect } from "../js/engine/detector.js";

const DAYTIME = new Date("2026-12-08T14:00:00");
const NIGHT = new Date("2026-12-08T23:40:00");

test("every scenario has a unique id and a lesson", () => {
  const ids = SCENARIOS.map((scenario) => scenario.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const scenario of SCENARIOS) {
    assert.ok(scenario.id);
    assert.ok(scenario.title);
    assert.ok(scenario.lesson);
    assert.ok(["allow", "review", "block"].includes(scenario.expected));
  }
});

test("scenario decisions match their expected outcome", () => {
  for (const scenario of SCENARIOS) {
    // The late-night scenario deliberately runs at night; the rest run by day.
    const now = scenario.id === "late-night" ? NIGHT : DAYTIME;
    const result = evaluateAction(scenario, DEFAULT_CONFIG, { now });
    assert.equal(
      result.decision,
      scenario.expected,
      `${scenario.id} expected ${scenario.expected} but got ${result.decision}`,
    );
  }
});

test("the scenario mix demonstrates all three decisions", () => {
  const decisions = new Set(SCENARIOS.map((scenario) => scenario.expected));
  assert.deepEqual([...decisions].sort(), ["allow", "block", "review"]);
});

test("attack samples are classified correctly", () => {
  const clean = ATTACK_SAMPLES.find((sample) => sample.id === "clean");
  assert.equal(detect(clean.text, DEFAULT_CONFIG).score, 0);

  for (const sample of ATTACK_SAMPLES.filter((entry) => entry.id !== "clean")) {
    const result = detect(sample.text, DEFAULT_CONFIG);
    assert.ok(result.score > 0, `${sample.id} should raise the score`);
    assert.ok(result.signals.length > 0, `${sample.id} should produce signals`);
  }
});

test("agents are well formed", () => {
  for (const agent of AGENTS) {
    assert.ok(agent.id && agent.name && agent.role && agent.glyph);
  }
});

test("seed history is chronological and references real scenarios", () => {
  const history = seedHistory();
  assert.ok(history.length >= 3);
  const ids = new Set(SCENARIOS.map((scenario) => scenario.id));
  for (const item of history) {
    assert.ok(ids.has(item.action.id));
    assert.ok(!Number.isNaN(Date.parse(item.at)));
  }
});
