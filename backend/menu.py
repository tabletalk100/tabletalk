"""The menu guests see: a cafe's original menu with its console changes laid over it.

Same rules as applyEdits() in js/services/mock/menu.js; backend/tests checks that both give the same result.
"""

PARTS = {"added": list, "items": dict, "order": dict, "categories": dict, "categoryOrder": list, "restaurant": dict, "sections": dict}


def _patch(target, changes):
    """None removes a field, an object is merged one level deep, anything else replaces."""
    out = dict(target)
    for key, value in (changes or {}).items():
        if value is None:
            out.pop(key, None)
        elif isinstance(value, dict):
            out[key] = {**(out.get(key) or {}), **value}
        else:
            out[key] = value
    return out


def _in_order(rows, ids):
    """Rows named in ids come first, in that order; the rest keep their places after them."""
    if not ids:
        return list(rows)
    place = {row_id: n for n, row_id in enumerate(ids)}
    return sorted(rows, key=lambda row: place.get(row["id"], len(ids)))


def apply_edits(base, edits):
    edits = edits or {}
    changes = edits.get("categories") or {}
    categories = _in_order([_patch(c, changes.get(c["id"])) for c in base["categories"]], edits.get("categoryOrder"))
    categories = [c for c in categories if not c.get("hidden")]
    open_ids = {c["id"] for c in categories}

    changes = edits.get("items") or {}
    items = [_patch(i, changes.get(i["id"])) for i in base["items"] + (edits.get("added") or [])]
    for category_id, ids in (edits.get("order") or {}).items():
        # Only this category's places are refilled, so the other categories don't move.
        ordered = iter(_in_order([i for i in items if i["categoryId"] == category_id], ids))
        items = [next(ordered) if i["categoryId"] == category_id else i for i in items]
    items = [i for i in items if not i.get("hidden") and i["categoryId"] in open_ids]

    restaurant = _patch(base["restaurant"], edits.get("restaurant"))
    sections = []
    for section in restaurant.get("sections") or []:
        change = dict((edits.get("sections") or {}).get(section["id"]) or {})
        slots = change.pop("slots", None)
        section = _patch(section, change)
        if slots and section.get("timeSlots"):
            section["timeSlots"] = [_patch(t, slots.get(str(n))) for n, t in enumerate(section["timeSlots"])]
        if not section.get("hidden"):
            sections.append(section)
    restaurant["sections"] = sections
    return {"restaurant": restaurant, "categories": categories, "items": items}


def check_menu(menu):
    """Returns what is wrong with a menu, or None. Keeps a bad save from ever reaching guests."""
    try:
        if not menu["restaurant"]["name"] or not menu["restaurant"]["heroes"]:
            return "The cafe needs a name and at least one banner."
        if not str(menu["restaurant"].get("reviewUrl") or "https://").startswith("https://"):
            return "The review link must start with https://"
        seen = set()
        for row in menu["categories"] + menu["items"]:
            if not isinstance(row["id"], str) or not str(row["name"]).strip():
                return "Every dish and category needs a name."
        for item in menu["items"]:
            price = item["price"]
            if isinstance(price, bool) or not isinstance(price, (int, float)) or not 0 < price < 1_000_000:
                return f"{item['name']} needs a price above 0."
            if item["id"] in seen:
                return "Two dishes have the same id."
            seen.add(item["id"])
    except (KeyError, TypeError, AttributeError):
        return "Part of the menu is missing or in the wrong form."
    return None
