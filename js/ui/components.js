/**
 * Shared presentational components. Each returns Raw HTML; behaviour is wired
 * through data-action attributes handled by the delegated listener in main.js.
 */
import { html, money } from "../lib/dom.js";
import { icons, vegMark, itemMark } from "../lib/icons.js";
import { cartQty } from "../store.js";
import { config } from "../config.js";

/** ADD button that becomes a − qty + stepper once the dish is in the order. */
export function addControl(item, { size = "md" } = {}) {
  // View-only menu: no ADD / stepper; an out-of-stock dish still says so.
  if (config.viewOnly) return item.outOfStock ? html`<span class="add__oos" role="status">Out of stock</span>` : "";
  const q = cartQty(item.id);
  return html`<div class="add add--${size}" data-add-for="${item.id}" data-size="${size}">${addInner(item, q)}</div>`;
}
export function addInner(item, q) {
  // Out-of-stock dishes can't be added: show a disabled label in place of ADD.
  if (item.outOfStock && !q) return html`<span class="add__oos" role="status">Out of stock</span>`;
  if (!q) {
    return html`<button class="add__btn" data-action="cart-add" data-id="${item.id}" aria-label="Add ${item.name} to order">ADD ${icons.plus(11)}</button>`;
  }
  return html`<div class="stepper" role="group" aria-label="${item.name} quantity">
    <button class="stepper__b" data-action="cart-dec" data-id="${item.id}" aria-label="Remove one ${item.name}">${icons.minus(12)}</button>
    <span class="stepper__q" aria-live="polite">${q}</span>
    <button class="stepper__b" data-action="cart-inc" data-id="${item.id}" aria-label="Add one more ${item.name}">${icons.plus(12)}</button>
  </div>`;
}

const badgeClass = (b) => (b === "Bestseller" ? "ribbon--best shine" : "ribbon--chef shine shine--light");

/**
 * Product card as drawn in the Figma rails and category grid:
 * square photo with ribbon + veg mark, Serves chip, (optional) Customization chip,
 * title, one-line description, price.
 */
// Opens the dish page when dish pages are on; otherwise the same block, not a link.
const dishLink = (cls, item, inner, attrs = "") => config.dishPages
  ? html`<a class="${cls}" href="#/i/${item.id}" ${attrs}>${inner}</a>`
  : html`<div class="${cls}">${inner}</div>`;

