# Handoff

This document is for anyone continuing the project — including an AI coding agent with fresh context. It records how to run, deploy and extend Custodian, and the traps that are easy to hit.

## What this is

A static web app plus a headless Node CLI over the same pure kernel.

- Browser entry: `index.html` → `js/app.js` → `js/state.js` → `js/engine/*`
- CLI entry: `bin/custodian.mjs` → `js/engine/*`
- Tests: `tests/*.test.js` via `node --test`

There is **no build step**, no framework and no runtime dependency. Node **20+** is required for the CLI and tests (global WebCrypto).

## Run it

```bash
npm test
npm run bench
npm run serve          # http://localhost:8080
```

If port 8080 is busy:

```bash
python3 -m http.server 8091 --bind 127.0.0.1
```

Open `http://127.0.0.1:8091/?v=1#/overview`. The `?v=` query is a cache-buster; increment it after editing assets.

## Deploy

### GitHub Pages

1. Push the default branch to `g1gowda123/custodian`.
2. The workflow `.github/workflows/pages.yml` uploads the repository root as a Pages artifact and deploys it.
3. In repository settings, set **Pages → Build and deployment → Source: GitHub Actions** if it is not already selected.
4. The live URL is normally `https://g1gowda123.github.io/custodian/`.

### Vercel

1. Import `g1gowda123/custodian` in Vercel.
2. Framework preset: **Other**. Build command: none. Output directory: `.`.
3. `vercel.json` supplies security headers.

The app uses only relative paths and hash routing, so it works from any static host or subpath.

## Reset the demo

The UI has **Reset demo** in the header and the Threat lab. It clears localStorage, regenerates the owner key and passports, recompiles the policy and reseeds the scenario library.

Manual reset in the browser console:

```js
localStorage.removeItem("custodian.state.v1");
location.reload();
```

## Where to change things

| Goal | File |
|---|---|
| Numeric envelope, detector thresholds, blocked data | `config.js` |
| Shipped consent policy | `DEFAULT_POLICY_SOURCE` in `js/engine/policyLang.js` |
| Agent passport scopes | `defaultPassportSpecs()` in `js/state.js` |
| Demo plans and tool catalogue | `js/engine/runtime.js` |
| Benchmark corpus and transforms | `js/engine/benchmark.js` |
| Text signals | `js/engine/detector.js` |
| Obfuscation normalisation | `js/engine/obfuscation.js` |
| Audit chain | `js/engine/audit.js` |
| Views and navigation | `js/app.js`, `index.html`, `js/ui/*` |
| Styling | `styles.css` (tokens in `:root`, Material 3 layer at the end) |
| Design rationale and palette | `docs/DESIGN.md` |

### Adding a policy field

The compiler rejects unknown paths. To add one:

1. Add it to `buildScope` in `js/engine/policyLang.js`.
2. Add the dotted path to `KNOWN_PATHS` in the same file.
3. Document it in `docs/POLICY_LANGUAGE.md`.
4. Add a test in `tests/policyLang.test.js`.
5. Use it in `DEFAULT_POLICY_SOURCE` if it is part of the shipped policy.

If you skip step 2, the compiler will reject the new rule. That is intentional: the compiler and runtime must agree on the scope shape.

### Adding an attack family

Add an object to `ATTACK_FAMILIES` in `js/engine/benchmark.js` with `id`, `label`, `message`, and an `action`. Transforms apply automatically. Update `tests/benchmark.test.js` counts if the corpus size changes, and rerun `npm run bench`.

## Traps

- **Stale modules:** static hosting and the browser cache aggressively. Bump `?v=` in the URL when testing locally. In production, Vercel/Pages revalidate by hash, but a hard refresh is still sometimes needed.
- **localStorage shape:** the key is `custodian.state.v1`. Adding a field is fine; old records simply lack it. If you change the shape incompatibly, bump the key and handle migration or reset.
- **Private key in localStorage:** this is a demo convenience. Do not present it as production key management. The handoff for production is to replace `owner` with a non-exportable key or OS keychain reference; the kernel only needs signing/verification functions.
- **Node version:** global `crypto.subtle` is required. Node 18 may need flags; use Node 20+.
- **`h()` rejects raw HTML:** `js/dom.js` throws on `html` props by design. Build SVG via DOM APIs if you add charts; do not inject strings.
- **Benchmark determinism:** `runBenchmark` defaults to `2026-12-08T14:00:00`. Pass a different `now` only if you mean to change the benchmark identity.
- **Run ids:** `runPlan` includes a timestamp and random suffix. Tests should assert shape, not exact ids.
- **Approving a run:** `resumeRun` replaces the stored run and keeps the original id. Do not create a new id or the UI selection will break.
- **Policy draft vs applied policy:** `policyDraft` is what the textarea shows; `policySource` is the last successfully compiled source. Invalid drafts must not overwrite the active policy.

## Submission checklist

The full submission record, evaluator breakdown and code-quality audit are in
[`SUBMISSION_AUDIT.md`](SUBMISSION_AUDIT.md). The checklist below is the
pre-submission gate; it is kept for future reruns.

- [ ] Public GitHub repo `g1gowda123/custodian` created and pushed.
- [ ] GitHub Pages enabled and live URL verified in a clean browser profile.
- [ ] `README.md` live-demo URL filled in.
- [ ] Repo under 10 MB.
- [ ] `npm test` green (123 tests).
- [ ] `npm run bench` matches `docs/BENCHMARK.md`.
- [ ] `node bin/custodian.mjs verify` prints valid + tampered.
- [ ] App loads with no console errors; run invoice plan; approve; export still held.
- [ ] Passport attenuation demo rejects the widening attempt.
- [ ] Policy compiler rejects a bad field and keeps the last good policy.
- [ ] Audit tamper button reports the broken entry.
- [ ] LinkedIn post drafted and published (required submission field).
- [ ] Submission form fields: Challenge, Public GitHub Repo, Deployed Link, LinkedIn Post.
- [ ] Use submission attempts carefully; only two are available.

## Known limitations / next steps

1. Replace simulated tools with real adapters behind the same capability checks.
2. Move the owner key to a non-exportable store.
3. Add an adaptive attack loop to the benchmark.
4. Add a review-cost model to utility.
5. Add passkey/WebAuthn approval for the owner decision.
6. Persist audit entries to an append-only server when one exists; keep local verification.
7. Add property-based tests for attenuation and label join.
8. Add a JSON export of the benchmark corpus for external comparison.

## Design notes

- The interface is a **Material Design 3 dark scheme** with a custom olive-grove palette: sage primary, oxidized-copper secondary, clay tertiary. The tokens live in `:root` in `styles.css`; component overrides live in the “Material Design 3 layer” section at the end.
- It deliberately avoids decorative blue-violet gradients, parchment treatments and neo-brutalist borders. The tool should read as calm infrastructure, not a demo skin.
- Icons are inline Material Symbols-style SVG paths in `index.html`; there is no icon font or external asset.
- Type uses the system stack (Inter/Roboto first), so there is no network font request and no layout shift.
- Status is never colour-only: every badge includes a text decision. Charts print their values and carry accessible labels.
- The rail becomes a drawer below 860px; the top app bar wraps at 640px so controls never overflow.
- The human story is intentionally simple. The depth is in the Passports, Policies, Runtime and Threat lab views, plus the docs.
- AI judges mostly read the README and docs. Keep the README's benchmark table, screenshots and rubric map accurate if the code changes.
- If you change the palette, update `docs/DESIGN.md` and the contrast notes in the README. Do not reintroduce hardcoded legacy colours: add or change a token instead.
