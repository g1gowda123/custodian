/**
 * Tiny DOM helpers.
 *
 * Rules:
 *  - Never assign untrusted data to innerHTML. All text goes through
 *    textContent, which neutralises HTML/script injection.
 *  - Attributes are whitelisted by behaviour (events, aria, data, style).
 */

/**
 * Create an element.
 * @param {string} tag
 * @param {Record<string, any>} [props]
 * @param {...any} children
 * @returns {HTMLElement}
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  if (!props) props = {};

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;

    if (key === "class" || key === "className") {
      element.className = String(value);
      continue;
    }
    if (key === "dataset" && typeof value === "object") {
      for (const [dataKey, dataValue] of Object.entries(value)) {
        if (dataValue !== null && dataValue !== undefined) element.dataset[dataKey] = String(dataValue);
      }
      continue;
    }
    if (key === "style" && typeof value === "object") {
      for (const [styleKey, styleValue] of Object.entries(value)) {
        element.style.setProperty(styleKey, String(styleValue));
      }
      continue;
    }
    if (key === "text" && value !== undefined) {
      element.textContent = String(value);
      continue;
    }
    if (/^on[A-Z]/.test(key) && typeof value === "function") {
      element.addEventListener(key.slice(2).toLowerCase(), value);
      continue;
    }
    if (key === "html") {
      // Only used with constant, developer-authored markup (e.g. inline SVG).
      throw new Error("h(): raw html is not allowed");
    }
    if (key in element && typeof element[key] !== "function") {
      try {
        element[key] = value;
        continue;
      } catch {
        /* fall through to attribute */
      }
    }
    element.setAttribute(key, value === true ? "" : String(value));
  }

  append(element, children);
  return element;
}

/** Append children, flattening arrays and skipping nullish/false values. */
export function append(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) parent.appendChild(child);
    else parent.appendChild(document.createTextNode(String(child)));
  }
}

/** Replace all children of a node. */
export function replace(node, ...children) {
  node.replaceChildren();
  append(node, children);
}

/** Shorthand for a document fragment. */
export function fragment(...children) {
  const frag = document.createDocumentFragment();
  append(frag, children);
  return frag;
}

/** Format a money amount safely. */
export function money(amount, currency = "USD") {
  if (!Number.isFinite(Number(amount))) return "—";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(
      Number(amount),
    );
  } catch {
    return `$${Number(amount).toFixed(2)}`;
  }
}

/** Absolute local time, e.g. "Dec 8, 14:32". */
export function formatTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Clock time only, e.g. "14:32". */
export function formatClock(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" }).format(date);
}

/** Relative time, e.g. "3 min ago". */
export function relativeTime(value, now = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (Number.isNaN(seconds)) return "—";
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}

/** Shorten a hex hash for display. */
export function shortHash(hash, size = 10) {
  if (!hash) return "—";
  return `${hash.slice(0, size)}…${hash.slice(-4)}`;
}

/** Decision copy shared across views. */
export const DECISION_META = {
  allow: { label: "Allowed", badge: "badge-allow", tone: "allow" },
  review: { label: "Needs review", badge: "badge-review", tone: "review" },
  block: { label: "Blocked", badge: "badge-block", tone: "block" },
};

/** Map a stored event status to a decision-like badge. */
export const STATUS_META = {
  pending: { label: "Awaiting you", badge: "badge-review" },
  allowed: { label: "Auto-approved", badge: "badge-allow" },
  approved: { label: "Approved by you", badge: "badge-allow" },
  blocked: { label: "Blocked", badge: "badge-block" },
  denied: { label: "Denied by you", badge: "badge-block" },
};

/** Clamp a number into a range. */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}
