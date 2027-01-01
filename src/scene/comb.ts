import { BoxGeometry, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, Shape, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const LENGTH = 1.15;
const TOOTH = 0.3;
const SPINE = 0.2;
const DEPTH = 0.07; // The ends of the teeth are this far below the top of the hair.
const LEAN = 0.6; // radians. The back of the comb is nearer to the camera than the teeth.

/** A bar with round ends, in the middle of x = 0. */
function createBar(length: number, height: number, depth: number, bevel: number) {
  const radius = height / 2;
  const end = length / 2 - radius;
  const shape = new Shape()
    .absarc(end, 0, radius, -Math.PI / 2, Math.PI / 2, false)
    .absarc(-end, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
  return new ExtrudeGeometry(shape, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  }).translate(0, 0, -depth / 2);
}

// A barber comb has wide teeth on one half and thin teeth on the other half.
function createTeeth() {
  const teeth: BoxGeometry[] = [];
  const end = LENGTH / 2 - 0.03;
  for (let x = -end; x < end; ) {
    const width = x < 0 ? 0.038 : 0.02;
    teeth.push(new BoxGeometry(width, TOOTH, 0.035).translate(x + width / 2, TOOTH / 2, 0));
    x += width * 1.9;
  }
  const merged = mergeGeometries(teeth);
  for (const tooth of teeth) tooth.dispose();
  return merged;
}

/** The comb. Its teeth end at 0, 0, 0. */
export class Comb {
  readonly group = new Group();
  private angle = 0;
  private goal = 0;

  constructor() {
    const cream = new MeshPhysicalMaterial({ color: "#ffe9c9", roughness: 0.3, clearcoat: 0.8 });
    const magenta = new MeshPhysicalMaterial({ color: "#b441a8", roughness: 0.3, clearcoat: 0.8 });
    const spine = new Mesh(createBar(LENGTH, SPINE, 0.05, 0.02), cream);
    const stripe = new Mesh(createBar(LENGTH * 0.8, 0.045, 0.1, 0.008), magenta);
    spine.position.y = stripe.position.y = TOOTH + SPINE / 2;
    this.group.add(new Mesh(createTeeth(), cream), spine, stripe);
    this.group.rotation.order = "ZXY"; // First lean, then turn.
    this.hide();
  }

  /** Puts the comb on this point of the top of the hair. */
  show(at: Vector3) {
    const { group } = this;
    group.position.copy(at);
    group.position.z -= DEPTH;
    group.visible = true;
  }

  /** The next time, the comb starts with its teeth down. */
  hide() {
    this.group.visible = false;
    this.angle = this.goal = 0;
  }

  /** The back of the comb goes first and the teeth follow. */
  turn(x: number, y: number) {
    if (Math.hypot(x, y) > 0.01) this.goal = Math.atan2(-x, y);
  }

  update(seconds: number) {
    const turn = this.goal - this.angle;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.angle += shortest * (1 - Math.exp(-14 * seconds));
    this.group.rotation.set(LEAN, 0, this.angle);
  }
}
