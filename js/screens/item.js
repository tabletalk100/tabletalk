import { html, el, money } from "../lib/dom.js";
import { icons, vegMark, itemMark } from "../lib/icons.js";
import { addControl, circleBtn } from "../ui/components.js";
import { renderNotFound } from "./entry.js";
import { config } from "../config.js";

// Drinks keep the original dish page; every food category uses the reference layout below.
const DRINK_CATEGORIES = new Set(["hot-coffee", "cold-beverages"]);

// Wording from Lorella (21 Dec 2026). Earlier text: "All nutritional information shown is based on a 100 g / 100 mL serving.
// Actual values may change and can vary slightly from what is shown. We can't guarantee the real-time accuracy of these figures."
// Shortened 21 Dec 2026: the first sentence ("Nutritional information actual values may vary depending on
// ingredients and preparation methods.") was removed at Lorella's request.
const DISCLAIMER = "The figures shown are approximate and may differ slightly from the actual nutritional content.";
// Nutritional Value, calories first and then macros. Lorella asked for these same figures on every dish (22 Dec 2026).
// To give a dish its own figures, add nutritionInfo: { calories, protein, fat, carbs } to it in the menu data.
// The older one-figure values (details.nutrition, e.g. "Protein 34 g") are still in the menu data but are not shown.
const SHARED_NUTRITION = { calories: "172.08 kcal", protein: "4.54 g", fat: "9.56 g", carbs: "25.09 g" };
const nutritionValue = (item) => {
  const n = item.nutritionInfo || SHARED_NUTRITION;
  return html`Calories: ${n.calories}<br />Macros: Protein ${n.protein}, Fat ${n.fat}, Carbs ${n.carbs}`;
};

export function render({ params, menu }) {
  const item = menu.byId.get(params.id);
  if (!item) return renderNotFound();
  // Drinks use the same page as food since 21 Dec 2026, so every item shows the same six-row table.
  // The older drink layout is kept below; swap foodPage for drinkPage on drinks to bring it back.
  return foodPage(item);
}

