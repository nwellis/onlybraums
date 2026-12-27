import {
  ACESFilmicToneMapping,
  Group,
  Material,
  Mesh,
  PCFShadowMap,
  Raycaster,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { Hearts } from "./hearts";
import {
  createCore,
  createCoreMaterial,
  createHairMaterial,
  createMustache,
  createStrands,
} from "./mustache";
import { createNecktie } from "./necktie";
import { Poro, createPoroParts } from "./poro";
import { LEVELS, Quality } from "./quality";
import { createRandom } from "./random";
import { SCENES, type SceneName, type SceneSetup } from "./scenes";
import { createStage } from "./stage";

const LONGEST_STEP = 0.04; // seconds
const MUSTACHE_HEIGHT = 0.75;

export interface SceneOptions {
  /** The poros, the neckties and the mustache: see scenes.ts. */
  name: SceneName;
  /** The canvas goes into this element and fills it. */
  host: HTMLElement;
  /** The same media query as in SceneHeader.astro. */
  wide: MediaQueryList;
  /** Runs when the browser takes the graphics context away. */
  onLost: () => void;
  /** A fixed value for the still picture. Without it, the quality level sets the value. */
  pixelRatio?: number;
}

export type PoroScene = Awaited<ReturnType<typeof createScene>>;

// Lets the browser handle clicks and scrolling between two slow steps.
const rest = () => new Promise((done) => setTimeout(done));

/** Builds the scene and draws the first frame. The scene does not move before play(). */
export async function createScene({ name, host, wide, onLost, pixelRatio }: SceneOptions) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  try {
    return await buildScene();
  } catch (error) {
    canvas.remove();
    freeRenderer();
    throw error;
  }

  function freeRenderer() {
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }

  async function buildScene() {
    const setup: SceneSetup = SCENES[name];
    let shaderFailed = false;
    renderer.debug.onShaderError = () => (shaderFailed = true);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;

    const random = createRandom(7);
    const quality = new Quality();
    const stage = createStage(renderer);
    const { scene, camera } = stage;
    await rest();

    const coreGeometry = createCore();
    const coreMaterial = createCoreMaterial();
    const mustacheHolder = new Group();
    let mustacheCore: Mesh | null = null;
    if (setup.mustache) {
      const strands = createStrands(random, { count: 3600, segments: 22, width: 0.0085 });
      const mustache = createMustache(strands, createHairMaterial(1), coreGeometry, coreMaterial);
      mustacheHolder.add(mustache.group);
      mustacheCore = mustache.core;
    }
    await rest();

    const core = { geometry: coreGeometry, material: coreMaterial };
    const parts = createPoroParts(random, LEVELS[0].furLayers, core);
    const poros = setup.wide.places.map((_, i) => new Poro(parts, i, random));
    if (setup.neckties) poros.forEach((poro, i) => poro.wear(createNecktie(i)));
    const hearts = new Hearts(random);
    scene.add(mustacheHolder, hearts.group, ...poros.map((poro) => poro.root));
    await rest();

    const pointer = new Vector2();
    const look = new Vector2();
    let time = 0;
    let spin = 0;
    let spinSpeed = 0;

    const shownPoros = () => poros.filter((poro) => poro.root.visible);

    function update(seconds: number) {
      time += seconds;
      look.lerp(pointer, 1 - Math.exp(-6 * seconds));

      spinSpeed += (-60 * spin - 5 * spinSpeed) * seconds;
      spin += spinSpeed * seconds;
      mustacheHolder.rotation.set(-look.y * 0.3, look.x * 0.55, spin * 0.16);
      mustacheHolder.position.y = MUSTACHE_HEIGHT + Math.sin(time * 1.4) * 0.07;
      mustacheHolder.scale.set(1 + spin * 0.05, 1 - spin * 0.07, 1);

      for (const poro of poros) poro.update(seconds, time, look);
      hearts.update(seconds);
    }

    const draw = () => renderer.render(scene, camera);

    function resize() {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const layout = wide.matches ? setup.wide : setup.phone;
      poros.forEach((poro, i) => poro.setPlace(layout.places[i]));
      stage.resize(width, height, layout);
      renderer.setPixelRatio(
        pixelRatio ?? Math.min(devicePixelRatio, quality.level.pixelRatio),
      );
      renderer.setSize(width, height);
      parts.fur.setCount(quality.level.furLayers);
    }

    // A new size clears the canvas, so draw again before the browser shows it.
    const resizeAndDraw = () => {
      resize();
      draw();
    };

    // ---- actions
    const petPoros = () => {
      shownPoros().forEach((poro, i) => {
        poro.jump(5, i * 0.07);
        hearts.add(poro.root.position.clone().add(new Vector3(0, 0.4, 1)), 3);
      });
    };

    const raycaster = new Raycaster();
    const readPointer = (event: MouseEvent) => {
      const box = host.getBoundingClientRect();
      return new Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      );
    };
    const onMove = (event: PointerEvent) => pointer.copy(readPointer(event));
    const onLeave = () => pointer.set(0, 0);
    // A click, not a pointerdown: the start of a scroll on a phone must not count.
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("button, a")) return;
      raycaster.setFromCamera(readPointer(event), camera);
      const shown = shownPoros();
      const targets = shown.map((poro) => poro.body);
      if (mustacheCore) targets.push(mustacheCore);
      const [hit] = raycaster.intersectObjects(targets, false);
      if (!hit) return;
      if (hit.object === mustacheCore) {
        spinSpeed += 9;
        shown.forEach((poro, i) => poro.jump(5, i * 0.07));
        hearts.add(new Vector3(0, 1, 1), 12);
      } else {
        shown.find((poro) => poro.body === hit.object)?.jump(7);
        hearts.add(hit.point, 6);
      }
    };

    // ---- start, pause and stop
    let onScreen = true;
    let started = false;
    let lastFrame: number | null = null;

    function onFrame(now: number) {
      const seconds = lastFrame === null ? 0 : (now - lastFrame) / 1000;
      lastFrame = now;
      if (quality.addFrame(seconds)) resize(); // The frame below draws the new size.
      update(Math.min(seconds, LONGEST_STEP));
      draw();
    }
    function runOrPause() {
      const run = started && onScreen && !document.hidden;
      if (!run) lastFrame = null;
      renderer.setAnimationLoop(run ? onFrame : null);
    }

    const sizeObserver = new ResizeObserver(resizeAndDraw);
    const screenObserver = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      runOrPause();
    });

    update(0);
    resize();
    await renderer.compileAsync(scene, camera);
    draw();
    if (shaderFailed) throw new Error("A shader did not compile");
    if (renderer.getContext().isContextLost()) throw new Error("The graphics context is lost");

    canvas.addEventListener("webglcontextlost", onLost);

    return {
      canvas,
      draw,
      petPoros,

      play() {
        started = true;
        host.addEventListener("pointermove", onMove);
        host.addEventListener("pointerleave", onLeave);
        host.addEventListener("click", onClick);
        document.addEventListener("visibilitychange", runOrPause);
        sizeObserver.observe(host);
        screenObserver.observe(host);
        runOrPause();
      },

      /** Stops the scene, removes the canvas and frees the memory. */
      stop() {
        started = false;
        runOrPause();
        sizeObserver.disconnect();
        screenObserver.disconnect();
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        host.removeEventListener("click", onClick);
        document.removeEventListener("visibilitychange", runOrPause);
        canvas.removeEventListener("webglcontextlost", onLost);
        canvas.remove();

        scene.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          object.geometry.dispose();
          for (const material of [object.material].flat() as Material[]) {
            for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
            material.dispose();
          }
        });
        parts.furTexture.dispose();
        hearts.dispose();
        stage.dispose();
        freeRenderer();
      },
    };
  }
}
