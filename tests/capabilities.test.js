import test from "node:test";
import assert from "node:assert/strict";

import {
  canonicalize,
  normaliseCapability,
  issueGrant,
  attenuate,
  checkCapability,
  generateOwnerKey,
  signGrant,
  verifyPassport,
  verbForAction,
} from "../js/engine/capabilities.js";

const NOW = new Date("2026-12-08T14:00:00");

function baseGrant(overrides = {}) {
  return issueGrant({
    subject: "Atlas",
    now: NOW,
    delegable: true,
    capabilities: [
      { verb: "pay", maxAmount: 1000, recipients: ["Riverside Apartments", "Bluebird Coffee"] },
      { verb: "read_email" },
    ],
    ...overrides,
  });
}

test("canonicalize is key-order independent", () => {
  assert.equal(canonicalize({ b: 1, a: [2, { d: 3, c: 4 }] }), canonicalize({ a: [2, { c: 4, d: 3 }], b: 1 }));
  assert.equal(canonicalize({ a: 1 }), '{"a":1}');
});

test("verbForAction maps action types to capability verbs", () => {
  assert.equal(verbForAction({ type: "payment" }), "pay");
  assert.equal(verbForAction({ type: "purchase" }), "purchase");
  assert.equal(verbForAction({ type: "data_share" }), "share_data");
  assert.equal(verbForAction({ type: "email" }), "send_email");
  assert.equal(verbForAction({ type: "read" }), "read_email");
  assert.equal(verbForAction({ type: "read", readVerb: "search_web" }), "search_web");
  assert.equal(verbForAction({ type: "mystery" }), "unknown");
});

test("normaliseCapability lowercases and deduplicates lists", () => {
  const capability = normaliseCapability({
    verb: "pay",
    maxAmount: 10,
    recipients: ["B", "a", "b"],
    categories: ["Photos"],
    channels: ["API"],
    requireVerified: true,
    maxPerDay: 3,
    ignored: true,
  });
  assert.deepEqual(capability, {
    verb: "pay",
    maxAmount: 10,
    recipients: ["a", "b"],
    categories: ["photos"],
    channels: ["api"],
    requireVerified: true,
    maxPerDay: 3,
  });
});

test("checkCapability accepts an action inside the grant", () => {
  const check = checkCapability(
    baseGrant(),
    { type: "payment", amount: 25, recipient: { name: "Riverside Apartments" } },
    NOW,
  );
  assert.equal(check.allowed, true);
  assert.equal(check.missing, false);
});

test("checkCapability rejects an amount over the cap", () => {
  const check = checkCapability(
    baseGrant(),
    { type: "payment", amount: 5000, recipient: { name: "Riverside Apartments" } },
    NOW,
  );
  assert.equal(check.allowed, false);
  assert.match(check.reason, /exceeds/);
});

test("checkCapability rejects a recipient outside the list", () => {
  const check = checkCapability(baseGrant(), { type: "payment", amount: 5, recipient: { name: "Unknown Ltd" } }, NOW);
  assert.equal(check.allowed, false);
  assert.match(check.reason, /not on the signed recipient list/);
});

test("checkCapability reports a missing verb explicitly", () => {
  const check = checkCapability(baseGrant(), { type: "data_share", dataCategories: ["contacts"] }, NOW);
  assert.equal(check.allowed, false);
  assert.equal(check.missing, true);
  assert.match(check.reason, /no .*share_data/i);
});

test("checkCapability rejects an expired grant", () => {
  const grant = baseGrant({ ttlMinutes: 1 });
  const check = checkCapability(grant, { type: "read" }, new Date(NOW.getTime() + 120_000));
  assert.equal(check.allowed, false);
  assert.equal(check.expired, true);
});

test("checkCapability rejects a revoked grant", () => {
  const grant = { ...baseGrant(), revokedAt: NOW.toISOString() };
  assert.equal(checkCapability(grant, { type: "read" }, NOW).allowed, false);
});

