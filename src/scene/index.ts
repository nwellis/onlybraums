import {
  ACESFilmicToneMapping,
  Group,
  Material,
  Matrix4,
  Mesh,
  PCFShadowMap,
  Raycaster,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { Comb } from "./comb";
import { Hearts } from "./hearts";
import {
  createCombField,
  createCombTexture,
  createCore,
  createCoreMaterial,
  createHairMaterial,
  createMustache,
  createStrands,
  frontAt,
  topOfHair,
} from "./mustache";
import { createNecktie } from "./necktie";
import { Poro, createPoroParts } from "./poro";
import { LEVELS, Quality } from "./quality";
import { createRandom } from "./random";
import { SCENES, type SceneName, type SceneSetup } from "./scenes";
import { createStage } from "./stage";

const LONGEST_STEP = 0.04; // seconds
const MUSTACHE_HEIGHT = 0.75;
const DRAG_START = 6; // CSS pixels. A shorter move is a click.
const CHEER_TIME = 3; // seconds
// The comb button: one pass for each side, with a short move through the air between them.
const COMB_TIME = 2; // seconds
const SIDE_TIME = 0.9; // seconds

export interface SceneOptions {
  /** The poros, the neckties and the mustache: see scenes.ts. */
  name: SceneName;
  /** The canvas goes into this element and fills it. */
  host: HTMLElement;
  /** The same media query as in SceneHeader.astro. */
  wide: MediaQueryList;
  /** Runs when the browser takes the graphics context away. */
  onLost: () => void;
  /** Runs with true when the full mustache is neat, and with false when the celebration ends. */
  onMagnificent?: (magnificent: boolean) => void;
  /** A fixed value for the still picture. Without it, the quality level sets the value. */
  pixelRatio?: number;
}

export type PoroScene = Awaited<ReturnType<typeof createScene>>;

// Lets the browser handle clicks and scrolling between two slow steps.
const rest = () => new Promise((done) => setTimeout(done));

/** Builds the scene and draws the first frame. The scene does not move before play(). */
export async function createScene({ name, host, wide, onLost, onMagnificent, pixelRatio }: SceneOptions) {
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
    const field = createCombField();
    const combTexture = createCombTexture(field);
    const comb = new Comb();
    if (setup.mustache) {
      const strands = createStrands(random, { count: 3600, segments: 22, width: 0.0085 });
      const hair = createHairMaterial(1, { texture: combTexture.texture, area: field.area });
      const mustache = createMustache(strands, hair, coreGeometry, coreMaterial);
      mustacheHolder.add(mustache.group, comb.group);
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
    const tilt = new Vector2(); // The same as look, but it waits during a stroke.
    let time = 0;
    let spin = 0;
    let spinSpeed = 0;

    const shownPoros = () => poros.filter((poro) => poro.root.visible);

    function update(seconds: number) {
      time += seconds;
      look.lerp(pointer, 1 - Math.exp(-6 * seconds));

      if (!stroke && autoTime === null) tilt.lerp(pointer, 1 - Math.exp(-6 * seconds));

      spinSpeed += (-60 * spin - 5 * spinSpeed) * seconds;
      spin += spinSpeed * seconds;
      mustacheHolder.rotation.set(-tilt.y * 0.3, tilt.x * 0.55, spin * 0.16);
      mustacheHolder.position.y = MUSTACHE_HEIGHT + Math.sin(time * 1.4) * 0.07;
      mustacheHolder.scale.set(1 + spin * 0.05, 1 - spin * 0.07, 1);

      if (mustacheCore) updateComb(mustacheCore, seconds);

      for (const poro of poros) poro.update(seconds, time, look);
      hearts.update(seconds);
    }

    // ---- the comb, in the local space of the mustache
    const raycaster = new Raycaster();
    const toLocal = new Matrix4();
    let hover: Vector2 | null = null; // the pointer, when it can show the comb
    let press: { id: number; x: number; y: number; at: Vector2; onHair: boolean } | null = null;
    let dragged = false;
    let stroke: Vector3 | null = null; // the last point of the stroke
    let autoTime: number | null = null;
    let autoPoint: Vector3 | null = null;
    let cheerWaits = false;
    let cheerTime = 0;

    /** The point on the core below the pointer. Next to the core, it is on a plane at this depth. */
    function findPoint(core: Mesh, at: Vector2, depth?: number) {
      raycaster.setFromCamera(at, camera);
      const [hit] = raycaster.intersectObject(core, false);
      if (hit) return core.worldToLocal(hit.point);
      return depth === undefined ? null : findOnPlane(core, depth);
    }
    function findOnPlane(core: Mesh, depth: number) {
      const ray = raycaster.ray.clone().applyMatrix4(toLocal.copy(core.matrixWorld).invert());
      return ray.at((depth - ray.origin.z) / ray.direction.z, new Vector3());
    }

    function combTo(from: Vector3, to: Vector3) {
      field.stroke(from, to);
      comb.turn(to.x - from.x, to.y - from.y);
    }
    function continueStroke(core: Mesh, at: Vector2) {
      if (!stroke) return;
      const next = findPoint(core, at, stroke.z)!;
      combTo(stroke, next);
      stroke = next;
    }

    function autoComb(seconds: number) {
      autoTime = Math.min(autoTime! + seconds, COMB_TIME);
      const next = autoTime - (COMB_TIME - SIDE_TIME);
      if (autoTime <= SIDE_TIME || next >= 0) {
        const point = next < 0 ? frontAt(-1, autoTime / SIDE_TIME) : frontAt(1, next / SIDE_TIME);
        if (autoPoint) combTo(autoPoint, point);
        autoPoint = point;
        comb.show(point);
      } else {
        const way = (autoTime - SIDE_TIME) / (COMB_TIME - 2 * SIDE_TIME);
        const point = frontAt(-1, 1).lerp(frontAt(1, 0), way);
        point.z += Math.sin(way * Math.PI) * 0.6;
        autoPoint = null;
        comb.show(point);
      }
      if (autoTime === COMB_TIME) autoTime = autoPoint = null;
    }

    function updateComb(core: Mesh, seconds: number) {
      mustacheHolder.updateMatrixWorld();
      if (autoTime !== null) autoComb(seconds);
      else {
        if (stroke) continueStroke(core, pointer);
        const point = stroke ?? (hover && findPoint(core, hover));
        if (point) comb.show(findOnPlane(core, topOfHair(point.x, point.y)));
        else comb.hide();
      }
      comb.update(seconds);

      if (field.awake) {
        if (field.step(seconds)) cheerWaits = true;
        combTexture.update();
      }
      // The comb button finishes its two passes first.
      if (cheerWaits && autoTime === null) {
        cheerWaits = false;
        cheerTime = CHEER_TIME;
        cheer(16, 20);
        onMagnificent?.(true);
      }
      if (cheerTime > 0 && (cheerTime -= seconds) <= 0) {
        field.reset();
        onMagnificent?.(false);
      }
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

    const cheer = (speed: number, count: number) => {
      spinSpeed += speed;
      shownPoros().forEach((poro, i) => poro.jump(5, i * 0.07));
      hearts.add(new Vector3(0, 1, 1), count);
    };
    const combMustache = () => {
      if (autoTime !== null || field.magnificent) return;
      stroke = null;
      autoTime = 0;
    };

    const readPointer = (event: MouseEvent) => {
      const box = host.getBoundingClientRect();
      return new Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      );
    };
    const findTarget = (at: Vector2) => {
      raycaster.setFromCamera(at, camera);
      const targets = shownPoros().map((poro) => poro.body);
      if (mustacheCore) targets.push(mustacheCore);
      return raycaster.intersectObjects(targets, false)[0];
    };

    const onDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      dragged = false;
      const at = readPointer(event);
      // Only the canvas starts a stroke, not the title or a button above it.
      const onHair =
        event.target === canvas && mustacheCore !== null && findTarget(at)?.object === mustacheCore;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, at, onHair };
      if (onHair) canvas.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      pointer.copy(readPointer(event));
      hover = event.pointerType !== "touch" && event.target === canvas ? pointer : null;
      if (press && !event.buttons) endPress(); // The button went up in a different window.
      if (!press || dragged) return;
      const x = Math.abs(event.clientX - press.x);
      const y = Math.abs(event.clientY - press.y);
      if (Math.hypot(x, y) < DRAG_START) return;
      dragged = true;
      // A vertical move of a finger is a scroll.
      if (event.pointerType === "touch" && y > x) return;
      if (press.onHair && autoTime === null) stroke = findPoint(mustacheCore!, press.at, 0);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== press?.id) return;
      if (mustacheCore) continueStroke(mustacheCore, readPointer(event)); // after the last frame
      endPress();
    };
    const onCancel = (event: PointerEvent) => {
      if (event.pointerId === press?.id) endPress();
    };
    const endPress = () => {
      press = stroke = null;
    };
    const onLeave = () => {
      pointer.set(0, 0);
      hover = null;
    };
    // A click, not a pointerdown: the start of a scroll on a phone must not count.
    const onClick = (event: MouseEvent) => {
      if (dragged) return;
      if (event.target instanceof Element && event.target.closest("button, a")) return;
      const hit = findTarget(readPointer(event));
      if (!hit) return;
      if (hit.object === mustacheCore) {
        cheer(9, 12);
      } else {
        shownPoros().find((poro) => poro.body === hit.object)?.jump(7);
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
      /** Combs the full mustache. It is null when the scene has no mustache. */
      combMustache: mustacheCore && combMustache,

      play() {
        started = true;
        host.addEventListener("pointerdown", onDown);
        host.addEventListener("pointermove", onMove);
        host.addEventListener("pointerup", onUp);
        host.addEventListener("pointercancel", onCancel);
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
        host.removeEventListener("pointerdown", onDown);
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerup", onUp);
        host.removeEventListener("pointercancel", onCancel);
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
        combTexture.texture.dispose();
        hearts.dispose();
        stage.dispose();
        freeRenderer();
      },
    };
  }
}
