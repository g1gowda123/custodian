/**
 * Safe local persistence.
 *
 * The demo keeps everything on-device. Storage access is wrapped because
 * localStorage can throw in private modes, in sandboxed iframes, or when the
 * quota is full. A failure must never break the app.
 */

const KEY = "custodian.state.v1";

/** @returns {object|null} */
export function loadState() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** @param {object} state */
export function saveState(state) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Remove the persisted snapshot from localStorage (used by "Reset demo"). */
export function clearState() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export { KEY };
