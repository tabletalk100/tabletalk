/* Feedback screen. Two layouts, picked by config.feedbackSteps:
   - one screen (default, 21 Dec 2026): pick a face, add an optional comment, Submit.
   - two steps ("Table Talk feedback – 2 steps" design, 20 Dec 2026): pick a face, Next, then what affected
     the rating (any of four, optional), an optional comment, Submit.
   Nothing is picked to start with; Next / Submit stay off until the guest picks a face.
   In the one-screen layout, picking a face opens a pop-up asking what influenced the rating (any of four, optional). */
import { html, el, raw } from "../lib/dom.js";
import { icons } from "../lib/icons.js";
import { feedback } from "../services/index.js";
import { toast, openSheet } from "../ui/overlays.js";
import { back } from "../router.js";
import { config } from "../config.js";

const MOODS = [
  { id: "bad", label: "Bad" },
  { id: "okay", label: "Okay" },
  { id: "good", label: "Good" },
  { id: "great", label: "Great" },
];
const REASONS = [
  { id: "food", label: "Food" },
  { id: "beverage", label: "Beverage" },
  { id: "service", label: "Service" },
  { id: "ambience", label: "Ambience" },
];
// Line icons for the pop-up options (drawn here, 21 Dec 2026): fork and knife, coffee cup, service bell, sparkles.
const REASON_ICONS = {
  food: '<path d="M6 3v6a2 2 0 0 0 4 0V3"/><path d="M8 3v18"/><path d="M18 21V3c-2.2 1.4-3.5 4-3.5 7.5V14H18"/>',
  beverage: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c-.6.8-.6 1.7 0 2.5"/><path d="M12 3.5c-.6.8-.6 1.7 0 2.5"/><path d="M3 21h14"/>',
  service: '<path d="M4 17a8 8 0 0 1 16 0"/><path d="M2.5 17h19"/><path d="M12 9V7"/><path d="M10 7h4"/><path d="M4 20h16"/>',
  ambience: '<path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6z"/><path d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/><path d="M18 3l.6 1.4L20 5l-1.4.6L18 7l-.6-1.4L16 5l1.4-.6z"/>',
};
const reasonIcon = (id) => raw(`<svg class="fbr__ic" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${REASON_ICONS[id] || ""}</svg>`);
const face = (id) => `assets/img/feedback/${id}.gif`;

