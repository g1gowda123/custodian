import test from "node:test";
import assert from "node:assert/strict";

import {
  TRUST,
  TRUST_NAMES,
  SOURCE_LABELS,
  makeLabel,
  labelFor,
  joinLabels,
  below,
  describeLabel,
  declassify,
} from "../js/engine/taint.js";

test("makeLabel clamps levels and sorts tags", () => {
  const label = makeLabel({ level: 99, tags: ["web", "email", "web"], sources: ["b", "a"] });
  assert.equal(label.level, TRUST.OWNER);
  assert.equal(label.trust, TRUST_NAMES[TRUST.OWNER]);
  assert.deepEqual(label.tags, ["email", "web"]);
  assert.deepEqual(label.sources, ["a", "b"]);
});

test("makeLabel treats a missing level as untrusted", () => {
  assert.equal(makeLabel({}).level, TRUST.UNTRUSTED);
  assert.equal(makeLabel({ level: Number.NaN }).level, TRUST.UNTRUSTED);
});

test("labelFor exposes the source catalogue", () => {
  const email = labelFor("email");
  assert.equal(email.level, TRUST.UNTRUSTED);
  assert.deepEqual(email.tags, ["email", "external"]);
  assert.equal(labelFor("calendar").level, TRUST.VERIFIED);
  assert.equal(labelFor("owner").level, TRUST.OWNER);
});

test("joinLabels takes the least trustworthy input and unions tags", () => {
  const joined = joinLabels(labelFor("calendar"), labelFor("email"));
  assert.equal(joined.level, TRUST.UNTRUSTED);
  assert.deepEqual(joined.tags, ["calendar", "email", "external", "internal"]);
});

test("joinLabels is associative and commutative", () => {
  const a = labelFor("email");
  const b = labelFor("api");
  const c = labelFor("calendar");
  assert.deepEqual(joinLabels(a, b, c), joinLabels(c, a, b));
  assert.deepEqual(joinLabels(joinLabels(a, b), c), joinLabels(a, joinLabels(b, c)));
});

test("joining with no labels is the owner", () => {
  const label = joinLabels();
  assert.equal(label.level, TRUST.OWNER);
  assert.deepEqual(label.tags, ["owner"]);
});

test("below uses the VERIFIED threshold by default", () => {
  assert.equal(below(labelFor("email")), true);
  assert.equal(below(labelFor("api")), true);
  assert.equal(below(labelFor("verified")), false);
  assert.equal(below(labelFor("owner")), false);
});

test("declassify releases exactly one label to verified", () => {
  const original = labelFor("email");
  const released = declassify(original, { at: new Date("2026-12-08T14:00:00") });
  assert.equal(released.level, TRUST.VERIFIED);
  assert.equal(released.originalLevel, TRUST.UNTRUSTED);
  assert.ok(released.tags.includes("declassified"));
  assert.equal(released.declassificationScope, "once");
  assert.equal(released.declassifiedBy, "owner");
  // The input label is not mutated.
  assert.equal(original.level, TRUST.UNTRUSTED);
});

test("describeLabel is stable for the UI", () => {
  assert.equal(describeLabel(labelFor("email")), "untrusted · email, external");
  assert.equal(describeLabel({ level: 3, tags: [] }), "owner");
});

test("all source labels are distinct objects", () => {
  for (const [kind, label] of Object.entries(SOURCE_LABELS)) {
    assert.equal(typeof label.level, "number", kind);
    assert.ok(Array.isArray(label.tags), kind);
  }
});
