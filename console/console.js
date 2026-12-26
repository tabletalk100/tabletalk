import { html, el, money, raw } from "../js/lib/dom.js";
import * as builtIn from "../js/services/mock/menu-data.js";
import { applyEdits } from "../js/services/mock/menu.js";

const $ = (s, r = document) => r.querySelector(s);
const view = $("#view"), pv = $("#pv");
const ICONS = {
  chev: '<path d="m9 5 7 7-7 7"/>', dish: '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 10V7M10.500 7h3M4 20h16"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="m4 18 5-5 3 3 4-4 5 5"/>',
  rows: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', shop: '<path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', phone: '<rect x="6" y="2.500" width="12" height="19" rx="3"/><path d="M11 18.500h2"/>',
  check: '<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/>', eye: '<path d="M4 4l16 16M10 6.300A9 9 0 0 1 21 12a14 14 0 0 1-2.500 3.300M6 8a14 14 0 0 0-3 4c2 4 5 6 9 6a9 9 0 0 0 3.500-.7"/>',
  chat: '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 9h8M8 12.500h5"/>',
  dots: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>',
};
const ic = (n) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`);
document.querySelectorAll("[data-i]").forEach((i) => { i.innerHTML = String(ic(i.dataset.i)); });
const PLACEHOLDER = "assets/img/menu/photo-coming-soon-cloche.jpg";
const src = (p) => `../${p}`;
// Two servers can sit behind this page: console/server.py (this Mac, no login) and the Python backend (login; changes
// go straight to guests). The backend sends the cafe's own menu as "base"; the first one uses the built-in menu.
let original = builtIn, cafeId = "lorella", online = false;
const TOKEN = "console.token";
const token = { get: () => { try { return sessionStorage.getItem(TOKEN) || ""; } catch { return ""; } }, set: (t) => { try { t ? sessionStorage.setItem(TOKEN, t) : sessionStorage.removeItem(TOKEN); } catch { /* storage blocked */ } } };
let edits = {}, rev = "", menu = null, tab = "dishes", find = "", only = "", show = "all";

/* ---------- Loading and saving ---------- */
async function api(path, body) {
  let r;
  try {
    r = await fetch(`/api/console/${path}`, { headers: { ...(token.get() ? { Authorization: `Bearer ${token.get()}` } : {}), ...(body ? { "Content-Type": "application/json", "X-Menu-Console": "1" } : {}) }, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  } catch { throw new Error(online ? "No connection, so nothing was saved. Check your internet and try again." : "The console isn't running, so nothing was saved. Start it again, then reload this page."); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "login") { token.set(""); loginForm(); }
  if (!r.ok) throw new Error(data.message || data.error || "That didn't save. Try again.");
  return data;
}
const rebuild = () => { menu = applyEdits(original, edits, { keepHidden: true }); };

let toastTimer;
function toast(text, bad = false) {
  const t = $("#toast");
  t.textContent = text; t.className = `is-on${bad ? " is-bad" : ""}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ""; }, bad ? 7000 : 2600);
}

/** Makes a change on a copy of the edits and saves it; the page only moves on if the save worked. One save at a time. */
let queue = Promise.resolve();
function save(note, change) {
  const run = async () => {
    const next = structuredClone(edits);
    change(next);
    try {
      ({ rev } = await api("save", { edits: next, rev, note }));
      edits = next; rebuild(); refreshPreview(); toast(note);
      return true;
    } catch (e) { toast(e.message, true); return false; }
  };
  return (queue = queue.then(run));
}
const setIn = (e, part, id, fields) => { e[part] ??= {}; e[part][id] = { ...(e[part][id] || {}), ...fields }; };

/* ---------- Preview ---------- */
try { sessionStorage.setItem("tabletalk-splash", "1"); } catch { /* the opening animation just plays */ }
const refreshPreview = () => pv.contentWindow.location.reload();
const showInPreview = (hash) => { pv.contentWindow.location.hash = hash; };
const phone = (open) => { $(".phone").hidden = !open; $("#pvopen").hidden = open; try { localStorage.setItem("console.preview", open ? "1" : ""); } catch { /* not remembered */ } };
$("#pvopen").onclick = () => phone(true); $("#pvclose").onclick = () => phone(false);
let wasOpen = innerWidth > 1180; try { wasOpen &&= localStorage.getItem("console.preview") === "1"; } catch { wasOpen = false; }
phone(wasOpen);
$("#pvhome").onclick = () => showInPreview("#/");

