/**
 * "Strawberry Special" strip on Home, below the offer banner. Words, dishes and prices are in the menu data
 * (restaurant.sections, type "strip"). Look: css/strawberry-strip.css.
 * The design's "+ Add" buttons are left out while the menu is view-only; these dishes aren't part of the
 * ordering menu, so switching ordering on needs them added there first.
 */
import { html, money } from "../lib/dom.js";
import { icons } from "../lib/icons.js";

const MARKS = { veg: "Vegetarian", egg: "Contains egg", nonveg: "Non-vegetarian" };

const card = (d) => {
  const mark = MARKS[d.mark] ? d.mark : "veg";
  return html`<article class="bs-card" role="listitem">
    <div class="bs-photo">
      <img src="${d.image}" alt="" width="300" height="300" loading="lazy" decoding="async" />
      <span class="bs-mark bs-mark--${mark}" role="img" aria-label="${MARKS[mark]}"><i></i></span>
    </div>
    <h3 class="bs-name">${d.name}</h3>
    <p class="bs-desc">${d.description}</p>
    <p class="bs-serves">${d.serves > 1 ? icons.people(12) : icons.person(12)}Serves ${d.serves}</p>
    <p class="bs-price">${money(d.price)}</p>
  </article>`;
};

/** `veg`: Veg mode is on, so only vegetarian dishes show. `open`: "View all" was tapped. */
export function strawberryStrip(sec, { veg = false, open = false } = {}) {
  const dishes = sec.dishes.filter((d) => !veg || d.mark === "veg");
  if (!dishes.length) return "";
  return html`<div class="bs-root"><section class="bs${open ? " is-open" : ""}" aria-labelledby="sec-${sec.id}">
    <div class="bs-head">
      <img class="bs-icon" src="${sec.icon}" alt="" width="200" height="148" />
      <div class="bs-text"><h2 class="bs-title" id="sec-${sec.id}">${sec.title}</h2><p class="bs-sub">${sec.subtitle}</p></div>
      ${dishes.length > 3 ? html`<button class="bs-all" type="button" data-strip="${sec.id}" aria-expanded="${open ? "true" : "false"}" aria-label="${open ? "Show less" : "View all"} ${sec.title}"><span>${open ? "Show less" : "View all"}</span>${icons.chevronRight(12)}</button>` : ""}
    </div>
    <div class="bs-row" role="list">${dishes.map(card)}</div>
  </section></div>`;
}

/** Opens or closes the strip in place. Returns whether it is now open. */
export function toggleStrip(btn, title) {
  const box = btn.closest(".bs");
  const open = box.classList.toggle("is-open");
  const label = open ? "Show less" : "View all";
  btn.setAttribute("aria-expanded", String(open));
  btn.setAttribute("aria-label", `${label} ${title}`);
  btn.querySelector("span").textContent = label;
  const row = box.querySelector(".bs-row");
  row.scrollLeft = 0;
  row.querySelectorAll("img").forEach((i) => { i.loading = "eager"; });
  return open;
}
