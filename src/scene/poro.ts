import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Group,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { FurLayers, createFurMaterial, createFurTexture } from "./fur";
import { createHop, jump, moveHop } from "./hop";
import { createHairMaterial, createMustache, createStrands } from "./mustache";
import type { Random } from "./random";

const FLOOR = -2.6;
const MUSTACHE_SCALE = 0.19;
const SIDES = [-1, 1];

export interface PoroPlace {
  x: number;
  z: number;
  scale: number;
  /** Turns the poro to the side, in radians. */
  turn?: number;
}

function drawTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  return new CanvasTexture(canvas);
}

function createHornMaterial(random: Random) {
  const color = drawTexture(256, 1, (context) => {
    const gradient = context.createLinearGradient(0, 0, 256, 0);
    gradient.addColorStop(0, "#5d4030");
    gradient.addColorStop(0.45, "#a67d55");
    gradient.addColorStop(1, "#e6d2ad");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 1);
  });
  color.colorSpace = SRGBColorSpace;

  const ridges = drawTexture(256, 8, (context) => {
    for (let x = 0; x < 256; x++) {
      const light = 150 + 70 * Math.sin(x * 0.42) + random() * 30;
      context.fillStyle = `rgb(${light}, ${light}, ${light})`;
      context.fillRect(x, 0, 1, 8);
    }
  });

  return new MeshPhysicalMaterial({
    map: color,
    bumpMap: ridges,
    bumpScale: 2.2,
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
  });
}

function createHorn(side: number) {
  const LENGTH = 36;
  const AROUND = 14;
  const curve = new CatmullRomCurve3([
    new Vector3(0.42 * side, 0.6, 0.12),
    new Vector3(0.88 * side, 0.92, 0.12),
    new Vector3(1.14 * side, 0.68, 0.28),
    new Vector3(1.04 * side, 0.36, 0.46),
  ]);
  const horn = new TubeGeometry(curve, LENGTH, 0.145, AROUND);

  // Make the tube thin at the end.
  const positions = horn.getAttribute("position");
  const center = new Vector3();
  const point = new Vector3();
  for (let ring = 0; ring <= LENGTH; ring++) {
    curve.getPointAt(ring / LENGTH, center);
    const thickness = (1 - ring / LENGTH) ** 0.7 * 0.95 + 0.05;
    for (let corner = 0; corner <= AROUND; corner++) {
      const index = ring * (AROUND + 1) + corner;
      point.fromBufferAttribute(positions, index).sub(center).multiplyScalar(thickness).add(center);
      positions.setXYZ(index, point.x, point.y, point.z);
    }
  }
  horn.computeVertexNormals();
  return horn;
}

/** The shapes and materials that all poros share. */
export function createPoroParts(
  random: Random,
  furLayers: number,
  core: { geometry: BufferGeometry; material: MeshStandardMaterial },
) {
  return {
    core,
    ball: new SphereGeometry(1, 32, 24),
    fur: new FurLayers(furLayers),
    furTexture: createFurTexture(random),
    horns: SIDES.map(createHorn),
    horn: createHornMaterial(random),
    strands: createStrands(random, { count: 300, segments: 11, width: 0.034 }),
    hair: createHairMaterial(MUSTACHE_SCALE),
    eye: new MeshPhysicalMaterial({ color: "#120c14", roughness: 0.06, clearcoat: 1 }),
    glint: new MeshBasicMaterial({ color: "#fff" }),
    tongue: new MeshPhysicalMaterial({ color: "#f0668f", roughness: 0.35, clearcoat: 0.5 }),
    foot: new MeshPhysicalMaterial({ color: "#cfd8ea", roughness: 0.95 }),
    // Nobody sees this ball. It makes the shadow and receives the clicks.
    body: new MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  };
}

type PoroParts = ReturnType<typeof createPoroParts>;

export class Poro {
  readonly root = new Group();
  readonly body: Mesh;
  private readonly figure = new Group();
  private readonly eyes = new Group();
  private readonly tongue: Mesh;
  private readonly fur: ShaderMaterial;
  private readonly hop = createHop();
  private readonly bend = new Vector3();
  private floor = 0;
  private lastLook = 0;
  private nextHop: number;
  private orderedJump: { seconds: number; speed: number } | null = null;