/* ---------- Photos: cropped to the right shape in the browser, then stored with the menu ---------- */
async function upload(file, w, h, name) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error("That file couldn't be opened as a photo. Use a JPG or PNG."); }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high";
  const k = Math.max(w / bmp.width, h / bmp.height);
  g.drawImage(bmp, (w - bmp.width * k) / 2, (h - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
  const { path } = await api("photo", { name, data: c.toDataURL("image/jpeg", 0.88).split(",")[1] });
  return path;
}
const fileBtn = (label, attrs) => html`<label class="btn file"><span>${label}</span><input type="file" accept="image/*" ${attrs} /></label>`;
async function withFile(input, w, h, name, done) {
  const file = input.files[0]; input.value = "";
  if (!file) return;
  toast("Adding the photo…");
  try { await done(await upload(file, w, h, name)); } catch (e) { toast(e.message, true); }
}

/* ---------- Helpers ---------- */
const dishById = (id) => menu.items.find((i) => i.id === id);
const catById = (id) => menu.categories.find((c) => c.id === id);
const inCat = (id) => menu.items.filter((i) => i.categoryId === id);
const diet = (i) => (i.egg ? "egg" : i.veg ? "veg" : "nonveg");
const dietName = { veg: "Veg", egg: "Egg", nonveg: "Non-veg" };
const opt = (v, label, cur) => html`<option value="${v}" ${v === cur ? html`selected` : ""}>${label}</option>`;
const field = (label, name, value, { hint = "", attrs = "", area = false } = {}) => html`<label class="f"><span>${label}</span>${area
  ? html`<textarea name="${name}" ${attrs}>${value ?? ""}</textarea>` : html`<input name="${name}" value="${value ?? ""}" ${attrs} />`}${hint ? html`<small>${hint}</small>` : ""}</label>`;
const move = (list, from, to) => { const l = [...list]; l.splice(to, 0, l.splice(from, 1)[0]); return l; };
function put(node) { view.replaceChildren(node); return node; }
function putForm(title, form) { put(el(html`<div><div class="head"><h1>${title}</h1></div></div>`)).append(form); return form; }
function goto(t) {
  tab = t;
  document.querySelectorAll("[data-tab]").forEach((b) => { if (b.dataset.tab === t && !("quiet" in b.dataset)) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  ({ dishes, categories, banners: home, rows: home, search: home, feedback, cafe, history })[t]();
}
document.querySelector(".side").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b && leave()) goto(b.dataset.tab); };

/* Unsaved typing in a form is never dropped without asking. */
let dirty = false;
const leave = () => { if (dirty && !confirm("Leave without saving your changes?")) return false; dirty = false; return true; };
addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
const watch = (form) => { dirty = false; form.addEventListener("input", () => { dirty = true; }); };

/** Cards are dragged by their photo; the ••• menu has Move earlier / Move later for keyboards and phones. */
function sortable(list, onMove) {
  let from = null;
  const rows = () => [...list.children];
  list.querySelectorAll(".grip").forEach((g) => {
    const row = g.closest("li");
    g.onpointerdown = () => { row.draggable = true; };
    g.onpointerup = () => { row.draggable = false; };
  });
  rows().forEach((row) => {
    row.ondragstart = (e) => { from = rows().indexOf(row); e.dataTransfer.effectAllowed = "move"; };
    row.ondragover = (e) => { if (from === null) return; e.preventDefault(); rows().forEach((r) => r.classList.toggle("is-over", r === row)); };
    row.ondragend = () => { from = null; row.draggable = false; rows().forEach((r) => r.classList.remove("is-over")); };
    row.ondrop = (e) => { e.preventDefault(); const to = rows().indexOf(row); if (from !== null && from !== to) onMove(from, to); from = null; };
  });
}
/** The ••• menu on a card. */
function cardMenu(card, entries) {
  $(".dots", card).onclick = (e) => {
    e.stopPropagation();
    const had = $(".pop", card); closeMenus(); if (had) return;
    const pop = el(html`<div class="pop">${entries.map(([label], n) => html`<button type="button" data-k="${n}">${label}</button>`)}</div>`);
    pop.onclick = (ev) => { const b = ev.target.closest("[data-k]"); if (b) { closeMenus(); entries[b.dataset.k][1](); } };
    card.append(pop); $("button", pop).focus();
  };
}
const closeMenus = () => document.querySelectorAll(".pop").forEach((p) => p.remove());
document.addEventListener("click", (e) => { if (!e.target.closest(".pop")) closeMenus(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const d = $(".pop")?.parentElement.querySelector(".dots"); closeMenus(); d?.focus(); } });
const status = (x, ok) => (x.hidden ? html`<span class="pill pill--off">Hidden</span>` : x.outOfStock || x.backSoon ? html`<span class="pill pill--warn">Back soon</span>` : html`<span class="pill">${ok}</span>`);
const STATES = [["all", "All", "dish"], ["on", "Available", "check"], ["soon", "Back soon", "clock"], ["hidden", "Hidden", "eye"]];
const inState = (i) => show === "all" || (show === "hidden" ? i.hidden : show === "soon" ? !i.hidden && i.outOfStock : !i.hidden && !i.outOfStock);

/* ---------- Dishes ---------- */
function dishes() {
  const node = put(el(html`<div>
    <div class="head"><h1>Dishes</h1><button class="btn btn--main" type="button" id="add">Add a dish</button></div>
    <div class="tools">
      <div class="seg" role="group" aria-label="Show">${STATES.map(([k, l, i]) => html`<button type="button" data-show-state="${k}" aria-pressed="${String(show === k)}">${ic(i)}${l}</button>`)}</div>
      <input type="search" id="find" placeholder="Find a dish" aria-label="Find a dish" value="${find}" />
      <select id="only" aria-label="Category">${opt("", "All categories", only)}${menu.categories.map((c) => opt(c.id, c.name, only))}</select>
    </div>
    <div id="list"></div>
  </div>`));
  $(".seg", node).onclick = (e) => { const b = e.target.closest("button"); if (!b) return; show = b.dataset.showState; node.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); dishList(); };
  $("#find", node).oninput = (e) => { find = e.target.value; dishList(); };
  $("#only", node).onchange = (e) => { only = e.target.value; dishList(); if (only && !catById(only).backSoon) showInPreview(`#/c/${only}`); };
  $("#add", node).onclick = () => dishForm(null);
  dishList();
}
function dishList(focusCard) {
  const box = $("#list", view); if (!box) return;
  const q = find.trim().toLowerCase();
  const groups = menu.categories.filter((c) => !only || c.id === only)
    .map((c) => ({ c, all: inCat(c.id), list: inCat(c.id).filter((i) => (!q || i.name.toLowerCase().includes(q)) && inState(i)) }))
    .filter((g) => g.list.length || (!q && show === "all" && only));
  box.replaceChildren(el(html`<div>${groups.length ? groups.map(({ c, list }) => html`<section class="group" data-cat="${c.id}">
    <h2>${c.name}<span>${list.length} ${list.length === 1 ? "dish" : "dishes"}${c.hidden ? ", category hidden" : c.backSoon ? ", marked back soon" : ""}</span></h2>
    ${list.length ? html`<ul class="cards">${list.map((i) => html`<li class="card ${i.hidden || i.outOfStock ? "is-off" : ""}" data-id="${i.id}">
      <div class="card__top"><img src="${src(c.icon)}" alt="" /><p>${c.name}<small>${c.subcategories?.find((s) => s.id === i.subcategoryId)?.name || `Serves ${i.serves}`}</small></p>${status(i, "Available")}<button class="dots" type="button" aria-label="More for ${i.name}">${ic("dots")}</button></div>
      <button class="card__img grip" type="button" data-edit aria-label="Edit ${i.name}"><img src="${src(i.image)}" alt="" loading="lazy" /></button>
      <h3>${i.name}</h3>
      <p class="chips"><span>${dietName[diet(i)]}</span>${i.badge ? html`<span>${i.badge.replace(/'/g, "’")}</span>` : ""}</p>
      <div class="card__foot"><label class="price">₹<input type="number" min="1" step="1" inputmode="decimal" value="${i.price}" aria-label="Price of ${i.name}" data-price /></label>
      <label class="sw"><input type="checkbox" role="switch" data-stock ${i.outOfStock ? "" : html`checked`} aria-label="${i.name} available" /></label></div>
    </li>`)}</ul>` : html`<p class="empty">No dishes here yet. Use “Add a dish” to add the first one.</p>`}
  </section>`) : html`<p class="empty">${q ? `No dish matches “${find}”.` : "No dishes in this list."}</p>`}</div>`));
  const moveDish = async (cat, id, to) => {
    const ids = inCat(cat).map((x) => x.id), from = ids.indexOf(id);
    if (to < 0 || to >= ids.length) return toast(`${dishById(id).name} is already at the ${to < 0 ? "start" : "end"}.`);
    if (await save(`${dishById(id).name} moved`, (d) => { d.order ??= {}; d.order[cat] = move(ids, from, to); })) dishList(id);
  };
  box.querySelectorAll(".card").forEach((row) => {
    const i = dishById(row.dataset.id), at = () => inCat(i.categoryId).findIndex((x) => x.id === i.id);
    cardMenu(row, [["Edit dish", () => dishForm(i.id)],
      [i.hidden ? "Show on the menu" : "Hide from the menu", async () => { await save(i.hidden ? `${i.name} is on the menu` : `${i.name} is hidden`, (d) => setIn(d, "items", i.id, { hidden: i.hidden ? null : true })); dishList(); }],
      ["Move earlier", () => moveDish(i.categoryId, i.id, at() - 1)], ["Move later", () => moveDish(i.categoryId, i.id, at() + 1)]]);
    $("[data-edit]", row).onclick = () => dishForm(i.id);
    $("[data-price]", row).onchange = async (e) => {
      const price = Number(e.target.value);
      if (!(price > 0)) { e.target.value = dishById(i.id).price; return toast("Enter a price above 0.", true); }
      if (!await save(`${i.name} is now ${money(price)}`, (d) => setIn(d, "items", i.id, { price }))) e.target.value = dishById(i.id).price;
    };
    $("[data-stock]", row).onchange = async (e) => {
      const on = e.target.checked;
      await save(on ? `${i.name} is available` : `${i.name} is marked back soon`, (d) => setIn(d, "items", i.id, { outOfStock: on ? null : true }));
      dishList();
    };
  });
  // With a filter on, neighbours are missing, so dragging would land in the wrong place.
  if (!q && show === "all") box.querySelectorAll(".group").forEach((g) => {
    const list = $(".cards", g), cat = g.dataset.cat;
    if (list) sortable(list, (from, to) => moveDish(cat, inCat(cat)[from].id, to));
  });
  if (focusCard) $(`[data-id="${focusCard}"] .dots`, box)?.focus();
}

