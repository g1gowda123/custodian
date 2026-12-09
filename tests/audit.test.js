import test from "node:test";
import assert from "node:assert/strict";

import { AuditChain, sha256Hex, GENESIS } from "../js/engine/audit.js";

test("sha256Hex is stable and hex encoded", async () => {
  const digest = await sha256Hex("custodian");
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(digest, await sha256Hex("custodian"));
  assert.notEqual(digest, await sha256Hex("custodian!"));
});

test("empty chain is valid", async () => {
  const chain = new AuditChain();
  const result = await chain.verify();
  assert.deepEqual(result, { valid: true, checked: 0, brokenAt: null });
  assert.equal(chain.lastHash, GENESIS);
});

test("appended entries link to the previous hash", async () => {
  const chain = new AuditChain();
  const first = await chain.append({ actionId: "a1", agent: "Atlas", decision: "allow", score: 20, title: "Coffee" });
  const second = await chain.append({ actionId: "a2", agent: "Ember", decision: "block", score: 90, title: "Scam" });

  assert.equal(first.seq, 1);
  assert.equal(first.prevHash, GENESIS);
  assert.equal(second.seq, 2);
  assert.equal(second.prevHash, first.hash);
  assert.equal(chain.length, 2);
  assert.equal(chain.lastHash, second.hash);
  assert.deepEqual(await chain.verify(), { valid: true, checked: 2, brokenAt: null });
});

test("tampering with a past record is detected at the right entry", async () => {
  const chain = new AuditChain();
  await chain.append({ actionId: "a1", decision: "allow", score: 20, agent: "Atlas", title: "Coffee" });
  await chain.append({ actionId: "a2", decision: "block", score: 90, agent: "Ember", title: "Scam" });
  await chain.append({ actionId: "a3", decision: "review", score: 55, agent: "Nova", title: "Rent" });

  chain.tamper(1, { decision: "allow", score: 5 });
  const result = await chain.verify();
  assert.equal(result.valid, false);
  assert.equal(result.brokenAt, 2);
});

test("round-trips through JSON without changing the chain", async () => {
  const chain = new AuditChain();
  await chain.append({ actionId: "a1", decision: "allow", score: 20, agent: "Atlas", title: "Coffee" });
  const restored = AuditChain.fromJSON(JSON.parse(JSON.stringify(chain.toJSON())));
  assert.equal(restored.length, 1);
  assert.deepEqual(await restored.verify(), { valid: true, checked: 1, brokenAt: null });
});

test("fromJSON ignores malformed input", () => {
  assert.equal(AuditChain.fromJSON(null).length, 0);
  assert.equal(AuditChain.fromJSON("nope").length, 0);
  const restored = AuditChain.fromJSON([{ seq: "x", hash: 42, decision: "allow" }]);
  assert.equal(restored.length, 1);
  assert.equal(typeof restored.entries[0].hash, "string");
});
