import { el, esc, lockScroll, unlockScroll, qsa } from "../lib/dom.js";
import { icons } from "../lib/icons.js";

const root = () => document.getElementById("overlay-root");
const stack = [];

/**
 * Keeps Safari's bottom strip see-through while an overlay is open (phones, iOS 26).
 * Safari paints that strip solid when a fixed layer touches the screen edge, and has nothing to show behind it when
 * the page itself is pinned. So the overlay is laid on the page at the current scroll position, its dim layer runs
 * on past the screen edges (never past the page), and scrolling is stopped by ignoring drags instead.
 * Returns a function that undoes it.
 */
function layOnPage(node) {
  const app = document.getElementById("app");
  const scrim = node.querySelector(".sheet__scrim");
  const place = () => {
    const y = Math.max(0, window.scrollY), h = window.innerHeight;
    const above = Math.min(300, y);
    const below = Math.min(300, Math.max(0, app.offsetHeight - y - h));
    node.style.top = `${y}px`;
    node.style.height = `${h}px`;
    scrim.style.top = `${-above}px`;
    scrim.style.bottom = `${-below}px`;
  };
  node.classList.add("sheet--onpage");
  place();
  const ro = new ResizeObserver(place);
  ro.observe(app);
  addEventListener("scroll", place, { passive: true });
  addEventListener("resize", place);
  return () => { ro.disconnect(); removeEventListener("scroll", place); removeEventListener("resize", place); };
}

/** The part of the sheet under the finger that can scroll, if any. */
function scrollerAt(target, node) {
  for (let e = target instanceof Element ? target : null; e && e !== node; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  }
  return null;
}

/**
 * Touch and wheel handling while a sheet is open. The page underneath stays exactly where it is (it isn't pinned,
 * which used to make banners jump). A bottom sheet follows the finger down from anywhere once its own content is at
 * the top, and closes on a long enough drag or a quick flick, like an iOS sheet.
 */
function handleDrags(node, panel, close, { canDrag }) {
  const scrim = node.querySelector(".sheet__scrim");
  let x0 = 0, y0 = 0, mode = "", from = null, dy = 0, last = [];
  node.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) return;
    ({ clientX: x0, clientY: y0 } = e.touches[0]);
    from = scrollerAt(e.target, node);
    mode = ""; dy = 0; last = [];
  }, { passive: true });
  node.addEventListener("touchmove", (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    if (!mode) {
      const down = y - y0 > 0 && y - y0 > Math.abs(x - x0);
      if (canDrag && down && panel.contains(e.target) && !(from?.scrollTop > 0) && !e.target.closest("input, textarea")) {
        mode = "drag"; panel.style.transition = "none"; panel.style.animation = "none";
      } else mode = from ? "scroll" : "hold";
    }
    if (mode === "scroll") return;
    if (e.cancelable) e.preventDefault();
    if (mode !== "drag") return;
    dy = Math.max(0, y - y0);
    last.push([e.timeStamp, y]); if (last.length > 4) last.shift();
    panel.style.transform = `translate3d(0, ${dy}px, 0)`;
    scrim.style.opacity = String(Math.max(0, 1 - dy / panel.offsetHeight));
  }, { passive: false });
  const end = (e) => {
    if (mode !== "drag") return;
    mode = "";
    const [t0, p0] = last[0], [t1, p1] = last[last.length - 1];
    const fresh = e.timeStamp - t1 < 80; // a pause before letting go isn't a flick
    const speed = fresh && t1 > t0 ? (p1 - p0) / (t1 - t0) : 0; // px per ms
    panel.style.transition = "";
    if (e.type === "touchend" && (dy > Math.min(120, panel.offsetHeight * 0.35) || (dy > 12 && speed > 0.5))) {
      panel.style.animation = ""; // leaves from where the finger let go
      close();
    } else { panel.style.transform = ""; scrim.style.opacity = ""; }
  };
  node.addEventListener("touchend", end);
  node.addEventListener("touchcancel", end);
  node.addEventListener("wheel", (e) => { if (!scrollerAt(e.target, node)) e.preventDefault(); }, { passive: false });
}

