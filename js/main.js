import { config } from "./config.js";
import "./lib/no-zoom.js";
import "./lib/no-copy.js";
import { route, fallback, start, parse, navigate, back, arrivedByBack, takeOwnBack } from "./router.js";
import { getState, setState, subscribe, addOne, removeOne, cartQty, cartCount } from "./store.js";
import { loadMenu, peekMenu, setAuthToken } from "./services/index.js";
import { qsa } from "./lib/dom.js";
import { addInner, errorState } from "./ui/components.js";
import { toast, closeAllSheets } from "./ui/overlays.js";
import { readyPhotos, fetchAhead } from "./lib/photos.js";
import { renderCartBar } from "./ui/cartbar.js";
import { openCustomization, openTableSheet, openAboutSheet } from "./ui/sheets.js";

import * as entry from "./screens/entry.js";
import * as authScreens from "./screens/auth.js";
import * as home from "./screens/home.js";
import * as category from "./screens/category.js";
import * as item from "./screens/item.js";
import * as search from "./screens/search.js";
import * as checkout from "./screens/checkout.js";
import * as orders from "./screens/orders.js";
import * as feedbackScreen from "./screens/feedback.js";

const app = document.getElementById("app");

/* ---------- QR entry: support real QR URLs like /?r=lorella&t=12 ---------- */
(function captureQrQuery() {
  const p = new URLSearchParams(location.search);
  const r = p.get("r") || p.get("restaurant");
  const t = p.get("t") || p.get("table");
  if (t) {
    // "&banner=classic" in the link shows the regular photo banner instead of the seasonal one, for this tab's visit.
    try {
      if (p.get("banner") === "classic") sessionStorage.setItem("tt.banner", "classic");
      else sessionStorage.removeItem("tt.banner");
    } catch { /* storage blocked: the seasonal banner shows */ }
    try { sessionStorage.removeItem("tt.place"); } catch { /* ignore */ } // a new scan starts at the top
    // Every scan starts a fresh visit at the login page: drop any earlier sign-in on this phone,
    // the same as "Sign out" (session, pending OTP, cart and this visit's orders).
    // A refresh or reopen without scanning keeps the customer signed in.
    setState({ session: null, pendingPhone: null, otpMeta: null, cart: {}, note: "", orderIds: [] });
    history.replaceState(null, "", location.pathname + `#/r/${encodeURIComponent(r || config.defaultRestaurant)}/t/${encodeURIComponent(t)}`);
  }
})();

setAuthToken(getState().session?.token);

/* ---------- Routes ---------- */
// meta.menu: needs menu loaded · meta.auth: needs a signed-in customer · meta.cartbar: shows order bar
route("/r/:rid/t/:table", entry.render, { bare: true });
route("/scan", entry.renderScan, { bare: true });
route("/login", authScreens.renderLogin, { table: true, login: true });
route("/otp", authScreens.renderOtp, { table: true, login: true });
route("/name", authScreens.renderName, { table: true, auth: true, login: true });
route("/", home.render, { table: true, auth: true, menu: true, cartbar: true });
route("/c/:id", category.render, { table: true, auth: true, menu: true, cartbar: true });
route("/i/:id", item.render, { table: true, auth: true, menu: true, cartbar: true, dish: true });
route("/search", search.render, { table: true, auth: true, menu: true, cartbar: true });
route("/cart", checkout.render, { table: true, auth: true, menu: true });
route("/orders", orders.renderList, { table: true, auth: true, menu: true });
route("/orders/:id", orders.renderDetail, { table: true, auth: true, menu: true });
route("/feedback", feedbackScreen.render, { table: true, auth: true, menu: true });
fallback(entry.renderNotFound);

/* ---------- Rendering ---------- */
let current = null;      // { destroy }
let renderToken = 0;
const scrollMemory = new Map();
const railMemory = new Map(); // how far each sideways row was swiped, so Back finds them there too
const RAILS = ".cats, .rail, .bs-row, .subtabs";
const PLACE = "tt.place";
try { history.scrollRestoration = "manual"; } catch { /* old browser */ } // the app puts the scroll back itself
// iPhones drop background tabs and reload them later: remember the spot, so the guest returns to it.
addEventListener("pagehide", () => { try { sessionStorage.setItem(PLACE, JSON.stringify([app.dataset.key, window.scrollY])); } catch { /* ignore */ } });
let place = (() => { try { const p = JSON.parse(sessionStorage.getItem(PLACE)); sessionStorage.removeItem(PLACE); return p; } catch { return null; } })();

