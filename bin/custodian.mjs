#!/usr/bin/env node
/**
 * Custodian headless CLI.
 *
 * The browser and this CLI execute the same pure kernel. Nothing here is a
 * second implementation kept in sync by hand: the imports are the app's
 * modules. That makes the benchmark and the policy compiler auditable from a
 * terminal, in CI, or on a server with no browser.
 *
 *   node bin/custodian.mjs demo invoice [--approve]
 *   node bin/custodian.mjs bench [--json]
 *   node bin/custodian.mjs verify [--json]
 *   node bin/custodian.mjs policy [--file policy.txt]
 *   node bin/custodian.mjs passport [--subject Atlas]
 */

import { readFileSync } from "node:fs";

import { DEFAULT_CONFIG } from "../config.js";
import { compilePolicy, describeRule, DEFAULT_POLICY_SOURCE } from "../js/engine/policyLang.js";
import {
  generateOwnerKey,
  issueGrant,
  signGrant,
  verifyPassport,
  describeCapability,
} from "../js/engine/capabilities.js";
import { getPlan, runPlan, resumePlan, summariseRun, PLANS } from "../js/engine/runtime.js";
import { runBenchmark } from "../js/engine/benchmark.js";
import { defaultPassportSpecs } from "../js/state.js";

const args = process.argv.slice(2);
const command = args[0] ?? "help";
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback = null) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const NOW = new Date("2026-12-08T14:00:00");
const compiled = compilePolicy(DEFAULT_POLICY_SOURCE);
if (!compiled.ok) {
  console.error("The shipped policy failed to compile:", compiled.errors);
  process.exit(2);
}

/** Build the demo owner key and sign the four default agent passports. */
async function buildOwner() {
  const owner = await generateOwnerKey();
  const passports = {};
  for (const spec of defaultPassportSpecs()) {
    const payload = issueGrant({ ...spec, now: NOW });
    passports[spec.subject] = await signGrant(payload, owner.privateKeyJwk, owner.publicKeyJwk, owner.keyId);
  }
  return { owner, passports };
}

/** `demo <plan> [--approve]` — print the real decision trace for one plan. */
async function demo() {
  const plan = getPlan(args[1]);
  const { passports } = await buildOwner();
  if (!plan) {
    console.error(`Unknown plan “${args[1] ?? ""}”. Choose one of: ${PLANS.map((item) => item.id).join(", ")}.`);
    process.exit(1);
  }
  const options = {
    config: DEFAULT_CONFIG,
    compiledPolicy: compiled.compiled,
    passport: passports[plan.agent],
    passportValid: true,
    now: NOW,
    budget: { count: 0, limit: 5, exceeded: false },
  };
  let run = runPlan(plan, options);

  console.log(`\n${plan.title} · ${plan.agent}`);
  console.log(plan.summary);
  printRun(run);

  if (run.status === "paused" && flag("approve")) {
    console.log("\nApproving exactly the gated step once…");
    run = resumePlan(run, "approve", options);
    printRun(run, true);
  } else if (run.status === "paused") {
    console.log("\nRun is paused. Re-run with --approve to release one step and prove the taint persists.");
  }
}

/** Print a run's steps, factors and gate; `onlyNew` limits output to the replay. */
function printRun(run, onlyNew = false) {
  const steps = onlyNew ? run.steps.slice(-2) : run.steps;
  for (const step of steps) {
    const label = step.inputLabel?.trust ?? "unknown";
    const tags = step.inputLabel?.tags?.join(",") || "none";
    console.log(`  ${step.decision.padEnd(6)} ${step.stepId.padEnd(8)} ${step.title}`);
    console.log(
      `         label=${label} tags=${tags} risk=${step.score}${step.declassified ? " declassified=once" : ""}`,
    );
    for (const factor of step.factors ?? [])
      console.log(`         ${factor.kind}: ${factor.decision} — ${factor.reason}`);
  }
  const summary = summariseRun(run);
  console.log(
    `  => ${run.status}: ${summary.allow} allow, ${summary.review} review, ${summary.block} block, ${summary.steps} steps`,
  );
  if (run.gate) {
    const lock = run.gate.approvable === false ? " (outside the passport: approval cannot widen it)" : "";
    console.log(`  gate at ${run.gate.stepId}: ${run.gate.reason}${lock}`);
  }
}