/* Options guests see in the Customisation sheet. Names and prices are edited in place; pictures and ids are kept. */
const optRow = (a = {}) => html`<div class="opt" data-opt='${JSON.stringify(a)}'><input aria-label="Option name" placeholder="Option name" value="${a.name ?? ""}" data-n /><input aria-label="Option price" type="number" min="0" placeholder="No price" value="${a.price ?? ""}" data-p /><button class="btn btn--small" type="button" data-rm>Remove</button></div>`;
const optGroup = (g, i) => html`<div class="optg" data-g="${i}"><h3>${g.title || "Add on"}</h3>${(g.addOns || []).map(optRow)}<button class="btn btn--small" type="button" data-addopt>Add an option</button></div>`;
function wireOptions(root) {
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-rm]")) { e.target.closest(".opt").remove(); dirty = true; }
    const add = e.target.closest("[data-addopt]");
    if (add) { const r = el(optRow({ veg: true })); add.before(r); $("[data-n]", r).focus(); dirty = true; }
  });
}
const readOptions = (group) => [...group.querySelectorAll(".opt")].map((r) => {
  const a = JSON.parse(r.dataset.opt), name = $("[data-n]", r).value.trim(), p = $("[data-p]", r).value;
  const { price, ...rest } = a;
  return name && { ...rest, id: a.id || `o-${Math.random().toString(36).slice(2, 8)}`, name, ...(p === "" ? {} : { price: Number(p) }) };
}).filter(Boolean);

