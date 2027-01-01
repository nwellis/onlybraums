// Replaces the still picture in the page header with the 3D scene, when the visitor and the device allow it.
import type { PoroScene } from "../scene";
import type { SceneName } from "../scene/scenes";
import { loadScene, readVisitor } from "../scene/support";

const hero = document.querySelector<HTMLElement>("[data-hero]");
const button = hero?.querySelector<HTMLButtonElement>("[data-pet]");
const combButton = hero?.querySelector<HTMLButtonElement>("[data-comb]");
const praise = hero?.querySelector<HTMLElement>("[data-praise]");

// Runs after the first paint, when the browser has time.
function afterFirstPaint(run: () => void) {
  requestAnimationFrame(() => {
    if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 2000 });
    else setTimeout(run, 200);
  });
}

async function start(hero: HTMLElement, button: HTMLButtonElement) {
  let scene: PoroScene | null = null;

  const showPraise = (magnificent: boolean) => {
    if (praise) praise.textContent = magnificent ? praise.dataset.praise! : "";
  };
  const showStillPicture = () => {
    button.hidden = true;
    if (combButton) combButton.hidden = true;
    showPraise(false);
    scene?.stop();
    scene = null;
  };

  scene = await loadScene(readVisitor(), async () => {
    const { createScene } = await import("../scene");
    const wide = matchMedia(hero.dataset.wide!);
    const name = hero.dataset.hero as SceneName;
    return createScene({
      name,
      host: hero,
      wide,
      onLost: showStillPicture,
      onMagnificent: showPraise,
    });
  });
  if (!scene) return;

  // The scene is ready and has its first frame, so it can cover the still picture.
  const { canvas } = scene;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "absolute inset-0 cursor-grab select-none";
  hero.querySelector("picture")!.after(canvas);
  button.addEventListener("click", () => scene?.petPoros());
  button.hidden = false;
  if (combButton && scene.combMustache) {
    combButton.addEventListener("click", () => scene?.combMustache?.());
    combButton.hidden = false;
  }
  scene.play();

  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (event) => {
    if (event.matches) showStillPicture();
  });
}

if (hero && button) afterFirstPaint(() => start(hero, button));
