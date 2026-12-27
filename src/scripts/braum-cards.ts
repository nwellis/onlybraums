const MAX_TILT = 7; // degrees

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Turns the card, hides the other side from the keyboard and screen readers,
// and moves the focus to the button on the visible side.
function setUpFlip(card: HTMLElement) {
  const front = card.querySelector<HTMLElement>("[data-front]");
  const back = card.querySelector<HTMLElement>("[data-back]");
  if (!front || !back) return;

  const show = (stats: boolean) => {
    card.classList.toggle("is-flipped", stats);
    front.inert = stats;
    back.inert = !stats;
  };

  show(false);
  for (const side of [front, back]) {
    const other = side === front ? back : front;
    side.querySelector("[data-flip]")?.addEventListener("click", () => {
      show(other === back);
      other.querySelector<HTMLElement>("[data-flip]")?.focus({ preventScroll: true });
    });
  }
}

// Writes the pointer position into CSS variables. braum-card.css does the rest.
function setUpTilt(card: HTMLElement) {
  let frame = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    card.classList.remove("is-tilted");
    card.style.removeProperty("--tilt-x");
    card.style.removeProperty("--tilt-y");
  };

  card.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || reducedMotion.matches) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const box = card.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
      card.classList.add("is-tilted");
      card.style.setProperty("--tilt-x", `${(0.5 - y) * 2 * MAX_TILT}deg`);
      card.style.setProperty("--tilt-y", `${(x - 0.5) * 2 * MAX_TILT}deg`);
      card.style.setProperty("--shine-x", `${x * 100}%`);
      card.style.setProperty("--shine-y", `${y * 100}%`);
    });
  });
  card.addEventListener("pointerleave", stop);
  card.addEventListener("pointercancel", stop);
}

// The effects run only while .is-on-screen is set.
const onScreen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    target.classList.toggle("is-on-screen", isIntersecting);
  }
});

for (const card of document.querySelectorAll<HTMLElement>("[data-braum-card]")) {
  setUpFlip(card);
  setUpTilt(card);
  onScreen.observe(card);
}
