/**
 * The menu guests see: menu-data.js (the original) with the console's changes
 * (menu-edits.js) laid over it. With no changes this returns the original as is.
 *
 * Shape of the edits (every part is optional):
 *   added:      [dish]                       new dishes
 *   items:      { id: { field: value } }     null removes a field; hidden: true takes the dish off the menu
 *   order:      { categoryId: [dish ids] }
 *   categories: { id: { field: value } }     hidden: true takes the category and its dishes off the menu
 *   categoryOrder: [category ids]
 *   restaurant: { field: value }             "about" is merged field by field
 *   sections:   { id: { title, subtitle, hidden, slots: { "0": { title, items } } } }
 */
import * as original from "./menu-data.js";
import edits from "./menu-edits.js";

function patch(target, changes = {}) {
  const out = { ...target };
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete out[k];
    else if (v && typeof v === "object" && !Array.isArray(v)) out[k] = { ...(out[k] || {}), ...v };
    else out[k] = v;
  }
  return out;
}

/** Puts `list` in the order of `ids`; anything not named keeps its place after them. */
function inOrder(list, ids) {
  if (!ids?.length) return list;
  const pos = new Map(ids.map((id, i) => [id, i]));
  return list.map((x, i) => [x, pos.has(x.id) ? pos.get(x.id) : ids.length + i]).sort((a, b) => a[1] - b[1]).map(([x]) => x);
}

/** `keepHidden` is for the console, which still lists what guests can't see. */
export function applyEdits(base, e = {}, { keepHidden = false } = {}) {
  const shown = (x) => keepHidden || !x.hidden;
  const categories = inOrder(base.categories.map((c) => patch(c, e.categories?.[c.id])), e.categoryOrder).filter(shown);
  const open = new Set(categories.map((c) => c.id));

  let items = [...base.items, ...(e.added || [])].map((i) => patch(i, e.items?.[i.id]));
  for (const [catId, ids] of Object.entries(e.order || {})) {
    // Only this category's places are refilled, so the other categories don't move.
    const sorted = inOrder(items.filter((i) => i.categoryId === catId), ids);
    let n = 0;
    items = items.map((i) => (i.categoryId === catId ? sorted[n++] : i));
  }
  items = items.filter((i) => shown(i) && open.has(i.categoryId));

  const restaurant = patch(base.restaurant, e.restaurant);
  restaurant.sections = restaurant.sections.map((s) => {
    const { slots, ...rest } = e.sections?.[s.id] || {};
    const sec = patch(s, rest);
    if (slots && sec.timeSlots) sec.timeSlots = sec.timeSlots.map((t, i) => patch(t, slots[i]));
    return sec;
  }).filter(shown);
  return { restaurant, categories, items };
}

export const { restaurant, categories, items } = applyEdits(original, edits);