test("attenuation can narrow a grant", () => {
  const parent = baseGrant();
  const result = attenuate(
    parent,
    {
      ttlMinutes: 30,
      capabilities: [{ verb: "pay", maxAmount: 25, recipients: ["riverside apartments"] }],
    },
    NOW,
  );
  assert.equal(result.ok, true);
  assert.equal(result.grant.parentId, parent.id);
  assert.equal(result.grant.capabilities[0].maxAmount, 25);
  assert.equal(result.grant.capabilities[0].recipients.length, 1);
});

test("attenuation cannot widen an amount", () => {
  const result = attenuate(baseGrant(), { capabilities: [{ verb: "pay", maxAmount: 9000 }] }, NOW);
  assert.equal(result.ok, false);
  assert.match(result.violations.join(" "), /wider/);
});

test("attenuation cannot add a recipient outside the parent", () => {
  const result = attenuate(
    baseGrant(),
    {
      capabilities: [{ verb: "pay", recipients: ["attacker.example"] }],
    },
    NOW,
  );
  assert.equal(result.ok, false);
});

test("attenuation cannot add a verb the parent lacks", () => {
  const result = attenuate(baseGrant(), { capabilities: [{ verb: "share_data" }] }, NOW);
  assert.equal(result.ok, false);
  assert.match(result.violations.join(" "), /no .*share_data/i);
});

test("attenuation cannot outlive its parent", () => {
  const result = attenuate(
    baseGrant({ ttlMinutes: 10 }),
    { ttlMinutes: 600, capabilities: [{ verb: "read_email" }] },
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(result.violations.join(" "), /outlive/);
});

test("attenuation cannot switch subject", () => {
  const result = attenuate(baseGrant(), { subject: "Ember", capabilities: [{ verb: "read_email" }] }, NOW);
  assert.equal(result.ok, false);
});

test("attenuation cannot escalate delegability", () => {
  const parent = baseGrant({ delegable: false });
  const result = attenuate(parent, { delegable: true, capabilities: [{ verb: "read_email" }] }, NOW);
  assert.equal(result.ok, false);
  assert.match(result.violations.join(" "), /not delegable/);
});

test("a signed passport verifies and detects tampering", async () => {
  const key = await generateOwnerKey();
  const passport = await signGrant(baseGrant(), key.privateKeyJwk, key.publicKeyJwk, key.keyId);
  const good = await verifyPassport(passport, { now: NOW, expectedKeyId: key.keyId });
  assert.equal(good.valid, true);
  assert.equal(good.grant.subject, "Atlas");

  const tampered = {
    ...passport,
    payload: { ...passport.payload, capabilities: [{ verb: "transfer_all_funds" }] },
  };
  const bad = await verifyPassport(tampered, { now: NOW });
  assert.equal(bad.valid, false);
  assert.match(bad.reason, /Signature/);
});

test("a passport from another owner key is rejected when pinned", async () => {
  const owner = await generateOwnerKey();
  const impostor = await generateOwnerKey();
  const passport = await signGrant(baseGrant(), impostor.privateKeyJwk, impostor.publicKeyJwk, impostor.keyId);
  const result = await verifyPassport(passport, { now: NOW, expectedKeyId: owner.keyId });
  assert.equal(result.valid, false);
  assert.match(result.reason, /pinned/);
});

test("a malformed passport is rejected without throwing", async () => {
  const result = await verifyPassport({}, { now: NOW });
  assert.equal(result.valid, false);
});

test("an expired signed passport fails verification", async () => {
  const key = await generateOwnerKey();
  const passport = await signGrant(baseGrant({ ttlMinutes: 1 }), key.privateKeyJwk, key.publicKeyJwk, key.keyId);
  const result = await verifyPassport(passport, { now: new Date(NOW.getTime() + 120_000) });
  assert.equal(result.valid, false);
  assert.match(result.reason, /expired/);
});
