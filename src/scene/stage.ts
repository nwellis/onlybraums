import {
  CanvasTexture,
  DirectionalLight,
  Mesh,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Layout } from "./scenes";
import { KEY_LIGHT, RIM_LIGHT } from "./shading";

// The texture is two glows wide, so the outside is one plain color.
function createBackground() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d")!;
  const glow = context.createRadialGradient(512, 282, 0, 512, 282, 384);
  glow.addColorStop(0, "#fff3fa");
  glow.addColorStop(0.6, "#f4d3ea");
  glow.addColorStop(1, "#e6b3db");
  context.fillStyle = glow;
  context.fillRect(0, 0, 1024, 512);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The background, the lights, the floor and the camera. */
export function createStage(renderer: WebGLRenderer) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 60);
  const background = createBackground();
  scene.background = background;

  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;

  const key = new DirectionalLight("#fff1e0", 2.6);
  key.position.copy(KEY_LIGHT);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 7, bottom: -5 });
  key.shadow.radius = 6;
  key.shadow.bias = -0.0008;
  const rim = new DirectionalLight("#ff7bea", 3);
  rim.position.copy(RIM_LIGHT);

  const floor = new Mesh(
    new PlaneGeometry(60, 30),
    new ShadowMaterial({ color: "#7a3f73", opacity: 0.24 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.6;
  floor.receiveShadow = true;
  scene.add(key, rim, floor);

  return {
    scene,
    camera,
    resize(width: number, height: number, layout: Layout) {
      camera.aspect = width / height;
      camera.position.set(0, 0.35 - layout.drop, layout.cameraZ);
      camera.lookAt(0, 0.05 - layout.drop, 0);
      camera.updateProjectionMatrix();
      background.repeat.x = camera.aspect / (2 * layout.glow);
      background.offset.x = 0.5 - background.repeat.x / 2;
    },
    dispose() {
      background.dispose();
      environment.dispose();
      key.dispose();
    },
  };
}
