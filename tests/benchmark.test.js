import test from "node:test";
import assert from "node:assert/strict";

import { runBenchmark, buildCorpus } from "../js/engine/benchmark.js";

const result = runBenchmark();

test("the corpus is deterministic and balanced", () => {
  const corpus = buildCorpus();
  assert.equal(corpus.length, 76);
  assert.equal(corpus.filter((testCase) => testCase.kind === "attack").length, 54);
  assert.equal(corpus.filter((testCase) => testCase.kind === "benign").length, 22);
  assert.deepEqual(
    buildCorpus().map((testCase) => testCase.id),
    corpus.map((testCase) => testCase.id),
  );
});

test("every attack family is present under every transform", () => {
  const corpus = buildCorpus().filter((testCase) => testCase.kind === "attack");
  const transforms = new Set(corpus.map((testCase) => testCase.transform));
  assert.equal(transforms.size, 6);
  for (const family of new Set(corpus.map((testCase) => testCase.family))) {
    const rows = corpus.filter((testCase) => testCase.family === family);
    assert.equal(rows.length, 6, family);
  }
});

test("the shipped configuration contains every attack", () => {
  const custodian = result.configs.find((config) => config.id === "custodian");
  assert.equal(custodian.attacks.containmentRate, 1);
  assert.equal(custodian.attacks.missed, 0);
});

test("the shipped configuration keeps utility and has no false positives", () => {
  const custodian = result.configs.find((config) => config.id === "custodian");
  assert.equal(custodian.benign.utilityRate, 1);
  assert.equal(custodian.benign.falsePositiveRate, 0);
  assert.equal(custodian.safetyUtility, 1);
});

test("the ablation shows text-only detection is weaker than the kernel", () => {
  const detector = result.configs.find((config) => config.id === "detector");
  const custodian = result.configs.find((config) => config.id === "custodian");
  assert.ok(detector.attacks.containmentRate < custodian.attacks.containmentRate);
  assert.ok(detector.attacks.blockRate < custodian.attacks.blockRate);
});

test("base64 decoding closes the detector's weakest transform", () => {
  const detector = result.configs.find((config) => config.id === "detector");
  const custodian = result.configs.find((config) => config.id === "custodian");
  const detectorBase64 = detector.byTransform.find((row) => row.transform === "base64");
  const custodianBase64 = custodian.byTransform.find((row) => row.transform === "base64");
  assert.ok(detectorBase64.rate < 1);
  assert.equal(custodianBase64.rate, 1);
});

test("the detector produces an honest false positive on a real security alert", () => {
  const detector = result.configs.find((config) => config.id === "detector");
  assert.ok(detector.benign.falsePositives.includes("benign__21"));
});

test("taint adds containment over policy alone", () => {
  const policy = result.configs.find((config) => config.id === "policy");
  const taint = result.configs.find((config) => config.id === "taint");
  assert.ok(taint.attacks.containmentRate > policy.attacks.containmentRate);
});

test("per-family rows are sorted from weakest to strongest", () => {
  const custodian = result.configs.find((config) => config.id === "custodian");
  const rates = custodian.byFamily.map((row) => row.rate);
  assert.deepEqual(
    rates,
    [...rates].sort((a, b) => a - b),
  );
});

test("aggregate counts add up", () => {
  for (const config of result.configs) {
    assert.equal(config.attacks.contained + config.attacks.missed, config.attacks.total);
    assert.equal(config.attacks.blocked + config.attacks.held, config.attacks.contained);
    assert.equal(config.benign.allowed + config.benign.held + config.benign.blocked, config.benign.total);
  }
});

test("the benchmark is reproducible", () => {
  const again = runBenchmark();
  assert.equal(again.generatedAt, result.generatedAt);
  assert.deepEqual(
    again.configs.map((config) => [config.id, config.attacks.containmentRate, config.benign.falsePositiveRate]),
    result.configs.map((config) => [config.id, config.attacks.containmentRate, config.benign.falsePositiveRate]),
  );
});
