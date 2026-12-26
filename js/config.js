/**
 * Runtime configuration.
 *
 * Nothing secret lives here. Override per deployment by defining
 * `window.__TABLETALK_CONFIG__` in a small inline script before main.js loads:
 *
 *   <script>window.__TABLETALK_CONFIG__ = { apiBaseUrl: "https://api.example.com", useMocks: false };</script>
 */
const defaults = {
  /** Base URL of the TableTalk REST API. Empty while no backend exists. */
  apiBaseUrl: "",
  /** When true, every service resolves from the in-browser mock layer. */
  useMocks: true,
  /** Simulated network latency for mocks, in ms. */
  mockLatency: 450,
  /** Restaurant used when someone opens the app without scanning a table QR. */
  defaultRestaurant: "lorella",
  requestTimeoutMs: 12000,
  /** Scan-and-view menu: no ADD buttons, quantity steppers or order bar, so guests browse only.
   *  Ordering code is kept; set to false to switch ordering back on. */
  viewOnly: true,
  /** When false, guests go straight to the menu with no phone / OTP login (switched off for now, 14 Dec 2026).
   *  The login screens are kept; set to true to switch login back on. */
  loginRequired: false,
  /** When false, dishes don't open their own page: cards aren't links and the pop-up has no "View details"
   *  (switched off 14 Dec 2026, switched back on 21 Dec 2026). Set to false to switch it off again. */
  dishPages: true,
  /** When false, the table number badge on Home is a plain label: tapping it opens nothing
   *  (switched off 15 Dec 2026). The table sheet (orders, account) is kept; set to true to switch it back on. */
  tableBadgeTap: false,
  /** Feedback form. false: one screen with the faces, an optional comment and Submit (back to this on 21 Dec 2026).
   *  true: two steps, faces then Next, then "What influenced your rating?" with Food quality, Beverage quality,
   *  Ambience and Service. The two-step form is kept; set to true to switch it back on. */
  feedbackSteps: false,
};

export const config = Object.freeze({ ...defaults, ...(window.__TABLETALK_CONFIG__ || {}) });