async function render({ keepScroll = false } = {}) {
  const r = parse();
  const state = getState();
  const token = ++renderToken;

  // Guards
  if (r.meta.table && !state.table) return navigate("/scan", { replace: true });
  if (!config.loginRequired && r.meta.login) return navigate("/", { replace: true }); // login is switched off
  if (!config.dishPages && r.meta.dish) return navigate("/", { replace: true }); // dish pages are switched off
  if (r.meta.auth && config.loginRequired && !state.session) return navigate(`/login?next=${encodeURIComponent(r.path)}`, { replace: true });

  const isBack = arrivedByBack(), ownBack = takeOwnBack();
  if (!keepScroll) closeAllSheets();
  const prevKey = app.dataset.key;
  if (prevKey) {
    scrollMemory.set(prevKey, window.scrollY);
    railMemory.set(prevKey, qsa(RAILS, app).map((r) => r.scrollLeft));
  }
  const key = location.hash || "#/";

  let menu = null;
  if (r.meta.menu) {
    try {
      menu = await loadMenu(state.restaurantId);
    } catch (err) {
      if (token !== renderToken) return;
      app.innerHTML = `<main class="screen screen--center">${errorState(err.message || "Something went wrong.")}</main>`;
      app.dataset.key = key;
      splashReady();
      app.querySelector('[data-action="retry"]')?.addEventListener("click", () => render());
      return;
    }
  }
  if (token !== renderToken) return; // a newer navigation won

  current?.destroy?.();
  current = null;
  const ctx = { params: r.params, query: r.query, menu, state, isBack, rerender: () => render({ keepScroll: true }) }; // isBack: arrived by Back (category pages reopen their last tab)
  try {
    const out = await r.handler(ctx);
    if (token !== renderToken) { out?.destroy?.(); return; }
    // Forward slides in from the right, our Back button from the left; an edge swipe or a refresh in place just shows.
    out.el.classList.add(keepScroll || (isBack && !ownBack) ? "screen--still" : ownBack ? "screen--back" : prevKey ? "screen--fwd" : "screen--still");
    readyPhotos(out.el);
    app.replaceChildren(out.el);
    current = out;
  } catch (err) {
    console.error(err);
    app.innerHTML = `<main class="screen screen--center">${errorState("Something went wrong on this screen.")}</main>`;
  }
  app.dataset.key = key;
  app.dataset.cartbar = r.meta.cartbar ? "1" : "";
  renderCartBar({ visible: !!r.meta.cartbar, menu });

  const y = keepScroll ? scrollMemory.get(key) ?? window.scrollY : (scrollMemory.has(key) && isBack ? scrollMemory.get(key) : place?.[0] === key ? place[1] : 0);
  if (!r.path.startsWith("/r/")) place = null;
  if (keepScroll || isBack) {
    const was = railMemory.get(key);
    if (was) qsa(RAILS, app).forEach((el, i) => { if (was[i]) el.scrollLeft = was[i]; });
  }
  window.scrollTo(0, y);
  current?.afterMount?.();
  if (!r.path.startsWith("/r/")) settled().then(splashReady); // the QR landing only loads and moves on, so the splash stays over it
  if (!keepScroll) document.title = pageTitle(menu);
}
/** First visit only: the opening animation waits (1.5 s at most) for the fonts and the top photo, so nothing pops in after it. */
let firstLook = null;
function settled() {
  if (firstLook) return firstLook;
  const photo = app.querySelector(".hero__img, .chero__s, .pd__media img");
  const css = document.getElementById("fonts-css");
  const fonts = new Promise((ok) => { if (!css || css.media === "all") ok(); else { css.addEventListener("load", ok); css.addEventListener("error", ok); } })
    .then(() => document.fonts?.ready);
  return (firstLook = Promise.race([Promise.all([fonts, photo?.decode?.().catch(() => {})]), new Promise((ok) => setTimeout(ok, 1500))]));
}
/** Lets the opening animation (js/tabletalk-splash.js) open onto the page. */
const splashReady = () => window.TableTalkSplash?.ready();

function pageTitle(menu) {
  const name = menu?.restaurant?.name || "TableTalk";
  return `${name} · TableTalk`;
}

/* ---------- Live updates of add buttons + cart bar ---------- */
subscribe((s, prev) => {
  if (s.cart !== prev.cart) {
    const menuP = s.restaurantId ? loadMenu(s.restaurantId) : null;
    menuP?.then((menu) => {
      qsa("[data-add-for]").forEach((node) => {
        const it = menu.byId.get(node.dataset.addFor);
        if (it) node.innerHTML = addInner(it, cartQty(it.id));
      });
      renderCartBar({ visible: app.dataset.cartbar === "1", menu });
    }).catch(() => {});
  }
  if (s.session?.token !== prev.session?.token) setAuthToken(s.session?.token);
});