function dishForm(id) {
  const isNew = !id;
  const i = isNew ? { name: "", price: "", veg: true, serves: 1, image: PLACEHOLDER, description: "", longDescription: "", categoryId: only || menu.categories[0].id, details: {} } : dishById(id);
  const own = i.addOnGroups ? "groups" : i.addOns ? "single" : null;
  const groups = own === "groups" ? i.addOnGroups : own ? [{ title: i.addOnsTitle, addOns: i.addOns }] : [];
  const coffee = i.coffeeInfo;
  let image = i.image;
  const node = putForm(isNew ? "Add a dish" : i.name, el(html`<form class="form" novalidate>
    <div class="photo"><img src="${src(image)}" alt="Dish photo" width="130" height="130" data-photo /><div>${fileBtn(isNew ? "Add photo" : "Change photo", html`data-file`)}<small class="hint">Cropped to a square from the middle.</small></div></div>
    ${field("Name", "name", i.name)}
    <div class="two">
      ${field("Price (₹)", "price", i.price, { attrs: html`type="number" min="1"` })}
      ${field("Serves", "serves", i.serves, { attrs: html`type="number" min="1" max="20"` })}
      <label class="f"><span>Category</span><select name="categoryId">${menu.categories.map((c) => opt(c.id, c.name, i.categoryId))}</select></label>
      <label class="f" data-subwrap><span>Section</span><select name="subcategoryId"></select></label>
      <label class="f"><span>Type</span><select name="diet">${Object.entries(dietName).map(([k, v]) => opt(k, v, diet(i)))}</select></label>
      <label class="f"><span>Label</span><select name="badge">${opt("", "None", i.badge || "")}${opt("Bestseller", "Bestseller", i.badge)}${opt("Chef's Special", "Chef’s Special", i.badge)}</select><small>Labelled dishes also show in that row on the home page.</small></label>
    </div>
    ${field("Short description", "description", i.description, { hint: "One line, shown on the dish card." })}
    ${field("Full description", "longDescription", i.longDescription, { area: true, hint: "Shown on the dish’s own page." })}
    <fieldset><legend>Dish page details</legend>
      ${coffee ? html`<div class="two">${[["servingSize", "Serving size"], ["temperature", "Temperature"], ["beanType", "Bean type"], ["brewingMethod", "Brewing method"], ["flavourNotes", "Flavour notes"], ["allergens", "Allergens"]].map(([k, l]) => field(l, `c-${k}`, coffee[k]))}
        ${["acidity", "body", "sweetness"].map((k) => field(k[0].toUpperCase() + k.slice(1), `s-${k}`, coffee.structure?.[k]))}</div>`
      : html`<div class="two">${field("Serving size", "servingSize", i.details?.servingSize)}${field("Temperature", "temperature", i.details?.temperature)}</div>
      ${field("Allergens", "allergens", i.details?.allergens, { hint: "Check these with the kitchen." })}`}
      <div class="two">${[["calories", "Calories"], ["protein", "Protein"], ["fat", "Fat"], ["carbs", "Carbs"]].map(([k, l]) => field(l, `n-${k}`, i.nutritionInfo?.[k]))}</div>
      <small class="hint">Fill in all four, with units such as “320 kcal” and “12 g”. Left empty, the dish shows the same standard figures as the others.</small>
    </fieldset>
    ${groups.length ? html`<fieldset data-options><legend>Customisation options</legend>${groups.map(optGroup)}</fieldset>` : ""}
    ${field("Search words", "keywords", (i.keywords || []).join(", "), { hint: "Other words guests might search for, separated by commas." })}
    <label class="sw f"><input type="checkbox" role="switch" name="shown" ${i.hidden ? "" : html`checked`} /><span>Show on the menu</span></label>
    <p class="err" role="alert" hidden></p>
    <div class="actions"><button class="btn btn--main" type="submit">${isNew ? "Add dish" : "Save dish"}</button><button class="btn" type="button" data-back>Cancel</button>${!isNew && edits.added?.some((x) => x.id === id) ? html`<button class="link" type="button" data-del>Delete dish</button>` : ""}</div>
  </form>`));
  scrollTo(0, 0); view.focus({ preventScroll: true }); watch(node); wireOptions(node);
  if (!isNew && !i.hidden) showInPreview(`#/i/${id}`);
  const f = node.elements;
  const fillSubs = (cur) => {
    const subs = catById(f.categoryId.value).subcategories || [];
    $("[data-subwrap]", node).hidden = !subs.length;
    f.subcategoryId.innerHTML = String(html`${subs.map((s) => opt(s.id, s.name, cur))}`);
  };
  fillSubs(i.subcategoryId); f.categoryId.onchange = () => fillSubs();
  node.querySelectorAll("[data-back]").forEach((b) => { b.onclick = () => { if (leave()) dishes(); }; });
  $("[data-file]", node).onchange = (e) => withFile(e.target, 600, 600, f.name.value || "dish", (p) => { image = p; dirty = true; $("[data-photo]", node).src = src(p); toast("Photo ready. Save the dish to keep it."); });
  $("[data-del]", node)?.addEventListener("click", async () => {
    if (!confirm(`Delete ${i.name}? You can bring it back from History.`)) return;
    if (await save(`${i.name} deleted`, (d) => { d.added = d.added.filter((x) => x.id !== id); delete d.items?.[id]; })) { dirty = false; showInPreview("#/"); dishes(); }
  });
  node.onsubmit = async (e) => {
    e.preventDefault();
    const err = (m, input) => { const p = $(".err", node); p.textContent = m; p.hidden = false; input.focus(); };
    const v = (n) => f[n].value.trim(), name = v("name"), price = Number(v("price")), serves = Number(v("serves"));
    if (!name) return err("Enter the dish’s name.", f.name);
    if (!(price > 0)) return err("Enter a price above 0.", f.price);
    if (!Number.isInteger(serves) || serves < 1) return err("Enter how many people it serves, such as 1.", f.serves);
    const nut = Object.fromEntries(["calories", "protein", "fat", "carbs"].map((k) => [k, v(`n-${k}`)]));
    const given = Object.values(nut).filter(Boolean).length;
    if (given && given < 4) return err("Fill in all four nutrition figures, or leave all four empty.", f["n-calories"]);
    const out = {
      name, price, serves, image, categoryId: v("categoryId"), subcategoryId: f.subcategoryId.value || null,
      veg: v("diet") === "veg", egg: v("diet") === "egg" ? true : null, badge: v("badge") || null,
      description: v("description"), longDescription: v("longDescription"), nutritionInfo: given ? nut : null,
      keywords: v("keywords").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean), hidden: f.shown.checked ? null : true,
    };
    if (coffee) out.coffeeInfo = { ...Object.fromEntries(["servingSize", "temperature", "beanType", "brewingMethod", "flavourNotes", "allergens"].map((k) => [k, v(`c-${k}`)])), structure: Object.fromEntries(["acidity", "body", "sweetness"].map((k) => [k, v(`s-${k}`)])) };
    else out.details = Object.fromEntries(["servingSize", "temperature", "allergens"].map((k) => [k, v(k) || null]));
    if (own) {
      const read = [...node.querySelectorAll(".optg")].map(readOptions);
      if (own === "groups") out.addOnGroups = groups.map((g, n) => ({ ...g, addOns: read[n] }));
      else out.addOns = read[0];
    }
    const newId = id || `n-${Date.now().toString(36)}`;
    // Only what differs from the menu now is stored, so untouched fields keep following the original.
    const same = (k) => JSON.stringify(k === "details" ? { ...i.details, ...out[k] } : k === "coffeeInfo" ? { ...coffee, ...out[k] } : out[k]) === JSON.stringify(i[k] ?? null);
    const changed = Object.fromEntries(Object.entries(out).filter(([k, x]) => (isNew ? x !== null : !same(k))));
    const btn = $("[type=submit]", node); btn.disabled = true;
    const ok = !Object.keys(changed).length || await save(isNew ? `${name} added` : `${name} saved`, (d) => {
      if (isNew) (d.added ??= []).push({ id: newId, ...changed }); else setIn(d, "items", id, changed);
    });
    btn.disabled = false;
    if (ok) { dirty = false; if (out.hidden) showInPreview("#/"); else if (isNew) showInPreview(`#/i/${newId}`); dishes(); }
  };
}