export function render({ state }) {
  let mood = -1;
  const picked = new Set();
  const steps = !!config.feedbackSteps;
  const comment = html`<label class="sr-only" for="fb-comment">Comment</label>
      <textarea id="fb-comment" class="fb__comment" name="comment" rows="3" maxlength="500" placeholder="Add a comment (optional)"></textarea>`;

  const node = el(html`<main class="screen fb${steps ? "" : " fb--one"}" data-step="1">
    <header class="fb__head">
      <span class="fb__lead">
        <button class="fb__back" type="button" data-fb-back aria-label="Back to rating">${icons.back(18)}</button>
        <h1 class="fb__title">Feedback</h1>
      </span>
      <button class="fb__close" type="button" data-action="back" data-fallback="/" aria-label="Close">${icons.close(20)}</button>
    </header>

    ${steps ? html`<section class="fb__pane fb__pane--1" aria-label="Step 1 of 2">` : html`<form class="fb__pane fb__pane--1" novalidate>`}
      <div class="fb__hero" aria-hidden="true">
        <span class="fb__big is-empty" data-bigwrap><img data-big src="assets/img/feedback/note.png" alt="" width="150" height="150" /></span>
        <span class="fb__tag" data-tag hidden>Good</span>
      </div>
      <div class="fb__set" role="group" aria-labelledby="fb-q">
        <h2 class="fb__q" id="fb-q">Tell us, how was your experience?</h2>
        <div class="fb__faces">
          ${MOODS.map((m, i) => html`<button class="fb__face" type="button" data-mood="${i}" aria-label="${m.label}" aria-pressed="false"><img src="${face(m.id)}" alt="" width="56" height="56" /></button>`)}
        </div>
      </div>
      ${steps ? "" : html`<div class="fb__picked" data-picked hidden></div>`}
      ${steps ? html`<button class="fb__submit fb__next" type="button" data-next disabled>Next</button>
    </section>` : html`${comment}
      <button class="fb__submit" type="submit" data-next disabled>Submit</button>
    </form>`}

    ${steps ? html`<form class="fb__pane fb__pane--2" aria-label="Step 2 of 2" novalidate hidden>
      <div class="fb__rated"><img data-ratedimg alt="" width="40" height="40" /><span>You rated it <strong data-ratedtext></strong></span></div>
      <div class="fb__set" role="group" aria-labelledby="fb-q2">
        <h2 class="fb__q" id="fb-q2">What influenced your rating?</h2>
        <div class="fb__reasons">
          ${REASONS.map((r) => html`<button class="fb__reason" type="button" data-reason="${r.id}" aria-pressed="false">${r.label}</button>`)}
        </div>
      </div>
      ${comment}
      <button class="fb__submit" type="submit">Submit</button>
    </form>` : ""}

    <img class="fb__logo" src="assets/img/feedback/tabletalk.png" alt="tabletalk" width="110" height="19" />
  </main>`);

  const $ = (s) => node.querySelector(s);
  const big = $("[data-big]"), bigWrap = $("[data-bigwrap]"), tag = $("[data-tag]");
  const next = $("[data-next]");
  const pane1 = $(".fb__pane--1"), pane2 = $(".fb__pane--2");
  const faces = [...node.querySelectorAll("[data-mood]")];

  faces.forEach((b) => b.addEventListener("click", () => {
    mood = Number(b.dataset.mood);
    faces.forEach((f, i) => { f.classList.toggle("is-on", i === mood); f.setAttribute("aria-pressed", i === mood ? "true" : "false"); });
    big.src = face(MOODS[mood].id);
    bigWrap.classList.remove("is-empty");
    tag.textContent = MOODS[mood].label;
    tag.hidden = false;
    next.disabled = false;
    if (!steps) askReasons();
  }));

  // One-screen layout: after a face is picked, ask what influenced the rating in a bottom pop-up.
  // Picks are kept if the guest changes the face and the pop-up opens again.
  function askReasons() {
    const open = document.querySelector(".sheet--fbr:not(.is-leaving)");
    if (open) { // already showing: just follow the new face
      open.querySelector("[data-fbr-img]").src = face(MOODS[mood].id);
      open.querySelector("[data-fbr-label]").textContent = MOODS[mood].label;
      return;
    }
    openSheet({
      label: "What influenced your rating?",
      variant: "sheet--fbr",
      content: html`<div class="fbr">
        <div class="fbr__rated"><img data-fbr-img src="${face(MOODS[mood].id)}" alt="" width="44" height="44" /><span>You rated it <strong data-fbr-label>${MOODS[mood].label}</strong></span></div>
        <h2 class="fbr__q">What influenced your rating?</h2>
        <div class="fb__reasons fbr__list">
          ${REASONS.map((r) => html`<button class="fb__reason fbr__tile${picked.has(r.id) ? " is-on" : ""}" type="button" data-reason="${r.id}" aria-pressed="${picked.has(r.id) ? "true" : "false"}">${reasonIcon(r.id)}<span>${r.label}</span></button>`)}
        </div>
        <button class="fb__submit fbr__done" type="button" data-fbr-done>Done</button>
      </div>`,
      onMount(panel, close) {
        panel.querySelectorAll("[data-reason]").forEach((b) => b.addEventListener("click", () => toggleReason(b)));
        panel.querySelector("[data-fbr-done]").addEventListener("click", close);
      },
    });
  }
  function toggleReason(b) {
    const id = b.dataset.reason;
    picked.has(id) ? picked.delete(id) : picked.add(id);
    b.classList.toggle("is-on", picked.has(id));
    b.setAttribute("aria-pressed", picked.has(id) ? "true" : "false");
    showPicked();
  }
  // One-screen layout: the options picked in the pop-up show on the form as chips; tapping them reopens the pop-up.
  const pickedBox = $("[data-picked]");
  function showPicked() {
    if (!pickedBox) return;
    const list = REASONS.filter((r) => picked.has(r.id));
    pickedBox.hidden = !list.length;
    pickedBox.innerHTML = list.length
      ? html`<span class="fb__pickedlbl">Influenced by</span>
        ${list.map((r) => html`<button class="fb__chip" type="button" data-edit-reasons>${r.label}</button>`)}
        <button class="fb__chipedit" type="button" data-edit-reasons>Edit</button>`
      : "";
  }
  pickedBox?.addEventListener("click", (e) => { if (e.target.closest("[data-edit-reasons]") && mood >= 0) askReasons(); });

  function show(step) {
    node.dataset.step = String(step);
    pane1.hidden = step !== 1;
    if (pane2) pane2.hidden = step !== 2;
    window.scrollTo(0, 0);
  }
  if (steps) next.addEventListener("click", () => {
    if (mood < 0) return;
    $("[data-ratedimg]").src = face(MOODS[mood].id);
    $("[data-ratedtext]").textContent = MOODS[mood].label;
    show(2);
  });
  $("[data-fb-back]").addEventListener("click", () => show(1));
  const form = steps ? pane2 : pane1;

  node.querySelectorAll("[data-reason]").forEach((b) => b.addEventListener("click", () => toggleReason(b)));

  const submit = form.querySelector('[type="submit"]');
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submit.disabled || mood < 0) return;
    submit.disabled = true;
    submit.textContent = "Sending…";
    try {
      await feedback.submit({
        restaurantId: state.restaurantId,
        table: state.table,
        mood: MOODS[mood].id,
        reasons: REASONS.filter((r) => picked.has(r.id)).map((r) => r.id),
        comment: form.comment.value.trim(),
      });
      toast("Thanks for your feedback");
      back("/");
    } catch (err) {
      toast(err.message || "Couldn't send your feedback. Try again.", { icon: "error" });
      submit.disabled = false;
      submit.textContent = "Submit";
    }
  });

  return { el: node };
}