/**
 * Bottom sheet. `content` is HTML; `onMount(panel, close)` wires behaviour.
 * `onPage` is for small floating cards: see layOnPage. Sheets that sit on the bottom edge don't use it.
 * `onLeave` runs the moment it starts to close (`leaveMs` is how long the closing takes), `onClose` once it is gone.
 * Returns { close }. Escape, backdrop tap and swipe-down all dismiss.
 */
export function openSheet({ content, label = "Dialog", variant = "", onMount, onLeave, onClose, leaveMs = 240, closeLabel = "Close", onPage = false }) {
  const node = el(`<div class="sheet ${variant}" role="dialog" aria-modal="true" aria-label="${esc(label)}">
    <div class="sheet__scrim" data-sheet-close></div>
    <div class="sheet__panel" tabindex="-1">
      <div class="sheet__grip" aria-hidden="true"></div>
      <button class="sheet__x" data-sheet-close aria-label="${esc(closeLabel)}">${icons.close(12)}</button>
      <div class="sheet__body">${content}</div>
    </div>
  </div>`);
  const panel = node.querySelector(".sheet__panel");
  const opener = document.activeElement;
  let closed = false;
  let finished = false;
  let release = () => {};
  const done = () => {
    if (finished) return;
    if (!closed) onLeave?.(); // finished at once, without close()
    finished = true; closed = true;
    const onTop = stack[stack.length - 1] === api; // not if another sheet opened while this one was leaving
    document.removeEventListener("keydown", onKey);
    node.remove(); release(); stack.splice(stack.indexOf(api), 1); onClose?.(); if (onTop) opener?.focus?.({ preventScroll: true });
  };

  function close() {
    if (closed) return;
    closed = true;
    onLeave?.();
    node.classList.add("is-leaving");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    reduce ? done() : setTimeout(done, leaveMs);
  }
  function onKey(e) {
    if (e.target === panel && [" ", "PageDown", "PageUp", "Home", "End", "ArrowDown", "ArrowUp"].includes(e.key) && !scrollerAt(panel.querySelector(".sheet__body"), node)) e.preventDefault(); // don't scroll the page behind
    if (e.key === "Escape" && stack[stack.length - 1] === api) close();
    if (e.key === "Tab") {
      const f = qsa('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])', panel).filter((x) => !x.disabled);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  }
  node.addEventListener("click", (e) => { if (e.target.closest("[data-sheet-close]")) close(); });

  const api = { close, finish: done, node, panel };
  stack.push(api);
  if (onPage && matchMedia("(max-width: 500px)").matches) release = layOnPage(node);
  else if (node.querySelector("input, textarea")) { lockScroll(); release = unlockScroll; } // typing: the keyboard would push the page around
  handleDrags(node, panel, close, { canDrag: !onPage });
  root().appendChild(node);
  document.addEventListener("keydown", onKey);
  onMount?.(panel, close);
  requestAnimationFrame(() => {
    const auto = panel.querySelector("[autofocus]");
    (auto || panel).focus({ preventScroll: true });
  });
  return api;
}

/** Leaving the page takes any open sheet with it, at once (main.js). */
export function closeAllSheets() { [...stack].forEach((s) => s.finish()); }

/* ---- Toast: dark pill with check, as in "Veg Mode Deactivated" ---- */
let toastTimer;
export function toast(message, { icon = "check", duration = 2200 } = {}) {
  const host = document.getElementById("toast-root");
  host.innerHTML = "";
  const t = el(`<div class="toast"><span class="toast__ic">${icon === "check" ? icons.check(14) : "!"}</span><span>${esc(message)}</span></div>`);
  host.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add("is-leaving"); setTimeout(() => t.remove(), 250); }, duration);
}