/* ---------- Categories ---------- */
function categories(focusCard) {
  const node = put(el(html`<div><div class="head"><h1>Categories</h1></div><ul class="cards">${menu.categories.map((c) => html`<li class="card ${c.hidden || c.backSoon ? "is-off" : ""}" data-id="${c.id}">
    <div class="card__top"><img src="${src(c.icon)}" alt="" /><p>${c.name}<small>${inCat(c.id).length} dishes</small></p>${status(c, "Open")}<button class="dots" type="button" aria-label="More for ${c.name}">${ic("dots")}</button></div>
    <button class="card__img grip" type="button" data-edit aria-label="Edit ${c.name}"><img src="${src(c.hero && !c.noHero ? c.hero : c.icon)}" alt="" /></button>
    <h3>${c.name}</h3>
    <div class="card__foot"><button class="btn btn--small" type="button" data-edit>Edit</button><label class="sw"><input type="checkbox" role="switch" ${c.backSoon ? "" : html`checked`} aria-label="${c.name} open" /></label></div>
  </li>`)}</ul></div>`));
  const moveCat = async (id, to) => {
    const ids = menu.categories.map((c) => c.id), from = ids.indexOf(id);
    if (to < 0 || to >= ids.length) return toast(`${catById(id).name} is already at the ${to < 0 ? "start" : "end"}.`);
    if (await save(`${catById(id).name} moved`, (d) => { d.categoryOrder = move(ids, from, to); })) categories(id);
  };
  node.querySelectorAll(".card").forEach((row) => {
    const c = catById(row.dataset.id), at = menu.categories.indexOf(c);
    row.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => categoryForm(c.id); });
    cardMenu(row, [["Edit category", () => categoryForm(c.id)], ["See its dishes", () => { only = c.id; show = "all"; find = ""; goto("dishes"); }], ["Move earlier", () => moveCat(c.id, at - 1)], ["Move later", () => moveCat(c.id, at + 1)]]);
    $("input", row).onchange = async (e) => {
      const on = e.target.checked;
      if (on && !inCat(c.id).some((i) => !i.hidden)) { e.target.checked = false; return toast(`Add a dish to ${c.name} before opening it.`, true); }
      await save(on ? `${c.name} is open` : `${c.name} is marked back soon`, (d) => setIn(d, "categories", c.id, { backSoon: on ? null : true }));
      categories();
    };
  });
  sortable($(".cards", node), (from, to) => moveCat(menu.categories[from].id, to));
  if (focusCard) $(`[data-id="${focusCard}"] .dots`, node)?.focus();
}
function categoryForm(id) {
  const c = catById(id), pics = {};
  const subs = c.subcategories || [];
  const node = putForm(c.name, el(html`<form class="form" novalidate>
    ${field("Name", "name", c.name)}
    <fieldset><legend>Photos</legend>
      <div class="photo"><img src="${src(c.icon)}" alt="Icon" width="96" height="92" data-pic="icon" /><div>${fileBtn("Change icon", html`data-file="icon"`)}<small class="hint">The small picture on the home page.</small></div></div>
      <div class="photo"><img ${c.hero && !c.noHero ? html`src="${src(c.hero)}"` : ""} alt="${c.noHero ? "No banner yet" : "Banner"}" width="230" height="148" data-pic="hero" /><div>${fileBtn(c.noHero ? "Add banner" : "Change banner", html`data-file="hero"`)}<small class="hint">900 × 579. The category name should be part of the picture.</small></div></div>
    </fieldset>
    ${subs.length ? html`<fieldset><legend>Sections</legend>${subs.map((s, n) => html`<div data-sub="${n}">${field("Section name", `sub-${n}`, s.name)}${s.addOns ? optGroup({ title: `Options for every ${s.name} dish`, addOns: s.addOns }, n) : ""}</div>`)}<small class="hint">Dishes with their own options keep those instead.</small></fieldset>` : ""}
    <label class="sw f"><input type="checkbox" role="switch" name="shown" ${c.hidden ? "" : html`checked`} /><span>Show on the menu</span></label>
    <p class="err" role="alert" hidden></p>
    <div class="actions"><button class="btn btn--main" type="submit">Save category</button><button class="btn" type="button" data-back>Cancel</button></div>
  </form>`));
  scrollTo(0, 0); view.focus({ preventScroll: true }); watch(node); wireOptions(node);
  if (!c.backSoon && !c.hidden) showInPreview(`#/c/${id}`);
  node.querySelectorAll("[data-back]").forEach((b) => { b.onclick = () => { if (leave()) categories(); }; });
  node.querySelectorAll("[data-file]").forEach((inp) => { inp.onchange = () => {
    const k = inp.dataset.file;
    withFile(inp, k === "icon" ? 240 : 900, k === "icon" ? 230 : 579, `${id}-${k}`, (p) => { pics[k] = p; dirty = true; $(`[data-pic=${k}]`, node).src = src(p); toast("Photo ready. Save the category to keep it."); });
  }; });
  node.onsubmit = async (e) => {
    e.preventDefault();
    const names = [node.elements.name, ...subs.map((_, n) => node.elements[`sub-${n}`])];
    const blank = names.find((x) => !x.value.trim());
    if (blank) { const p = $(".err", node); p.textContent = "Enter a name."; p.hidden = false; return blank.focus(); }
    const out = {};
    if (names[0].value.trim() !== c.name) out.name = names[0].value.trim();
    if (!!c.hidden === node.elements.shown.checked) out.hidden = node.elements.shown.checked ? null : true;
    if (pics.icon) out.icon = pics.icon;
    if (pics.hero) Object.assign(out, { hero: pics.hero, noHero: null, heroHasTitle: true, heroDome: true, heroAspect: "900 / 579", heroUploaded: true });
    if (subs.length) {
      const next = subs.map((s, n) => ({ ...s, name: names[n + 1].value.trim(), ...(s.addOns ? { addOns: readOptions($(`.optg[data-g="${n}"]`, node)) } : {}) }));
      if (JSON.stringify(next) !== JSON.stringify(subs)) out.subcategories = next;
    }
    if (!Object.keys(out).length || await save(`${out.name || c.name} saved`, (d) => setIn(d, "categories", id, out))) { dirty = false; if (out.hidden) showInPreview("#/"); categories(); }
  };
}