/* ---------- Drinks: unchanged layout ---------- */
function drinkPage(item) {
  const rows = [
    ["Serving Size", item.details?.servingSize],
    ["Temperature", item.details?.temperature],
    ["Allergens", item.details?.allergens],
    ["Nutritional Value", item.details?.nutrition && `Macro; ${item.details.nutrition}`],
  ].filter(([, v]) => v);

  const node = el(html`<main class="screen pd">
    <div class="pd__media">
      <img class="${item.imageFit === "contain" ? "is-contain" : ""}" src="${item.image}" alt="${item.name}" fetchpriority="high" />
      ${circleBtn("back", icons.back(20), "Back", "cbtn--float")}
    </div>
    <section class="pd__body">
      <div class="pd__chips">${itemMark(item, "lg")}<span class="chip chip--blush">${item.serves > 1 ? icons.people(12) : icons.person(12)}Serves ${item.serves}</span>${item.badge ? html`<span class="chip chip--butter${item.badge === "Bestseller" ? " shine" : ""}">${item.badge}</span>` : ""}</div>
      <div class="pd__head"><h1 class="pd__t">${item.name}</h1><p class="pd__p">${money(item.price)}</p></div>
      ${item.longDescription ? html`<p class="pd__d">${item.longDescription}</p>` : ""}
      ${config.viewOnly ? "" : html`<div class="pd__buy">${addControl(item, { size: "lg" })}</div>`}
    </section>
    ${rows.length ? html`<dl class="pd__facts">${rows.map(([k, v]) => html`<div class="pd__row"><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>` : ""}
  </main>`);

  return { el: node };
}

/* ---------- Food: reference layout ----------
   Full-bleed photo, veg mark + grey "Serves" chip, name, description, price, a striped facts table
   (always shown), and a top bar that fills in with a blurred copy of
   the photo plus the dish name and "price · serves" once the photo scrolls away. */
function foodPage(item) {
  const diet = item.egg ? "Egg" : item.veg ? "Veg" : "Non-Veg";
  const rows = [
    ["Serving Size", item.details?.servingSize],
    ["Temperature", item.details?.temperature],
    ["Allergens", item.details?.allergens],
    ["Dietary Preference", diet],
    ["Nutritional Value", nutritionValue(item)],
    ["Disclaimer", DISCLAIMER],
  ].map(([k, v]) => [k, v || ""]); // every dish shows all six headings; a value not given yet stays blank (21 Dec 2026)
  const c = item.coffeeInfo; // Signature Coffee: the cafe's own coffee table replaces the six rows (21 Dec 2026)
  const table = c
    ? html`<dl class="pd__facts pd__facts--coffee" id="pd-facts-${item.id}">${[
        ["Serving Size", c.servingSize], ["Temperature", c.temperature], ["Bean Type", c.beanType],
        ["Brewing Method", c.brewingMethod], ["Flavour Notes", c.flavourNotes],
      ].map(([k, v]) => html`<div class="pd__row"><dt>${k}</dt><dd>${v || ""}</dd></div>`)}<div class="pd__grp"><div class="pd__row pd__row--head"><dt>Structure</dt><dd></dd></div>${[
        ["Acidity", c.structure?.acidity], ["Body", c.structure?.body], ["Sweetness", c.structure?.sweetness],
      ].map(([k, v]) => html`<div class="pd__row pd__row--sub"><dt>${k}</dt><dd>${v || ""}</dd></div>`)}</div><div class="pd__row"><dt>Nutritional Value</dt><dd>${nutritionValue(item)}</dd></div><div class="pd__row"><dt>Allergens</dt><dd>${c.allergens || ""}</dd></div><div class="pd__row"><dt>Disclaimer</dt><dd>${DISCLAIMER}</dd></div></dl>`
    : rows.length ? html`<dl class="pd__facts" id="pd-facts-${item.id}">${rows.map(([k, v]) => html`<div class="pd__row"><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>` : "";
  const serves = `Serves ${item.serves}`;

  const node = el(html`<main class="screen pd pd--food">
    <header class="pdbar" aria-hidden="true">
      <div class="pdbar__bg"><img src="${item.image}" alt="" /></div>
      <div class="pdbar__txt"><p class="pdbar__t">${item.name}</p><p class="pdbar__s">${money(item.price)} <span>·</span> ${serves}</p></div>
    </header>
    ${circleBtn("back", icons.back(20), "Back", "cbtn--float pd__back")}
    <div class="pd__media">
      <img class="${item.imageFit === "contain" ? "is-contain" : ""}" src="${item.image}" alt="${item.name}" fetchpriority="high" />
    </div>
    <section class="pd__body">
      <div class="pd__chips">${itemMark(item, "md")}<span class="pd__serves">${item.serves > 1 ? icons.people(12) : icons.person(12)}${serves}</span>${item.badge ? html`<span class="chip chip--butter${item.badge === "Bestseller" ? " shine" : ""}">${item.badge}</span>` : ""}</div>
      <div class="pd__head"><h1 class="pd__t">${item.name}</h1><p class="pd__p">${money(item.price)}</p></div>
      ${item.longDescription ? html`<p class="pd__d">${item.longDescription}</p>` : ""}
      ${config.viewOnly ? "" : html`<div class="pd__buy">${addControl(item, { size: "lg" })}</div>`}
    </section>
    ${table}
  </main>`);

  // Top bar: fades in over the last 70px before the photo leaves the screen.
  const bar = node.querySelector(".pdbar");
  const media = node.querySelector(".pd__media");
  let raf = 0, shown = -1;
  const update = () => {
    raf = 0;
    const end = media.offsetHeight - bar.offsetHeight;
    const t = Math.min(1, Math.max(0, (scrollY - (end - 70)) / 70));
    if (t === shown) return;
    shown = t;
    bar.style.setProperty("--bar", t.toFixed(3));
    bar.setAttribute("aria-hidden", String(t < 0.5));
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);

  return {
    el: node,
    afterMount: update,
    destroy() { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); },
  };
}