export function productCard(item, { customization = false, lazy = true, badge = true, compact = false } = {}) {
  return html`<article class="pcard${compact ? " pcard--compact" : ""}${item.outOfStock ? " pcard--oos" : ""}" data-item="${item.id}">
    <div class="pcard__media">
      ${dishLink("pcard__link", item, html`<img class="pcard__img ${item.imageFit === "contain" ? "is-contain" : ""}" src="${item.image}" alt="" width="300" height="300" ${lazy ? html`loading="lazy" decoding="async"` : ""} />`,
        html`aria-label="${item.name}, ${money(item.price)}${item.outOfStock ? ", out of stock" : ""}"`)}
      ${badge && item.badge && !item.outOfStock ? html`<span class="ribbon ${badgeClass(item.badge)}">${item.badge.replace(/'/g, "’")}</span>` : ""}
      <span class="pcard__veg">${itemMark(item, "sm")}</span>
      ${item.outOfStock ? html`<span class="ribbon ribbon--soon">Back soon</span>` : ""}
    </div>
    ${compact
      // Compact (3-up rails): name, serving size and price only.
      // A dish with options also gets the Customisation chip's down-arrow beside "Serves" (21 Dec 2026);
      // it sits outside the dish link so it is a button of its own.
      ? html`<div class="pcard__body">
      ${dishLink("pcard__name", item, html`<h3 class="pcard__title">${item.name}</h3>`, html`tabindex="-1"`)}
      <div class="pcard__servesrow">
        <p class="pcard__serves">${item.serves > 1 ? icons.people(12) : icons.person(12)}Serves ${item.serves}</p>
        ${(customization || item.customisable) && !item.outOfStock ? html`<button class="pcard__custom" type="button" data-action="open-custom" data-id="${item.id}" aria-haspopup="dialog" aria-label="Customise ${item.name}">${icons.chevronDown(8)}</button>` : ""}
      </div>
      ${dishLink("pcard__name", item, html`<p class="pcard__price">${money(item.price)}</p>`, html`tabindex="-1"`)}
    </div>`
      : html`<div class="pcard__chips">
      <span class="chip chip--serves">${item.serves > 1 ? icons.people(12) : icons.person(12)}Serves ${item.serves}</span>
      ${(customization || item.customisable) && !item.outOfStock ? html`<button class="chip chip--custom" data-action="open-custom" data-id="${item.id}" aria-haspopup="dialog">Customisation${icons.chevronDown(7)}</button>` : ""}
    </div>
    ${dishLink("pcard__body", item, html`
      <h3 class="pcard__title">${item.name}</h3>
      ${item.description ? html`<p class="pcard__desc">${item.description}</p>` : ""}
      <p class="pcard__price">${money(item.price)}</p>`, html`tabindex="-1"`)}`}
  </article>`;
}

export function sectionHead(title, subtitle, { accent = false, flourish = false, id, icon, iconHeight, twinkle = false, swash = false } = {}) {
  const text = html`<h2 class="shead__t" ${id ? html`id="${id}"` : ""}>${title}</h2>
    ${subtitle ? html`<p class="shead__s">${subtitle}</p>` : ""}`;
  // Flourish: free-standing icon and brown title, with an optional caption under the title.
  if (flourish) {
    return html`<header class="shead shead--flourish">
      ${icon ? html`<span class="shead__markwrap">
        <img class="shead__mark" src="${icon}" alt="" ${iconHeight ? html`style="height:${iconHeight}px"` : ""} decoding="async" />
        ${twinkle ? html`<i class="twinkle twinkle--1" aria-hidden="true"></i><i class="twinkle twinkle--2" aria-hidden="true"></i>` : ""}
      </span>` : ""}
      ${subtitle ? html`<div class="shead__txt">${text}</div>` : html`<h2 class="shead__t" ${id ? html`id="${id}"` : ""}>${title}</h2>`}
      ${swash ? html`<svg class="shead__line" viewBox="0 0 150 22" aria-hidden="true"><path d="M2 17C16 10 34 4 41 5c6 1-9 8-5 9 8 2 52-7 98-8 9 0 15 1 13 5-2 5-14 6-14 1 0-4 8-7 15-9"/></svg>` : ""}
    </header>`;
  }
  // With an icon: a small illustrated tile beside the title and a warm subtitle.
  return icon
    ? html`<header class="shead shead--icon ${accent ? "shead--accent" : ""}">
        <img class="shead__icon" src="${icon}" alt="" width="42" height="40" decoding="async" />
        <div class="shead__txt">${text}</div>
      </header>`
    : html`<header class="shead ${accent ? "shead--accent" : ""}">${text}</header>`;
}

// opts.customCats: ids of categories whose dishes show the Customisation chip (cardCustomization), so rail cards match.
export function rail(items, opts = {}) {
  return html`<div class="rail${opts.compact ? " rail--3" : ""}${opts.open ? " rail--open" : ""} no-scrollbar" role="list">${items.map((i) => html`<div class="rail__cell" role="listitem">${productCard(i, { ...opts, customization: !!opts.customization || !!opts.customCats?.has(i.categoryId) })}</div>`)}</div>`;
}

export function poweredBy(image) {
  return html`<footer class="powered">
    <img src="${image}" alt="" loading="lazy" decoding="async" />
    <span class="sr-only">Powered by TableTalk</span>
  </footer>`;
}

/** Home's version: a big "tabletalk" wordmark. */
export function poweredByWord() {
  return html`<footer class="powered powered--word">
    <svg class="powered__spark" viewBox="0 0 255 255" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M0 0L50 36.7C72 53 99.5 58.7 127.5 58.7C155.5 58.7 183 53 205 36.7L255 0L218.3 50C202 72 196.3 99.5 196.3 127.5C196.3 155.5 202 183 218.3 205L255 255L205 218.3C183 202 155.5 196.3 127.5 196.3C99.5 196.3 72 202 50 218.3L0 255L36.7 205C53 183 58.7 155.5 58.7 127.5C58.7 99.5 53 72 36.7 50Z"/></svg>
    <span class="powered__by" aria-hidden="true">Powered by</span>
    <span class="powered__word" aria-hidden="true"></span>
    <span class="sr-only">Powered by TableTalk</span>
  </footer>`;
}

export function circleBtn(action, icon, label, extra = "") {
  return html`<button class="cbtn ${extra}" data-action="${action}" aria-label="${label}">${icon}</button>`;
}

export function skeletonCards(n = 4) {
  return html`<div class="grid">${Array.from({ length: n }, () => html`<div class="sk-card"><div class="sk sk--img"></div><div class="sk sk--line"></div><div class="sk sk--line sk--short"></div></div>`)}</div>`;
}

export function errorState(message, retryAction = "retry") {
  return html`<div class="state">
    <p class="state__t">Couldn't load this</p>
    <p class="state__s">${message}</p>
    <button class="btn btn--maroon btn--sm" data-action="${retryAction}">Try again</button>
  </div>`;
}

export function emptyState(title, sub, cta) {
  return html`<div class="state">
    <p class="state__t">${title}</p>
    ${sub ? html`<p class="state__s">${sub}</p>` : ""}
    ${cta || ""}
  </div>`;
}