/* ---------- Home page ---------- */
const hour = (h) => (h % 24 === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} am` : `${h - 12} pm`);
function home() {
  const r = menu.restaurant, heroes = r.heroes, promo = r.promos[0];
  showInPreview("#/");
  const setHeroes = async (list, note) => { if (await save(note, (d) => { (d.restaurant ??= {}).heroes = list; })) home(); };
  const node = put(el(html`<div><div class="head"><h1>${{ banners: "Banners", rows: "Dish rows", search: "Search words" }[tab]}</h1></div>
    ${tab !== "banners" ? "" : html`<section class="panel"><h2>Top banner<span>Photos change every 4 seconds</span></h2><p class="hint">1206 × 1041 works best. Keep words out of the top 300.</p>
      <ul class="banners">${heroes.map((h, n) => html`<li data-n="${n}"><img src="${src(typeof h === "object" ? h.poster : h)}" alt="Banner ${n + 1}" /><div>
        <button class="btn btn--small" type="button" data-up ${n ? "" : html`disabled`}>Move earlier</button><button class="btn btn--small" type="button" data-out ${heroes.length > 1 ? "" : html`disabled`}>Remove</button></div></li>`)}</ul>
      ${fileBtn("Add a banner photo", html`data-hero`)}</section>
    ${promo ? html`<section class="panel"><h2>Offer banner</h2><div class="photo"><img src="${src(promo.image)}" alt="${promo.alt}" width="260" height="87" /><div>${fileBtn("Change offer banner", html`data-promo`)}<small class="hint">2000 × 667.</small></div></div>
      <label class="sw"><input type="checkbox" role="switch" data-show="promo" ${r.sections.find((s) => s.type === "promo")?.hidden ? "" : html`checked`} /><span>Show on the home page</span></label></section>` : ""}`}
    ${tab !== "rows" ? "" : html`${r.sections.filter((s) => s.badge).map((s) => html`<section class="panel" data-sec="${s.id}"><h2>${s.title}<span>${menu.items.filter((i) => i.badge === s.badge && !i.hidden).length} dishes</span></h2>
      <div class="two">${field("Heading", "title", s.title)}${field("Caption", "subtitle", s.subtitle)}</div>
      <label class="sw"><input type="checkbox" role="switch" data-show="${s.id}" ${s.hidden ? "" : html`checked`} /><span>Show on the home page</span></label><p class="hint">To add or remove a dish here, change its Label under Dishes.</p></section>`)}
    ${r.sections.filter((s) => s.timeSlots).flatMap((s) => s.timeSlots.map((t, n) => html`<section class="panel" data-slot="${n}" data-of="${s.id}"><h2>${t.title}<span>${hour(t.from)} to ${hour(t.to)}</span></h2>
      ${field("Heading", "title", t.title)}
      <ul class="picks">${t.items.map((id) => [id, dishById(id)]).filter(([, i]) => i).map(([id, i]) => html`<li data-id="${id}"><span>${i.name}${i.hidden ? " (hidden)" : ""}</span><button class="btn btn--small" type="button" data-pup aria-label="Move ${i.name} earlier">Move earlier</button><button class="btn btn--small" type="button" data-prm aria-label="Remove ${i.name}">Remove</button></li>`)}</ul>
      <select data-pick aria-label="Add a dish to ${t.title}">${opt("", "Add a dish to this row", "")}${menu.categories.map((c) => html`<optgroup label="${c.name}">${inCat(c.id).filter((i) => !i.hidden && !t.items.includes(i.id)).map((i) => opt(i.id, i.name))}</optgroup>`)}</select></section>`))}`}
    ${tab !== "search" ? "" : html`<section class="panel"><h2>Search suggestions</h2>${field("Words that take turns in the search bar", "hints", r.searchHints.join(", "), { hint: "Separate them with commas." })}</section>`}
  </div>`));
  node.querySelectorAll(".banners li").forEach((li) => {
    const n = Number(li.dataset.n);
    $("[data-up]", li).onclick = () => setHeroes(move(heroes, n, n - 1), "Banner moved");
    $("[data-out]", li).onclick = () => setHeroes(heroes.filter((_, k) => k !== n), "Banner removed");
  });
  $("[data-hero]", node)?.addEventListener("change", (e) => withFile(e.target, 1206, 1041, "home-banner", (p) => setHeroes([...heroes, p], "Banner added")));
  $("[data-promo]", node)?.addEventListener("change", (e) => withFile(e.target, 2000, 667, "offer", async (p) => { if (await save("Offer banner changed", (d) => { (d.restaurant ??= {}).promos = r.promos.map((x, k) => (k ? x : { ...x, image: p, alt: "Offer" })); })) home(); }));
  node.querySelectorAll("[data-show]").forEach((b) => { b.onchange = () => save(b.checked ? "Shown on the home page" : "Hidden from the home page", (d) => setIn(d, "sections", b.dataset.show, { hidden: b.checked ? null : true })); });
  const headingChange = (input, old, fn) => { input.onchange = async () => { const v = input.value.trim(); if (!v && input.name === "title") { input.value = old; return toast("A heading can't be empty.", true); } if (await fn(v)) home(); }; };
  node.querySelectorAll("[data-sec]").forEach((s) => s.querySelectorAll("input[name]").forEach((inp) => headingChange(inp, inp.value, (v) => save("Heading saved", (d) => setIn(d, "sections", s.dataset.sec, { [inp.name]: v })))));
  node.querySelectorAll("[data-slot]").forEach((box) => {
    const n = box.dataset.slot, of = box.dataset.of, items = r.sections.find((s) => s.id === of).timeSlots[n].items;
    const setSlot = async (note, x) => { const ok = await save(note, (d) => { setIn(d, "sections", of, {}); const s = d.sections[of]; s.slots = { ...s.slots, [n]: { ...s.slots?.[n], ...x } }; }); if (ok) home(); return ok; };
    headingChange($("[name=title]", box), $("[name=title]", box).value, (v) => setSlot("Heading saved", { title: v }));
    $("[data-pick]", box).onchange = (e) => e.target.value && setSlot(`${dishById(e.target.value).name} added`, { items: [...items, e.target.value] });
    box.querySelectorAll("li").forEach((li) => {
      const k = items.indexOf(li.dataset.id), name = dishById(li.dataset.id).name;
      $("[data-pup]", li).disabled = !k;
      $("[data-pup]", li).onclick = () => setSlot(`${name} moved`, { items: move(items, k, k - 1) });
      $("[data-prm]", li).onclick = () => (items.length > 1 ? setSlot(`${name} removed from this row`, { items: items.filter((_, m) => m !== k) }) : toast("Keep at least one dish in this row.", true));
    });
  });
  $("[name=hints]", node)?.addEventListener("change", async (e) => {
    const l = e.target.value.split(",").map((s) => s.trim()).filter(Boolean);
    if (!l.length) { e.target.value = r.searchHints.join(", "); return toast("Keep at least one suggestion.", true); }
    await save("Search suggestions saved", (d) => { (d.restaurant ??= {}).searchHints = l; });
  });
}

/* ---------- Cafe details ---------- */
function cafe() {
  const r = menu.restaurant, a = r.about;
  const node = putForm("Cafe details", el(html`<form class="form" novalidate>
    ${field("Address", "address", a.address, { area: true })}
    <div class="two">${field("Timings", "timings", a.timings)}${field("Phone", "phone", a.phone, { attrs: html`inputmode="tel"` })}
    ${field("Legal name", "legalName", a.legalName)}${field("Brand name", "brandName", a.brandName)}${field("GST number", "gstNumber", a.gstNumber)}${field("FSSAI number", "fssaiNumber", a.fssaiNumber)}</div>
    ${field("Google review link", "reviewUrl", r.reviewUrl, { hint: "Opened by the Review button on the home page." })}
    <p class="err" role="alert" hidden></p>
    <div class="actions"><button class="btn btn--main" type="submit">Save cafe details</button></div>
  </form>`));
  watch(node); showInPreview("#/");
  node.onsubmit = async (e) => {
    e.preventDefault();
    const f = node.elements, url = f.reviewUrl.value.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) { const p = $(".err", node); p.textContent = "The review link must start with https://"; p.hidden = false; return f.reviewUrl.focus(); }
    const about = Object.fromEntries(Object.keys(a).filter((k) => f[k]).map((k) => [k, f[k].value.trim()]));
    if (await save("Cafe details saved", (d) => { d.restaurant = { ...d.restaurant, about, reviewUrl: url }; })) { dirty = false; cafe(); }
  };
}

/* ---------- Guest feedback (from the menu's own form, not Google reviews) ---------- */
const MOODS = [["great", "Great"], ["good", "Good"], ["okay", "Okay"], ["bad", "Bad"]];
const REASON = { food: "Food", beverage: "Beverage", service: "Service", ambience: "Ambience" };
let mood = "all", fbSeen = "", fbTimer;
async function feedback(again = false) {
  clearTimeout(fbTimer);
  let list;
  try { ({ feedback: list } = await api("feedback")); } catch (e) { if (!again) toast(e.message, true); }
  if (tab !== "feedback") return;
  fbTimer = setTimeout(() => feedback(true), 10000); // new feedback appears on its own
  if (!list) { if (!again) put(el(html`<p class="empty">Feedback couldn’t be loaded. Trying again shortly.</p>`)); return; }
  const now = `${mood} ${list.length}`;
  if (again && now === fbSeen) return;
  fbSeen = now;
  const count = (m) => list.filter((f) => f.mood === m).length;
  const shown = list.filter((f) => mood === "all" || f.mood === mood);
  const node = put(el(html`<div><div class="head"><h1>Feedback</h1></div>
    <div class="tools"><div class="seg" role="group" aria-label="Show">${[["all", "All"], ...MOODS].map(([k, l]) => html`<button type="button" data-mood="${k}" aria-pressed="${String(mood === k)}">${k === "all" ? ic("chat") : html`<img src="../assets/img/feedback/${k}.gif" alt="" width="22" height="22" />`}${l} ${k === "all" ? list.length : count(k)}</button>`)}</div></div>
    ${online ? "" : html`<p class="hint fbnote">Feedback given on the live menu link isn’t collected here yet. This list shows feedback from this Mac and phones using the Wi-Fi test link.</p>`}
    ${shown.length ? html`<ul class="cards">${shown.map((f) => html`<li class="card fb"><div class="card__top"><img src="../assets/img/feedback/${f.mood}.gif" alt="" /><p>${f.table ? `Table ${f.table}` : "No table"}<small>${when(f.at)}</small></p><span class="pill ${f.mood === "bad" ? "pill--bad" : f.mood === "okay" ? "pill--warn" : ""}">${MOODS.find(([k]) => k === f.mood)[1]}</span></div>
      <p class="fb__c ${f.comment ? "" : "is-none"}">${f.comment || "No comment"}</p>
      ${f.reasons.length ? html`<p class="chips">${f.reasons.map((x) => html`<span>${REASON[x]}</span>`)}</p>` : ""}</li>`)}</ul>`
      : html`<p class="empty">${list.length ? "No feedback with this rating." : "No feedback yet. When a guest sends the feedback form, it shows here."}</p>`}</div>`));
  $(".seg", node).onclick = (e) => { const b = e.target.closest("[data-mood]"); if (b) { mood = b.dataset.mood; feedback(); } };
}

/* ---------- History ---------- */
const when = (id) => new Date(Number(id)).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
async function goBack(id) {
  try { ({ edits, rev } = await api("restore", { id })); } catch (e) { return toast(e.message, true); }
  rebuild(); refreshPreview(); goto(tab); toast("Change undone");
}
async function history() {
  let list;
  try { ({ history: list } = await api("history")); } catch (e) { return toast(e.message, true); }
  if (tab !== "history") return;
  const node = put(el(html`<div><div class="head"><h1>History</h1></div>${list.length ? html`<div class="panel"><p class="hint">Undoing a change also undoes everything after it.</p><ul class="picks">${list.map((h) => html`<li><span>${h.note || "Change"}<small class="hint">${when(h.id)}</small></span><button class="btn btn--small" type="button" data-h="${h.id}">Undo from here</button></li>`)}</ul></div>` : html`<p class="empty">No changes yet. Everything you change is listed here, and you can undo it.</p>`}</div>`));
  node.onclick = (e) => { const b = e.target.closest("[data-h]"); if (b) goBack(b.dataset.h); };
}
$("#undo").onclick = async () => {
  if (!leave()) return;
  try {
    const { history: list } = await api("history");
    if (!list.length) return toast("There’s nothing to undo.");
    await goBack(list[0].id);
  } catch (e) { toast(e.message, true); }
};

/* ---------- Opening the console ---------- */
function loginForm() {
  clearTimeout(fbTimer); dirty = false; tab = "";
  document.body.classList.add("is-out"); phone(false);
  const node = putForm("Log in", el(html`<form class="form form--login" novalidate>
    ${field("Name", "username", "", { attrs: html`autocomplete="username" autocapitalize="none" spellcheck="false"` })}
    ${field("Password", "password", "", { attrs: html`type="password" autocomplete="current-password"` })}
    <p class="err" role="alert" hidden></p>
    <button class="btn btn--main" type="submit">Log in</button>
  </form>`));
  node.elements.username.focus();
  node.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("[type=submit]", node); btn.disabled = true;
    try {
      const { token: t } = await api("login", { username: node.elements.username.value, password: node.elements.password.value });
      token.set(t); await open();
    } catch (err) { const p = $(".err", node); p.textContent = err.message; p.hidden = false; node.elements.password.select(); }
    btn.disabled = false;
  };
}
async function open() {
  const data = await api("edits");
  ({ edits, rev } = data);
  online = !!data.base;
  if (online) { original = data.base; cafeId = data.cafe; }
  rebuild();
  const r = menu.restaurant;
  document.title = `${r.shortName || r.name} menu console`;
  $(".acct b").textContent = r.name;
  if (r.logo) $(".acct img").src = src(r.logo);
  if (online) { $(".note b").textContent = "Changes are live"; $(".note p").textContent = "Guests see what you save the next time they open the menu."; }
  $("#logout").hidden = !online;
  document.body.classList.remove("is-out");
  pv.src = `/?r=${encodeURIComponent(cafeId)}&t=12`;
  goto("dishes");
}
$("#logout").onclick = () => { if (leave()) { token.set(""); location.reload(); } };
try { await open(); } catch (e) { if (!document.body.classList.contains("is-out")) view.textContent = e.message; }
