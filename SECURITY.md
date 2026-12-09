# Security policy

## Reporting

This is a hackathon prototype. If you find a vulnerability, please open a private security advisory on the GitHub repository rather than a public issue. Include:

- the affected file or view;
- steps to reproduce;
- the impact you believe it has;
- any suggested fix.

There is no bug bounty.

## Scope

In scope:

- the pure kernel in `js/engine/`;
- the browser adapter and persistence in `js/state.js` and `js/storage.js`;
- the CLI in `bin/custodian.mjs`;
- the static app's headers and rendering (`index.html`, `js/dom.js`, `js/ui/`).

Out of scope:

- the demo's simulated tools (payments, email, files);
- localStorage access by an attacker who already controls the browser profile;
- WebCrypto implementation flaws;
- denial of service against the local browser.

## Security properties

Custodian aims to provide:

1. **Explicit authority.** An action outside a signed passport cannot execute.
2. **Monotonic delegation.** A derived passport cannot be wider than its parent.
3. **Provenance gating.** A consequential write influenced by untrusted content requires a human.
4. **One-time release.** Approval releases one step, not the agent or the data flow.
5. **Inalienable blocks.** Frozen state, blocked data, audit deletion and detected injection cannot be approved.
6. **Interrupt budget.** Approval flooding freezes the agents.
7. **Tamper evidence.** Audit edits are detectable.
8. **Local-only operation.** No runtime network calls; strict CSP.

## Demo caveat

The private owner key is exported as a JWK and stored in `localStorage` so the demo can sign passports on first load. This is **not** production key management. A real deployment must use a non-exportable key, the OS keychain, or a hardware token, and must authenticate the owner before any approval.

## Cryptographic choices

- **ECDSA P-256 / SHA-256** for signatures, via WebCrypto.
- **SHA-256** for the audit hash chain.
- **Canonical JSON** (sorted keys, no whitespace) for signed payloads.
- **Key id** is the first 16 hex characters of SHA-256 over the public JWK's `crv`, `kty`, `x`, `y`.
- Signatures are base64url encoded.

These are standard, widely implemented primitives. The project does not implement its own cryptography.

## Data handling

- All state is local.
- No analytics, telemetry, remote fonts or third-party scripts.
- The demo contains no real personal data; all emails and recipients are fictional `.example` addresses.
- Clearing the site data removes everything.

## Safety

Custodian is defensive. The adversarial corpus is synthetic and only tests the owner's own guardrails. The app does not generate attacks against third parties, does not move money, and does not send email.
