/**
 * Photos that never blink. A photo already shown this visit is drawn together with the page it is on, instead of
 * popping in a moment later (Back, section tabs, the dish page). A photo still downloading fades in once.
 */
const seen = new Set();
document.addEventListener("load", (e) => {
  const i = e.target;
  if (i instanceof HTMLImageElement) { seen.add(i.src); i.classList.remove("is-loading"); }
}, true);
document.addEventListener("error", (e) => { if (e.target instanceof HTMLImageElement) e.target.classList.remove("is-loading"); }, true);

/** Call on new markup, before the browser has drawn it. */
export function readyPhotos(root) {
  root.querySelectorAll("img").forEach((i) => {
    if (seen.has(i.src)) { i.decoding = "sync"; i.loading = "eager"; }
    else if (i.classList.contains("pcard__img") && !i.complete) i.classList.add("is-loading");
  });
}

/** Fetches photos ahead of time, one after another, so they never compete with what is on screen. */
const queue = [];
let busy = false;
export function fetchAhead(urls, { now = false } = {}) {
  const fresh = urls.filter((u) => u && !seen.has(new URL(u, location.href).href));
  if (now) { fresh.forEach((u) => load(u)); return; }
  queue.push(...fresh);
  if (!busy) step();
}
function load(u, done) {
  const i = new Image();
  i.onload = () => { seen.add(i.src); done?.(); };
  i.onerror = () => done?.();
  if (done) i.fetchPriority = "low";
  i.src = u;
}
function step() {
  const u = queue.shift();
  busy = !!u;
  if (u) load(u, step);
}
