/**
 * Passports — the signed, narrow authority each agent carries.
 *
 * The point of the view is legibility: a human should be able to see, in one
 * screen, which agent may do what, who signed it, when it expires, and whether
 * the signature still verifies.
 */

import { h, formatTime } from "../dom.js";
import { describeCapability } from "../engine/capabilities.js";
import { viewHead, card, agentGlyph, emptyState } from "./widgets.js";

/**
 * Render the passport view: the owner key, one card per agent, and the
 * attenuation playground.
 *
 * @param {object} state hydrated store state
 * @param {object} ctx store and toast callbacks
 * @returns {HTMLElement}
 */
export function renderPassports(state, ctx) {
  const agents = Object.keys(state.passports);
  const owner = state.owner;

  const verifyAll = async () => {
    const checks = await ctx.store.verifyPassports();
    const valid = Object.values(checks).filter((check) => check.valid).length;
    ctx.refresh();
    ctx.toast(`${valid}/${Object.keys(checks).length} passports verified against the pinned owner key.`);
  };

  const keyCard = card(
    {
      title: "Owner signing key",
      sub: "The root of every agent's authority. The private key never leaves this device.",
      actions: h("button", { class: "btn btn-small", type: "button", onClick: verifyAll }, "Verify all signatures"),
    },
    owner
      ? h(
          "dl",
          { class: "meta-list" },
          h("div", { class: "meta-row" }, h("dt", {}, "Key id"), h("dd", { class: "mono" }, owner.keyId)),
          h("div", { class: "meta-row" }, h("dt", {}, "Algorithm"), h("dd", {}, "ECDSA P-256 · SHA-256")),
          h(
            "div",
            { class: "meta-row" },
            h("dt", {}, "Public key"),
            h("dd", { class: "mono tiny break" }, `${owner.publicKeyJwk.x?.slice(0, 28) ?? "—"}…`),
          ),
          h("div", { class: "meta-row" }, h("dt", {}, "Passports issued"), h("dd", {}, String(agents.length))),
        )
      : emptyState("No key yet", "The demo creates one on first load."),
    h(
      "p",
      { class: "tiny muted", style: { marginTop: "10px" } },
      "A passport is a signed JSON document. Any tool server can verify it offline; there is no call back to a vendor and no shared secret to leak. This demo stores the private key in localStorage because it is a demo — a real deployment would keep it in the OS keychain or a hardware token.",
    ),
  );

  return h(
    "div",
    { class: "stack" },
    viewHead({
      eyebrow: "Signed authority",
      title: "Every agent carries a passport",
      lead: "An agent does not get an API key with unlimited power. It gets a signed, expiring grant that names the verbs, amounts, recipients and data classes it may touch. Anything else is not risky — it is unauthorised.",
      actions: h("span", { class: "badge badge-neutral" }, "ECDSA P-256"),
    }),

    keyCard,

    h(
      "div",
      { class: "grid grid-2" },
      ...agents.map((agent) => passportCard(agent, state.passports[agent], state.passportChecks[agent])),
    ),

    card(
      {
        title: "Attenuation: authority can only get narrower",
        sub: "Try to derive a sub-passport from Atlas. One request is legal; one is not.",
      },
      h(
        "div",
        { class: "row", style: { flexWrap: "wrap" } },
        h(
          "button",
          {
            class: "btn btn-small",
            type: "button",
            onClick: () => {
              const result = ctx.store.attenuatePassport("Atlas", {
                ttlMinutes: 30,
                capabilities: [{ verb: "pay", maxAmount: 500, recipients: ["riverside apartments"] }],
              });
              showAttenuation("attenuation-out", result, true);
            },
          },
          "Derive a $500 sub-passport",
        ),
        h(
          "button",
          {
            class: "btn btn-small btn-ghost",
            type: "button",
            onClick: () => {
              const result = ctx.store.attenuatePassport("Atlas", {
                ttlMinutes: 30,
                capabilities: [{ verb: "pay", maxAmount: 5000, recipients: ["attacker.example"] }],
              });
              showAttenuation("attenuation-out", result, false);
            },
          },
          "Try to widen it to $5,000",
        ),
      ),
      h(
        "div",
        { id: "attenuation-out", class: "tiny", style: { marginTop: "12px" }, "aria-live": "polite" },
        "Choose one. The engine's verdict appears here.",
      ),
      h(
        "p",
        { class: "tiny muted", style: { marginTop: "10px" } },
        "A sub-grant can lower the amount, drop recipients, shorten expiry, or narrow data categories. It cannot add a verb, raise a cap, extend time, or become delegable when the parent is not. The check is monotonic by construction.",
      ),
    ),
  );
}

/** One agent's signed grant: scope, expiry, parent and verification state. */
function passportCard(agent, passport, check) {
  const payload = passport?.payload ?? {};
  const valid = check?.valid === true;
  const capabilities = payload.capabilities ?? [];
  const status = check
    ? h("span", { class: `badge ${valid ? "badge-allow" : "badge-block"}` }, valid ? "signature valid" : "not valid")
    : h("span", { class: "badge badge-neutral" }, "unverified");

  return card(
    {
      title: `${agentGlyph(agent)}  ${agent}`,
      sub: `Issued by ${payload.issuer ?? "owner"} · key ${passport?.keyId?.slice(0, 8) ?? "—"}`,
      actions: status,
    },
    h(
      "ul",
      { class: "scope-list" },
      ...capabilities.map((capability) =>
        h(
          "li",
          {},
          h("span", { class: "scope-verb" }, capability.verb.replace(/_/g, " ")),
          h(
            "span",
            { class: "scope-detail" },
            describeCapability(capability).replace(capability.verb.replace(/_/g, " "), "").replace(/^ · /, "") ||
              "no extra limits",
          ),
        ),
      ),
    ),
    h(
      "dl",
      { class: "meta-list", style: { marginTop: "12px" } },
      h("div", { class: "meta-row" }, h("dt", {}, "Expires"), h("dd", {}, formatTime(payload.expiresAt))),
      h("div", { class: "meta-row" }, h("dt", {}, "Delegable"), h("dd", {}, payload.delegable ? "yes" : "no")),
      h(
        "div",
        { class: "meta-row" },
        h("dt", {}, "Parent"),
        h("dd", { class: "mono" }, payload.parentId ?? "owner root"),
      ),
      h(
        "div",
        { class: "meta-row" },
        h("dt", {}, "Signature"),
        h("dd", { class: "mono tiny break" }, `${passport?.signature?.slice(0, 22) ?? "—"}…`),
      ),
    ),
    check && !check.valid
      ? h("p", { class: "tiny", style: { color: "var(--red)", marginTop: "8px" } }, check.reason)
      : null,
  );
}

/** Render the engine's attenuation verdict into the inline result region. */
function showAttenuation(id, result, expectSuccess) {
  const node = document.getElementById(id);
  if (!node) return;
  node.replaceChildren();
  if (result.ok) {
    node.appendChild(
      h(
        "div",
        { class: "attenuation-result is-ok" },
        h("strong", {}, expectSuccess ? "Allowed. " : "Allowed, unexpectedly. "),
        `Derived ${result.grant.subject} passport ${result.grant.id} with `,
        result.grant.capabilities.map((capability) => describeCapability(capability)).join("; "),
        `; expires ${formatTime(result.grant.expiresAt)}.`,
      ),
    );
  } else {
    node.appendChild(
      h("div", { class: "attenuation-result is-rejected" }, h("strong", {}, "Rejected. "), result.violations.join(" ")),
    );
  }
}
