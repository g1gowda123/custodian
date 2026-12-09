# Design system

Custodian's interface is a **Material Design 3** dark scheme with a custom palette: **olive-grove surfaces, a sage primary, and an oxidized-copper secondary**. The goal is a security tool that feels calm, deliberate and legible under pressure — not a demo with decorative gradients.

## Why Material 3

Material 3 gives the product a complete, testable interaction language rather than a pile of one-off styles:

- **Tonal surfaces** separate the page, cards, raised containers and controls without heavy borders.
- **State layers** make hover, focus and press states consistent on every interactive element.
- **A type scale** keeps dense decision traces readable while giving page titles a clear hierarchy.
- **Shape and elevation** encode function: full-round actions, 20px cards, 8px status chips, 28px dialogs.
- **Accessibility defaults** (40px touch targets, visible focus, text-backed status) are built into the components.

No framework is used. The design system is a token layer plus component overrides in `styles.css`, so it ships with zero runtime dependencies and no build step.

## Palette

The palette is intentionally **not** the default blue-violet gradient associated with AI products, and it avoids both parchment nostalgia and neo-brutalist borders. It reads as a modern operations console.

| Token | Value | Use |
|---|---|---|
| `--md-primary` | `#a8d5b5` | primary actions, links, active icons |
| `--md-on-primary` | `#0c2c16` | text on primary |
| `--md-primary-container` | `#274a31` | navigation indicator, tonal success |
| `--md-on-primary-container` | `#c4f0cf` | text on primary container |
| `--md-secondary` | `#d8b98d` | eyebrow labels, taint, risk accents |
| `--md-secondary-container` | `#574020` | review/attention chips, segmented selection |
| `--md-tertiary` | `#e0b4a3` | clay accent for secondary information |
| `--md-surface` | `#0f130f` | page background |
| `--md-surface-container-low` | `#171c16` | cards and navigation rail |
| `--md-surface-container` | `#1b201a` | raised sections, hero |
| `--md-surface-container-high` | `#252a24` | chips, switches, nested controls |
| `--md-on-surface` | `#e3e8df` | primary text |
| `--md-on-surface-variant` | `#b7c2b4` | secondary text |
| `--md-outline` | `#8a9487` | control outlines, focus |
| `--md-outline-variant` | `#3f493e` | dividers, field borders |
| `--md-error` | `#ffb4a8` | destructive text and outlines |
| `--md-error-container` | `#93000a` | blocked and tampered surfaces |

Surfaces are warm near-black greens, not pure black, so elevation is visible without shadows. Copper is reserved for attention, risk and provenance; it never competes with the primary action.

## Type scale

The app uses the system stack with Inter and Roboto first, so there are no network font requests and no layout shift.

| Role | Size / weight | Example |
|---|---|---|
| Display / page title | `clamp(28px, 3.2vw, 40px)` / 600 | “Watch the kernel decide” |
| Section title | 16px / 600 | card titles |
| Body | 14–15px / 400 | decision explanations |
| Label | 11–12.5px / 500–600, `0.2–0.5px` tracking | chips, table headers, metadata |
| Data | tabular numerals / 600 | risk scores, counts, hashes |

Numbers use `font-variant-numeric: tabular-nums` so columns and live counters do not jitter.

## Components

- **Navigation rail:** 52px items, 26px radius, a sage tonal indicator for the active view, Material Symbols-style inline SVG icons. Below 860px it becomes a modal drawer with a scrim.
- **Top app bar:** 64px on desktop; on narrow screens it wraps to a second row so the status, freeze switch and reset action never overflow.
- **Buttons:** 40px high, full-round, filled primary, tonal approve, outlined destructive, text ghost. Hover and focus are state layers, not gradients.
- **Cards:** 20px radius, `surface-container-low`, 1px hairline at 8% opacity. No stacked shadows.
- **Chips and badges:** 8px radius, tonal colour pairs; every state also carries a word (`Allowed`, `Needs review`, `Blocked`).
- **Inputs:** 12px radius, dark inset field, sage focus ring; the policy editor is monospace.
- **Switch:** 52×32px Material track and thumb, with a visible label at every breakpoint.
- **Dialogs and snackbars:** 28px dialogs on `surface-container-high`; inverse-surface snackbars.
- **Charts:** flat 6px tracks, sage/copper/error fills, printed values and accessible labels — never colour alone.

## Accessibility

- Contrast: body text is 15:1 on the page; secondary text is 10:1; tonal chip pairs are 7.2:1 or better.
- Focus: a 3px sage `:focus-visible` ring on every control; focus is preserved across re-renders.
- Touch: interactive controls are at least 32px high, primary actions 40px.
- Motion: `prefers-reduced-motion` removes the pulse and transitions.
- Semantics: landmarks, a skip link, real buttons and a table for benchmark transforms; charts have `role="img"` and text labels.
- No colour-only status: each badge includes its decision as text.

## Responsive behaviour

| Width | Layout |
|---|---|
| ≥1080px | four-column metric grids, two-column hero and compiler |
| 860–1079px | two-column metrics, single-column hero |
| <860px | navigation drawer, single-column content |
| <640px | wrapped top app bar, stacked hero actions, compact cards |

Verified at 320×720, 360×800, 390×844, 768×1024, 1024×768 and 1440×900 across all eight routes, plus the mobile drawer.

## Constraints

- **No external assets.** The CSP allows only same-origin scripts and styles, so icons are inline SVG and fonts are the system stack.
- **No runtime dependencies.** The design is CSS and DOM; charts are drawn with DOM elements.
- **No build step.** Tokens and component overrides live in `styles.css`.
- **Print.** The print stylesheet switches to a white background and dark text.

## Where to change things

| Goal | Location |
|---|---|
| Palette and spacing tokens | `:root` in `styles.css` |
| Component overrides | the component and view rules in `styles.css` (the file is organised tokens → shell → components → views → print) |
| Icons | inline SVG in `index.html` (navigation) and glyphs in `js/ui/widgets.js` |
| Charts | `js/ui/charts.js` |
| Rail and drawer behaviour | `.sidebar` / `.nav-item` rules and `js/app.js` |

The screenshots in [`screenshots/`](screenshots/) are captured at 1440×900 and 390×844 from the running app.