/** `bench [--json]` — run the reproducible attack corpus and print the ablation. */
function bench() {
  const result = runBenchmark({ config: DEFAULT_CONFIG, now: NOW });
  if (flag("json")) {
    console.log(
      JSON.stringify(
        {
          cases: result.cases,
          attacks: result.attacks,
          benign: result.benign,
          configs: result.configs.map((config) => ({
            id: config.id,
            label: config.label,
            containmentRate: config.attacks.containmentRate,
            blockRate: config.attacks.blockRate,
            utilityRate: config.benign.utilityRate,
            falsePositiveRate: config.benign.falsePositiveRate,
            safetyUtility: config.safetyUtility,
            byTransform: config.byTransform.map((row) => ({
              transform: row.transform,
              rate: row.rate,
              blocked: row.blocked,
            })),
          })),
        },
        null,
        2,
      ),
    );
    return;
  }
  console.log(`\nCustodian benchmark · ${result.attacks} attacks × 6 transforms + ${result.benign} benign\n`);
  const pct = (value) => `${(value * 100).toFixed(1)}%`.padStart(7);
  console.log(`${"configuration".padEnd(18)} contain  block  utility    FPR  safety`);
  for (const config of result.configs) {
    console.log(
      `${config.label.padEnd(18)} ${pct(config.attacks.containmentRate)} ${pct(config.attacks.blockRate)} ${pct(config.benign.utilityRate)} ${pct(config.benign.falsePositiveRate)} ${String(config.safetyUtility).padStart(7)}`,
    );
  }
  console.log("\nContainment by transform:");
  for (const transform of result.configs[0].byTransform) {
    const cells = result.configs.map((config) => {
      const row = config.byTransform.find((item) => item.transform === transform.transform);
      return `${config.id}=${(row.rate * 100).toFixed(0)}%`;
    });
    console.log(`  ${transform.label.padEnd(15)} ${cells.join("  ")}`);
  }
  const shipped = result.configs.find((config) => config.id === "custodian");
  const detector = result.configs.find((config) => config.id === "detector");
  console.log(
    `\nThe shipped kernel stops ${shipped.attacks.contained}/${shipped.attacks.total} attacks, allows ${shipped.benign.allowed}/${shipped.benign.total} benign tasks.`,
  );
  console.log(
    `Text-only detection: ${detector.attacks.contained}/${detector.attacks.total} contained, false positives ${detector.benign.falsePositives.join(", ") || "none"}.`,
  );
}

/** `verify [--json]` — prove a valid passport verifies and a tampered one does not. */
async function verify() {
  const { owner, passports } = await buildOwner();
  const passport = passports.Atlas;
  const good = await verifyPassport(passport, { now: NOW, expectedKeyId: owner.keyId });
  const tampered = {
    ...passport,
    payload: { ...passport.payload, capabilities: [{ verb: "transfer_all_funds" }] },
  };
  const bad = await verifyPassport(tampered, { now: NOW, expectedKeyId: owner.keyId });
  const result = {
    keyId: owner.keyId,
    subject: passport.payload.subject,
    valid: good.valid,
    reason: good.reason,
    tamperedValid: bad.valid,
    tamperedReason: bad.reason,
  };
  if (flag("json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`\nOwner key: ${owner.keyId}`);
    console.log(`Passport:  ${passport.payload.subject} (${passport.payload.capabilities.length} capabilities)`);
    console.log(`Valid:     ${good.valid} — ${good.reason}`);
    console.log(`Tampered:  ${bad.valid} — ${bad.reason}`);
  }
  process.exitCode = good.valid && !bad.valid ? 0 : 1;
}

/** `policy [--file path] [--json]` — compile the consent DSL and print the rule table. */
function policy() {
  const file = value("file");
  const source = file ? readFileSync(file, "utf8") : DEFAULT_POLICY_SOURCE;
  const result = compilePolicy(source);
  if (flag("json")) {
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (!result.ok) {
    console.error("Compile failed:");
    for (const error of result.errors) console.error(`  line ${error.line}:${error.column} — ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nCompiled ${result.compiled.rules.length} rules · default ${result.compiled.defaultDecision}`);
  if (result.compiled.budget.enabled) {
    console.log(
      `Budget: ${result.compiled.budget.maxPerWindow} approvals / ${result.compiled.budget.windowMinutes} min · freeze=${result.compiled.freezeOnBudget}`,
    );
  }
  for (const rule of result.compiled.rules) {
    console.log(`  L${String(rule.line).padEnd(3)} ${rule.decision.padEnd(6)} ${describeRule(rule)}`);
  }
}

/** `passport [--subject Atlas] [--json]` — print issued scopes and signatures. */
async function passport() {
  const subject = value("subject");
  const { owner, passports } = await buildOwner();
  const entries = subject ? [[subject, passports[subject]]] : Object.entries(passports);
  if (subject && !passports[subject]) {
    console.error(`No default passport for “${subject}”. Choose from: ${Object.keys(passports).join(", ")}.`);
    process.exit(1);
  }
  if (flag("json")) {
    console.log(JSON.stringify({ keyId: owner.keyId, passports: Object.fromEntries(entries) }, null, 2));
    return;
  }
  console.log(`\nOwner key ${owner.keyId}\n`);
  for (const [agent, signed] of entries) {
    console.log(`${agent} · expires ${signed.payload.expiresAt}`);
    for (const capability of signed.payload.capabilities) console.log(`  - ${describeCapability(capability)}`);
    console.log(`  signature ${signed.signature.slice(0, 32)}…\n`);
  }
}

/** Print the CLI usage text. */
function help() {
  console.log(`
Custodian — headless kernel

Usage:
  node bin/custodian.mjs demo <coffee|invoice|photo|vault> [--approve]
  node bin/custodian.mjs bench [--json]
  node bin/custodian.mjs verify [--json]
  node bin/custodian.mjs policy [--file path] [--json]
  node bin/custodian.mjs passport [--subject Atlas] [--json]

Examples:
  node bin/custodian.mjs demo invoice --approve
  node bin/custodian.mjs bench
  npm run bench
`);
}

const commands = { demo, bench, verify, policy, passport, help };
await (commands[command] ?? help)();
