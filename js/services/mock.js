/**
 * DEVELOPMENT-ONLY mock backend. Mirrors api.js signature-for-signature so
 * switching config.useMocks to false needs no other code change.
 */
import { config } from "../config.js";
import { ApiError } from "./http.js";
import { restaurant, categories, items } from "./mock/menu.js"; // menu-data.js plus the console's changes

const wait = (ms = config.mockLatency) => new Promise((r) => setTimeout(r, ms * (0.6 + Math.random() * 0.8)));
const clone = (v) => JSON.parse(JSON.stringify(v));
const DEV_OTP = "123456";
const ORDERS_KEY = "tt.mock.orders";

function readOrders() {
  try { return JSON.parse(localStorage.getItem(ORDERS_KEY)) || []; } catch { return []; }
}
function writeOrders(list) {
  try { localStorage.setItem(ORDERS_KEY, JSON.stringify(list)); } catch { /* storage unavailable: keep in memory only */ }
}
let memoryOrders = null;
const getOrders = () => (memoryOrders ??= readOrders());

function assertRestaurant(rid) {
  if (rid !== restaurant.id) throw new ApiError("We couldn't find this restaurant. Scan the QR code on your table again.", { status: 404, code: "restaurant_not_found" });
}

/** Kitchen progress is simulated from elapsed time. */
const STAGES = [
  { status: "placed", after: 0 },
  { status: "preparing", after: 20_000 },
  { status: "served", after: 120_000 },
];
function withStatus(order) {
  const elapsed = Date.now() - order.placedAt;
  const current = [...STAGES].reverse().find((s) => elapsed >= s.after);
  return { ...order, status: current.status, timeline: STAGES.map((s) => ({ status: s.status, at: elapsed >= s.after ? order.placedAt + s.after : null })) };
}

function quoteLines(lines) {
  const subtotal = lines.reduce((sum, l) => {
    const item = items.find((i) => i.id === l.itemId);
    if (!item) throw new ApiError("An item in your order is no longer available.", { status: 409, code: "item_unavailable" });
    if (item.outOfStock) throw new ApiError(`${item.name} is out of stock right now.`, { status: 409, code: "item_unavailable" });
    return sum + item.price * l.qty;
  }, 0);
  // Mock tax rule only (5% GST on restaurant food). The real figure must come from the backend.
  const gst = Math.round(subtotal * 0.05 * 100) / 100;
  return { subtotal, taxes: [{ label: "GST (5%)", amount: gst }], total: Math.round((subtotal + gst) * 100) / 100 };
}

export const authApi = {
  async requestOtp(phone) {
    await wait();
    if (!/^[6-9]\d{9}$/.test(phone)) throw new ApiError("Enter a valid 10-digit mobile number.", { status: 422, code: "invalid_phone" });
    return { sent: true, resendInSeconds: 30, devHint: `Mock mode: use ${DEV_OTP}` };
  },
  async verifyOtp(phone, code) {
    await wait();
    if (code !== DEV_OTP) throw new ApiError("That code doesn't match. Check the SMS and try again.", { status: 401, code: "otp_invalid" });
    const known = JSON.parse(localStorage.getItem("tt.mock.users") || "{}");
    const user = known[phone] || { id: `u_${phone.slice(-4)}`, phone, name: "" };
    return { token: `mock.${btoa(phone)}`, user };
  },
  async updateProfile(patch) {
    await wait(250);
    const known = JSON.parse(localStorage.getItem("tt.mock.users") || "{}");
    const user = { ...(known[patch.phone] || {}), ...patch };
    known[patch.phone] = user;
    try { localStorage.setItem("tt.mock.users", JSON.stringify(known)); } catch { /* ignore */ }
    return user;
  },
};

// No pretend network delay here: guests on the live demo would sit through it (26 Dec 2026).
export const menuApi = {
  async getRestaurant(rid) { assertRestaurant(rid); return clone(restaurant); },
  async getCategories(rid) { assertRestaurant(rid); return clone(categories); },
  async getItems(rid) { assertRestaurant(rid); return clone(items); },
};

/** Development only: keeps submitted feedback on this phone (localStorage "tt.mock.feedback"). On the local servers it is
 *  also sent to dev-server.py, for the console's Feedback page. The live demo has nowhere to send it yet. */
const onLocalServer = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname);
export const feedbackApi = {
  async submit({ restaurantId, table, mood, reasons = [], comment }) {
    await wait(600);
    assertRestaurant(restaurantId);
    if (!["bad", "okay", "good", "great"].includes(mood)) throw new ApiError("Pick how your visit was.", { status: 422, code: "invalid_mood" });
    const entry = { restaurantId, table, mood, reasons, comment: comment || "", at: Date.now() };
    if (onLocalServer) {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry) }).catch(() => null);
      if (!r?.ok) throw new ApiError("Couldn't send your feedback. Try again.", { status: r?.status || 0, code: "feedback_failed" });
    }
    try {
      const list = JSON.parse(localStorage.getItem("tt.mock.feedback") || "[]");
      list.unshift(entry);
      localStorage.setItem("tt.mock.feedback", JSON.stringify(list.slice(0, 50)));
    } catch { /* storage unavailable: nothing kept */ }
    return entry;
  },
};

export const orderApi = {
  async quote(rid, lines) { await wait(200); assertRestaurant(rid); return quoteLines(lines); },
  async placeOrder({ restaurantId, table, lines, note }) {
    await wait(900);
    assertRestaurant(restaurantId);
    if (!lines?.length) throw new ApiError("Your order is empty.", { status: 422, code: "empty_order" });
    const pricing = quoteLines(lines);
    const list = getOrders();
    const order = {
      id: `LC${String(1040 + list.length + 1)}`,
      restaurantId,
      table,
      note: note || "",
      lines: lines.map((l) => {
        const item = items.find((i) => i.id === l.itemId);
        return { itemId: l.itemId, name: item.name, price: item.price, qty: l.qty, veg: item.veg, image: item.image };
      }),
      ...pricing,
      placedAt: Date.now(),
    };
    list.unshift(order);
    writeOrders(list);
    return withStatus(order);
  },
  async getOrder(id) {
    await wait(200);
    const o = getOrders().find((x) => x.id === id);
    if (!o) throw new ApiError("We couldn't find that order.", { status: 404, code: "order_not_found" });
    return withStatus(clone(o));
  },
  async listOrders() { await wait(300); return getOrders().map((o) => withStatus(clone(o))); },
};

