/**
 * Custodian application shell.
 *
 * Boots the store, wires navigation, the global freeze and the toast region,
 * then renders the active view. Views are pure functions of state.
 */

import { createStore, computeStats } from "./state.js";
import { h, replace } from "./dom.js";
import { renderOverview } from "./ui/overview.js";
import { renderApprovals } from "./ui/approvals.js";
import { renderActivity } from "./ui/activity.js";
import { renderPassports } from "./ui/passports.js";
import { renderRuntime } from "./ui/runtime.js";
import { renderPolicies } from "./ui/policies.js";
import { renderLab } from "./ui/lab.js";
import { renderAbout } from "./ui/about.js";

const VIEWS = {
  overview: { title: "Overview", render: renderOverview },
  approvals: { title: "Approvals", render: renderApprovals },
  passports: { title: "Passports", render: renderPassports },
  runtime: { title: "Runtime console", render: renderRuntime },
  activity: { title: "Audit trail", render: renderActivity },
  policies: { title: "Policies", render: renderPolicies },
  lab: { title: "Threat lab", render: renderLab },
  about: { title: "Why Custodian", render: renderAbout },
};

const store = createStore();

const ui = {
  view: document.getElementById("view"),
  nav: Array.from(document.querySelectorAll("[data-view]")),
  approvalsCount: document.querySelector('[data-count="approvals"]'),
  statusChip: document.getElementById("agent-status"),
  statusText: document.getElementById("agent-status-text"),
  freezeToggle: document.getElementById("freeze-toggle"),
  freezeBanner: document.getElementById("freeze-banner"),
  unfreeze: document.getElementById("unfreeze"),
  reset: document.getElementById("reset-demo"),
  toast: document.getElementById("toast"),
  sidebar: document.querySelector(".sidebar"),
  menu: document.getElementById("menu-toggle"),
};

let currentView = null;
let toastTimer = null;

function activeView() {
  const name = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return VIEWS[name] ? name : "overview";
}

function navigate(name) {
  if (!VIEWS[name]) name = "overview";
  if (activeView() === name) {
    render();
    return;
  }
  window.location.hash = `#/${name}`;
}

function toast(message) {
  ui.toast.textContent = message;
  ui.toast.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    ui.toast.hidden = true;
  }, 4200);
}

function refresh() {
  render();
}

function render() {
  const state = store.getState();
  if (!state.hydrated) return;

  const name = activeView();
  const changedView = name !== currentView;
  const firstRender = currentView === null;
  currentView = name;
  const view = VIEWS[name];

  // Remember keyboard focus so re-rendering does not throw the user out.
  const focused = document.activeElement;
  const focusId = focused && focused.id ? focused.id : null;

  const ctx = { store, navigate, toast, refresh };
  try {
    replace(ui.view, view.render(state, ctx));
  } catch (error) {
    replace(
      ui.view,
      h(
        "div",
        { class: "card" },
        h("h1", { class: "view-title" }, "Something went wrong"),
        h("p", { class: "view-lead" }, "The view could not be rendered. Your data is still stored locally."),
        h("pre", { class: "mono", style: { whiteSpace: "pre-wrap" } }, String(error && error.message ? error.message : error)),
        h("button", { class: "btn", type: "button", onClick: () => store.reset() }, "Reset demo"),
      ),
    );
    // eslint-disable-next-line no-console
    console.error(error);
  }

  // Navigation state.
  for (const item of ui.nav) {
    if (item.dataset.view === name) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }

  // Approvals badge + status chip.
  const stats = computeStats(state);
  if (stats.pending > 0) {
    ui.approvalsCount.hidden = false;
    ui.approvalsCount.textContent = String(stats.pending);
  } else {
    ui.approvalsCount.hidden = true;
  }

  ui.statusChip.classList.toggle("is-frozen", state.frozen);
  ui.freezeToggle.setAttribute("aria-checked", String(state.frozen));

  if (state.frozen) {
    ui.statusText.textContent = "Agents frozen";
  } else if (stats.budget.exceeded) {
    ui.statusText.textContent = "Approval budget exceeded";
  } else if (stats.pending > 0) {
    ui.statusText.textContent = `${stats.pending} awaiting your decision`;
  } else {
    ui.statusText.textContent = "All agents supervised";
  }

  ui.freezeBanner.hidden = !state.frozen;

  document.title = `${view.title} · Custodian`;
  document.documentElement.dataset.view = name;

  if (changedView) {
    if (!firstRender) ui.view.scrollIntoView({ block: "start" });
    ui.view.focus({ preventScroll: true });
  } else if (focusId) {
    const next = document.getElementById(focusId);
    if (next && typeof next.focus === "function") next.focus({ preventScroll: true });
  }

  // Close the mobile drawer after a navigation.
  closeMenu();
}

function closeMenu() {
  if (!ui.sidebar.classList.contains("is-open")) return;
  ui.sidebar.classList.remove("is-open");
  ui.menu.setAttribute("aria-expanded", "false");
}

function toggleMenu() {
  const open = !ui.sidebar.classList.contains("is-open");
  ui.sidebar.classList.toggle("is-open", open);
  ui.menu.setAttribute("aria-expanded", String(open));
}

/* ------------------------------------------------------------------ wiring */

for (const item of ui.nav) {
  item.addEventListener("click", () => navigate(item.dataset.view));
}

window.addEventListener("hashchange", render);

ui.freezeToggle.addEventListener("click", () => {
  const state = store.getState();
  const next = !state.frozen;
  store.setFreeze(next);
  toast(next ? "All agents frozen. New actions will be blocked." : "Freeze lifted. Agents may act again.");
});

ui.unfreeze.addEventListener("click", () => {
  store.setFreeze(false);
  toast("Freeze lifted.");
});

ui.reset.addEventListener("click", async () => {
  if (!window.confirm("Reset the demo? This clears local decisions and restores the seeded scenario library.")) return;
  await store.reset();
  toast("Demo reset to its seeded state.");
});

ui.menu.addEventListener("click", toggleMenu);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeMenu();
    if (!ui.toast.hidden) ui.toast.hidden = true;
  }
});

store.subscribe(render);

/* -------------------------------------------------------------------- boot */

store.init().then(() => {
  if (!window.location.hash) window.location.hash = "#/overview";
  render();
});
