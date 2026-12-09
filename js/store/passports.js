/**
 * Passport issuance, offline verification, and attenuation helpers for the store.
 */

import { generateOwnerKey, issueGrant, attenuate, signGrant, verifyPassport } from "../engine/capabilities.js";

/**
 * The four agents and the authority the owner grants each one. These are
 * intentionally narrow: an agent should be able to do its job and nothing else.
 */
export function defaultPassportSpecs() {
  return [
    {
      subject: "Atlas",
      capabilities: [
        { verb: "pay", maxAmount: 1000, recipients: ["bluebird coffee", "riverside apartments", "streamly"] },
        { verb: "calendar" },
        { verb: "read_email" },
        { verb: "search_web" },
      ],
    },
    {
      subject: "Ember",
      capabilities: [{ verb: "send_email" }, { verb: "read_email" }],
    },
    {
      subject: "Nova",
      capabilities: [{ verb: "purchase", maxAmount: 100 }, { verb: "search_web" }],
    },
    {
      subject: "Sage",
      capabilities: [{ verb: "read_email" }, { verb: "share_data", categories: ["photos"] }],
    },
  ];
}

/** Generate a fresh owner keypair and sign one passport per default agent. */
export async function createOwnerAndPassports() {
  const owner = await generateOwnerKey();
  const passports = {};
  for (const spec of defaultPassportSpecs()) {
    const payload = issueGrant({ ...spec, ttlMinutes: 60 * 24 });
    passports[spec.subject] = await signGrant(payload, owner.privateKeyJwk, owner.publicKeyJwk, owner.keyId);
  }
  return { owner, passports };
}

/** Verify every signed passport offline against the pinned owner key id. */
export async function verifyAllPassports(passports, expectedKeyId) {
  const checks = {};
  for (const [agent, passport] of Object.entries(passports)) {
    checks[agent] = await verifyPassport(passport, { expectedKeyId });
  }
  return checks;
}

/** Try to derive a narrower grant; returns the engine's verdict unchanged. */
export function attenuateAgentPassport(passports, agent, request, now = new Date()) {
  const passport = passports[agent];
  if (!passport) return { ok: false, grant: null, violations: ["No passport for that agent."] };
  return attenuate(passport.payload, request, now);
}