  constructor(
    private readonly parts: PoroParts,
    private readonly phase: number,
    private readonly random: Random,
  ) {
    this.nextHop = 1 + random() * 4;
    this.root.add(this.figure);
    this.body = this.addBall(this.figure, parts.body, [0, -0.04, 0], [1.02, 0.94, 0.98]);
    this.body.castShadow = true;

    this.fur = createFurMaterial(parts.furTexture, phase * 1.7);
    const fur = new Mesh(parts.fur, this.fur);
    fur.frustumCulled = false;
    this.figure.add(fur, this.eyes);

    for (const geometry of parts.horns) {
      const horn = new Mesh(geometry, parts.horn);
      horn.castShadow = true;
      this.figure.add(horn);
    }
    for (const side of SIDES) {
      const x = 0.27 * side;
      this.addBall(this.eyes, parts.eye, [x, 0.17, 0.8], [0.135, 0.16, 0.1]);
      this.addBall(this.eyes, parts.glint, [x + 0.045, 0.235, 0.891], [0.034, 0.04, 0.02]);
      this.addBall(this.eyes, parts.glint, [x - 0.04, 0.12, 0.895], [0.016, 0.016, 0.016]);
      this.addBall(this.figure, parts.foot, [0.3 * side, -0.8, 0.3], [0.17, 0.12, 0.22]);
    }
    this.tongue = this.addBall(this.figure, parts.tongue, [0, -0.3, 0.86], [0.12, 0.17, 0.06]);

    const mustache = createMustache(
      parts.strands,
      parts.hair,
      parts.core.geometry,
      parts.core.material,
    ).group;
    mustache.scale.setScalar(MUSTACHE_SCALE);
    mustache.position.set(0, -0.09, 0.95);
    this.figure.add(mustache);
  }

  /** Puts a necktie below the mustache. The tongue stays in, to look serious. */
  wear(necktie: Group) {
    necktie.position.set(0, -0.31, 0.95);
    this.tongue.visible = false;
    this.figure.add(necktie);
  }

  private addBall(
    parent: Group,
    material: Material,
    position: [number, number, number],
    scale: [number, number, number],
  ) {
    const mesh = new Mesh(this.parts.ball, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  /** Puts the poro on the floor, or hides it when it has no place. */
  setPlace(place: PoroPlace | undefined) {
    this.root.visible = place !== undefined;
    if (!place) return;
    this.floor = FLOOR + 0.92 * place.scale;
    this.root.position.set(place.x, this.floor + this.hop.height, place.z);
    this.root.scale.setScalar(place.scale);
    this.root.rotation.y = place.turn ?? 0;
  }

  jump(speed: number, delay = 0) {
    if (delay > 0) this.orderedJump ??= { seconds: delay, speed };
    else jump(this.hop, speed);
  }

  update(seconds: number, time: number, look: Vector2) {
    this.nextHop -= seconds;
    if (this.nextHop < 0) {
      this.nextHop = 2.5 + this.random() * 5;
      this.jump(2.6 + this.random() * 1.5);
    }
    if (this.orderedJump && (this.orderedJump.seconds -= seconds) <= 0) {
      this.jump(this.orderedJump.speed);
      this.orderedJump = null;
    }

    // The fur follows the body a moment later.
    const turn = seconds > 0 ? (look.x - this.lastLook) / Math.max(seconds, 0.004) : 0;
    this.lastLook = look.x;
    this.bend.x += (-turn * 0.05 - this.bend.x) * Math.min(1, seconds * 8);
    this.bend.y += (-this.hop.speed * 0.07 - this.bend.y) * Math.min(1, seconds * 10);
    this.fur.uniforms.uBend.value.copy(this.bend).clampLength(0, 0.6);
    this.fur.uniforms.uTime.value = time + this.phase;

    moveHop(this.hop, seconds);
    const { squash } = this.hop;
    const breath = Math.sin(time * 3 + this.phase) * 0.018;
    this.root.position.y = this.floor + this.hop.height;
    this.figure.scale.set(1 + squash * 0.6, 1 - squash + breath, 1 + squash * 0.6);
    this.figure.rotation.set(
      -look.y * 0.18,
      look.x * 0.5 - this.root.position.x * 0.07,
      Math.sin(time * 1.7 + this.phase) * 0.04,
    );
    const blink = MathUtils.euclideanModulo(time + this.phase * 0.9 + 0.5, 4.2) < 0.12;
    this.eyes.scale.y = blink ? 0.15 : 1;
  }
}
