/**
 * Keeps the menu at its normal size: customers can scroll but not zoom.
 * The viewport tag and `touch-action` in base.css cover double taps and most phones; iPhone Safari ignores
 * both for pinches, so its gesture events are blocked here too. Desktop Ctrl/Cmd + wheel or +/- too.
 * Don't add touchmove / touchend blockers here: they make Safari wait for this script before every scroll,
 * and they swallowed the second of two quick taps (removed 26 Dec 2026).
 */
const stop = (e) => e.preventDefault();
// iPhone / iPad Safari pinch.
["gesturestart", "gesturechange", "gestureend"].forEach((t) => document.addEventListener(t, stop, { passive: false }));
// Desktop browsers: trackpad pinch / Ctrl + wheel, and Ctrl/Cmd with + - 0.
window.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
window.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "_", "0"].includes(e.key)) e.preventDefault(); });