/* ---------- Head starts ---------- */
// The finger touches down about 0.1 s before the tap counts: use it to fetch the next page's photos.
// (Safari also only shows pressed states on pages that listen for touchstart.)
document.addEventListener("touchstart", (e) => {
  const id = e.target.closest?.('a[href^="#/c/"], [data-to]')?.matches("a")
    ? e.target.closest("a").getAttribute("href").slice(4) : e.target.closest?.("[data-to]")?.dataset.to;
  if (!id || id.startsWith("/")) return;
  peekMenu(getState().restaurantId)?.then((m) => {
    const c = m.categories.find((x) => x.id === id);
    if (c) fetchAhead([c.hero, ...m.items.filter((i) => i.categoryId === id).slice(0, 4).map((i) => i.image)], { now: true });
  }).catch(() => {});
}, { passive: true });
// Once the first page has settled, quietly fetch the category banners one by one.
setTimeout(() => {
  if (navigator.connection?.saveData) return;
  peekMenu(getState().restaurantId)?.then((m) => fetchAhead([...new Set(m.categories.filter((c) => !c.backSoon && !c.noHero).map((c) => c.hero))])).catch(() => {});
}, 5000);
// iPhones open the keyboard only during the tap itself, before Search is on screen: hold it open with a stand-in box.
document.addEventListener("click", (e) => {
  if (!e.target.closest('a[href="#/search"]') || !matchMedia("(pointer: coarse)").matches) return;
  const box = document.createElement("input");
  box.setAttribute("aria-hidden", "true"); box.tabIndex = -1;
  box.style.cssText = `position:absolute;top:${window.scrollY + 60}px;left:20px;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px`;
  document.body.append(box);
  box.focus({ preventScroll: true });
  setTimeout(() => box.remove(), 1000);
});

/* ---------- Delegated actions ---------- */
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-action]");
  if (!t) return;
  const a = t.dataset.action;
  const id = t.dataset.id;
  switch (a) {
    case "cart-add":
    case "cart-inc": {
      e.preventDefault();
      const wasEmpty = cartCount() === 0;
      addOne(id);
      if (wasEmpty && navigator.vibrate) navigator.vibrate(8);
      // move focus to the new + button so keyboard users keep their place
      requestAnimationFrame(() => document.querySelector(`[data-add-for="${CSS.escape(id)}"] [data-action="cart-inc"]`)?.focus({ preventScroll: true }));
      break;
    }
    case "cart-dec": {
      e.preventDefault();
      const willEmpty = cartQty(id) === 1;
      removeOne(id);
      if (willEmpty) requestAnimationFrame(() => document.querySelector(`[data-add-for="${CSS.escape(id)}"] [data-action="cart-add"]`)?.focus({ preventScroll: true }));
      break;
    }
    case "back":
      e.preventDefault();
      back(t.dataset.fallback || "/");
      break;
    case "go":
      e.preventDefault();
      navigate(t.dataset.to);
      break;
    case "veg-toggle": {
      e.preventDefault();
      const on = !getState().vegMode;
      setState({ vegMode: on });
      toast(on ? "Veg Mode Activated" : "Veg Mode Deactivated");
      current?.onVegChange ? current.onVegChange(on) : render({ keepScroll: true });
      break;
    }
    case "open-custom": {
      e.preventDefault();
      const menu = await loadMenu(getState().restaurantId);
      const it = menu.byId.get(id);
      if (!it) break;
      const sub = menu.categories.find((c) => c.id === it.categoryId)?.subcategories?.find((sc) => sc.id === it.subcategoryId);
      // A dish's own option groups win over its own add-ons, which win over its section's.
      const groups = it.addOnGroups
        || (it.addOns ? [{ title: it.addOnsTitle, addOns: it.addOns }] : [{ title: sub?.addOnsTitle, addOns: sub?.addOns || [] }]);
      openCustomization(it, groups);
      break;
    }
    case "feedback":
      e.preventDefault();
      navigate("/feedback");
      break;
    // Google "Review" tile on Home while Lorella's review link isn't set yet (restaurant.reviewUrl, 21 Dec 2026).
    case "review-soon":
      e.preventDefault();
      toast("Google reviews are coming soon", { icon: "info" });
      break;
    // Home header ⋮ button: the restaurant's "About" sheet (20 Dec 2026).
    case "more":
      e.preventDefault();
      loadMenu(getState().restaurantId).then((m) => openAboutSheet(m.restaurant)).catch(() => toast("Couldn't load the restaurant details. Try again.", { icon: "error" }));
      break;
    case "table-menu":
      e.preventDefault();
      openTableSheet();
      break;
  }
});

start(() => render());

/* Expose for debugging in development only */
if (config.useMocks) window.__tt = { getState, setState, navigate };
