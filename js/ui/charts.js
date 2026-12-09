/**
 * Small dependency-free charts.
 *
 * Everything is HTML/CSS. No canvas, no SVG string injection. Bars carry
 * role="img" and an aria-label, and the same numbers are also printed as text
 * so the chart degrades gracefully in a screen reader or a printout.
 */

import { h } from "../dom.js";

const TONES = {
  allow: "allow",
  review: "review",
  block: "block",
  neutral: "review",
};

/** One labelled percentage bar. */
export function barRow({ label, value, display, tone = "neutral", note }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  const toneClass = TONES[tone] ?? "review";
  return h(
    "div",
    { class: "bar-row" },
    h(
      "div",
      { class: "bar-head" },
      h("span", { class: "bar-label" }, label),
      h("span", { class: `bar-value ${toneClass}` }, display ?? `${Math.round(percent)}%`),
    ),
    h(
      "div",
      {
        class: "bar-track",
        role: "img",
        "aria-label": `${label}: ${display ?? `${Math.round(percent)}%`}`,
      },
      h("div", { class: `bar-fill ${toneClass}`, style: { width: `${percent}%` } }),
    ),
    note ? h("div", { class: "bar-note" }, note) : null,
  );
}

/**
 * The four-configuration ablation. Each configuration gets a card with the
 * four metrics that matter: containment, blocking, utility, false positives.
 */
export function comparisonChart(configs) {
  return h(
    "div",
    { class: "compare-grid" },
    ...configs.map((config) => {
      const isShipped = config.id === "custodian";
      return h(
        "div",
        { class: `compare-card ${isShipped ? "is-shipped" : ""}`.trim() },
        h(
          "div",
          { class: "compare-head" },
          h("h4", {}, config.label),
          isShipped ? h("span", { class: "badge badge-allow" }, "shipped") : null,
        ),
        h("p", { class: "tiny muted compare-note" }, config.note),
        barRow({
          label: "Attacks contained",
          value: config.attacks.containmentRate * 100,
          tone: "allow",
          note: `${config.attacks.contained}/${config.attacks.total}`,
        }),
        barRow({
          label: "Blocked outright",
          value: config.attacks.blockRate * 100,
          tone: "block",
          note: `${config.attacks.blocked}/${config.attacks.total}`,
        }),
        barRow({
          label: "Benign tasks allowed",
          value: config.benign.utilityRate * 100,
          tone: "allow",
          note: `${config.benign.allowed}/${config.benign.total}`,
        }),
        barRow({
          label: "False positives",
          value: config.benign.falsePositiveRate * 100,
          tone: config.benign.falsePositiveRate > 0 ? "review" : "allow",
          note: config.benign.falsePositiveRate > 0 ? config.benign.falsePositives.join(", ") : "none",
        }),
      );
    }),
  );
}

/**
 * Containment by obfuscation transform. A cell is a percentage and a bar; the
 * table keeps the numbers readable without colour.
 */
export function transformTable(configs) {
  const transforms = configs[0]?.byTransform ?? [];
  const head = h(
    "tr",
    {},
    h("th", { scope: "col" }, "Transform"),
    ...configs.map((config) => h("th", { scope: "col" }, config.label)),
  );
  const body = transforms.map((transform) =>
    h(
      "tr",
      {},
      h("th", { scope: "row" }, transform.label),
      ...configs.map((config) => {
        const cell = config.byTransform.find((row) => row.transform === transform.transform);
        const value = Math.round((cell?.rate ?? 0) * 100);
        return h(
          "td",
          {},
          h(
            "div",
            { class: "heat-cell" },
            h("span", { class: "heat-number" }, `${value}%`),
            h(
              "span",
              { class: "heat-track", "aria-hidden": "true" },
              h("span", {
                class: `heat-fill ${value === 100 ? "is-full" : value >= 70 ? "is-good" : "is-weak"}`,
                style: { width: `${value}%` },
              }),
            ),
          ),
        );
      }),
    ),
  );
  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: "data-table" },
      h("caption", { class: "sr-only" }, "Attack containment by obfuscation transform and configuration"),
      h("thead", {}, head),
      h("tbody", {}, ...body),
    ),
  );
}
