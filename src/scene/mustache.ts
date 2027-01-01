import {
  BufferGeometry,
  CatmullRomCurve3,
  DataTexture,
  DataUtils,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";
import { type Area, COLUMNS, CombField, ROWS } from "./comb-field";
import type { Random } from "./random";
import { SHADING_END, SHADING_HEAD, lightUniforms } from "./shading";

// The mustache is a tube along a curve, with a dark core and thousands of strands. Only the right
// half has a shape here. The left half is its mirror image.

const SIDES = [-1, 1];
const STEPS = 240;

interface Slice {
  center: Vector3;
  /** Points to the upper edge of the mustache. */
  up: Vector3;
  radius: number;
}

const sliceRadius = (t: number) => {
  const swell = Math.sin(Math.PI * Math.min(t * 0.95 + 0.05, 1) ** 0.62) ** 1.1;
  return 0.012 + 0.545 * swell * (1 - t * 0.42) * (1 - t ** 3.2) ** 0.85;
};

function makeSlices(): Slice[] {
  const curve = new CatmullRomCurve3([
    new Vector3(-0.1, 0.06, 0.1),
    new Vector3(0.5, 0.24, 0.16),
    new Vector3(1.2, 0.02, 0.1),
    new Vector3(1.85, -0.3, 0),
    new Vector3(2.5, -0.16, -0.1),
    new Vector3(2.88, 0.34, -0.16),
    new Vector3(2.72, 0.8, -0.16),
    new Vector3(2.34, 0.78, -0.12),
  ]);
  let centers = Array.from({ length: STEPS + 1 }, (_, i) => curve.getPoint(i / STEPS));

  // Smooth the bends, so that the strands do not cross.
  for (let pass = 0; pass < 3; pass++) {
    centers = centers.map((center, i) =>
      i < 12 || i > STEPS - 12
        ? center
        : center
            .clone()
            .multiplyScalar(2)
            .add(centers[i - 12])
            .add(centers[i + 12])
            .multiplyScalar(0.25),
    );
  }

  return centers.map((center, i) => {
    const before = centers[Math.max(0, i - 2)];
    const after = centers[Math.min(STEPS, i + 2)];
    return {
      center,
      up: new Vector3(before.y - after.y, after.x - before.x, 0).normalize(),
      radius: sliceRadius(i / STEPS),
    };
  });
}

const slices = makeSlices();
const sliceAt = (t: number) => slices[Math.max(0, Math.min(STEPS, Math.round(t * STEPS)))];

/** The middle of the hair at the front. */
export function frontAt(side: number, t: number) {
  const { center, radius } = sliceAt(t);
  return new Vector3(center.x * side, center.y, center.z + radius * 0.82);
}

// The nearest slice to a point, and the distance from the outline. Inside, the distance is below 0.
function findSlice(x: number, y: number) {
  let nearest = slices[0];
  let outside = Infinity;
  for (const slice of slices) {
    const distance = Math.hypot(Math.abs(x) - slice.center.x, y - slice.center.y) - slice.radius;
    if (distance < outside) [nearest, outside] = [slice, distance];
  }
  return { nearest, outside };
}

/** The highest z of the hair near this point. */
export function topOfHair(x: number, y: number) {
  const { center, radius } = findSlice(x, y).nearest;
  return center.z + radius * 0.82;
}

/** The comb grid covers the mustache and the loose strands around it. */
export function createCombField() {
  const LOOSE = 0.12;
  const right = Math.max(...slices.map(({ center, radius }) => center.x + radius)) + LOOSE;
  const bottom = Math.min(...slices.map(({ center, radius }) => center.y - radius)) - LOOSE;
  const top = Math.max(...slices.map(({ center, radius }) => center.y + radius)) + LOOSE;
  return new CombField({ left: -right, right, bottom, top }, (x, y) => findSlice(x, y).outside < 0);
}

/** Red and green: the bend. Blue: the neatness. Alpha: the distance from the outline. */
export function createCombTexture(field: CombField) {
  // WebGL2 always filters half floats. Full floats need an extension.
  const data = new Uint16Array(COLUMNS * ROWS * 4);
  for (let i = 0; i < COLUMNS * ROWS; i++) {
    const { x, y } = field.center(i);
    data[i * 4 + 3] = DataUtils.toHalfFloat(findSlice(x, y).outside);
  }
  const texture = new DataTexture(data, COLUMNS, ROWS, undefined, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  return {
    texture,
    update() {
      for (let i = 0; i < COLUMNS * ROWS; i++) {
        data[i * 4] = DataUtils.toHalfFloat(field.bendX[i]);
        data[i * 4 + 1] = DataUtils.toHalfFloat(field.bendY[i]);
        data[i * 4 + 2] = DataUtils.toHalfFloat(field.neat[i]);
      }
      texture.needsUpdate = true;
    },
  };
}

export interface StrandOptions {
  /** The number of strands on each side. */
  count: number;
  segments: number;
  width: number;
}

/** Each strand is a thin ribbon. The vertex shader turns it to the camera. */
export function createStrands(random: Random, { count, segments, width }: StrandOptions) {
  const positions: number[] = [];
  const directions: number[] = [];
  const normals: number[] = [];
  const details: number[] = []; // offset from the middle, place along the strand, color, depth
  const indices: number[] = [];

  // Strands bend to the nearest tuft, as real hair does.
  const tufts = Array.from({ length: 64 }, () => {
    const radius = Math.sqrt(random());
    const angle = random() * Math.PI * 2;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });

  const addStrand = (side: number) => {
    const depth = random() ** 0.33;
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * depth;
    const y = Math.sin(angle) * depth;
    const distance = (tuft: { x: number; y: number }) => (tuft.x - x) ** 2 + (tuft.y - y) ** 2;
    const tuft = tufts.reduce((best, next) => (distance(next) < distance(best) ? next : best));

    const start = random() * 0.6 * random();
    const end = Math.min(1 - random() * random() * 0.12, start + 0.4 + random() * 0.6);
    const waveSize = random() < 0.04 ? 0.1 : 0.018;
    const waveStart = random() * Math.PI * 2;
    const waveSpeed = 4 + random() * 7;
    const color = random();

    const points: Vector3[] = [];
    const outward: Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const along = i / segments;
      const { center, up, radius } = sliceAt(start + (end - start) * along);
      const pull = 0.62 * along;
      const across = x + (tuft.x - x) * pull;
      const front = y + (tuft.y - y) * pull;
      const wave = Math.sin(waveStart + along * waveSpeed) * waveSize * along;
      const lift = 1 + (random() - 0.5) * 0.004;
      points.push(
        center
          .clone()
          .addScaledVector(up, across * radius * lift + wave)
          .add(new Vector3(0, 0, front * radius * 0.82 * lift + wave * 0.6)),
      );
      outward.push(new Vector3(up.x * across, up.y * across, front).normalize());
    }

    const first = positions.length / 3;
    points.forEach((point, i) => {
      const before = points[Math.max(i - 1, 0)];
      const after = points[Math.min(i + 1, segments)];
      for (const edge of [-1, 1]) {
        positions.push(point.x * side, point.y, point.z);
        directions.push((after.x - before.x) * side, after.y - before.y, after.z - before.z);
        normals.push(outward[i].x * side, outward[i].y, outward[i].z);
        details.push(edge * width * (0.65 + color * 0.7), i / segments, color, depth);
      }
      if (i < segments) {
        const at = first + i * 2;
        indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      }
    });
  };

  for (const side of SIDES) for (let i = 0; i < count; i++) addStrand(side);

  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("aDirection", new Float32BufferAttribute(directions, 3))
    .setAttribute("normal", new Float32BufferAttribute(normals, 3))
    .setAttribute("aDetail", new Float32BufferAttribute(details, 4))
    .setIndex(indices);
}

/** The dark body behind the strands. It also makes the shadow and receives the clicks. */
export function createCore() {
  const RINGS = 60;
  const CORNERS = 20;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (const side of SIDES) {
    const first = positions.length / 3;
    for (let ring = 0; ring <= RINGS; ring++) {
      const { center, up, radius } = sliceAt(ring / RINGS);
      for (let corner = 0; corner <= CORNERS; corner++) {
        const angle = (corner / CORNERS) * Math.PI * 2;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        positions.push(
          (center.x + up.x * x * radius * 0.86) * side,
          center.y + up.y * x * radius * 0.86,
          center.z + y * radius * 0.7,
        );
        normals.push(up.x * x * side, up.y * x, y);
        if (ring < RINGS && corner < CORNERS) {
          const at = first + ring * (CORNERS + 1) + corner;
          const next = at + CORNERS + 1;
          // The mirror image needs the opposite order, so that its front stays in front.
          if (side > 0) indices.push(at, next, at + 1, at + 1, next, next + 1);
          else indices.push(at, at + 1, next, at + 1, next + 1, next);
        }
      }
    }
  }

  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("normal", new Float32BufferAttribute(normals, 3))
    .setIndex(indices);
}

export const createCoreMaterial = () =>
  new MeshStandardMaterial({ color: "#1c0d07", roughness: 0.9, envMapIntensity: 0.3 });

/** With a comb texture and the area of its grid, the hair can bend. */
export const createHairMaterial = (scale: number, comb?: { texture: DataTexture; area: Area }) =>
  new ShaderMaterial({
    side: DoubleSide,
    defines: comb ? { COMB: "" } : {},
    uniforms: {
      ...lightUniforms(),
      uScale: { value: scale },
      ...(comb && {
        uComb: { value: comb.texture },
        uCombArea: {
          value: new Vector4(comb.area.left, comb.area.bottom, comb.area.right, comb.area.top),
        },
      }),
    },
    vertexShader: /* glsl */ `
attribute vec3 aDirection;
attribute vec4 aDetail;
uniform float uScale;
varying vec3 vWorld, vStrand, vNormal, vDetail;
varying float vEdge;

#ifdef COMB
uniform sampler2D uComb;
uniform vec4 uCombArea; // left, bottom, right, top
varying float vNeat;

vec4 readComb(vec3 rest) {
  return texture(uComb, (rest.xy - uCombArea.xy) / (uCombArea.zw - uCombArea.xy));
}

// The roots stay in place and the tips move most.
vec3 bendHair(vec3 rest, vec4 comb, float along) {
  vec2 bend = comb.xy * along * (1.6 - .6 * along);
  // Neat hair stays inside the outline. The slope of the distance points to the outside.
  vec2 cell = (uCombArea.zw - uCombArea.xy) / vec2(textureSize(uComb, 0));
  vec2 slope = vec2(
    readComb(rest + vec3(cell.x, 0., 0.)).w - comb.w,
    readComb(rest + vec3(0., cell.y, 0.)).w - comb.w) / cell;
  vec2 pull = slope * max(comb.w + .02, 0.) * comb.z * min(along * 8., 1.);
  // Hair that moves to the middle goes over the other hair, not into the core.
  float rise = max(-dot(bend, normal.xy), 0.) * smoothstep(-.3, .1, normal.z);
  return rest + vec3(bend - pull, rise);
}
#endif

void main() {
  vec3 place = position, direction = aDirection;
#ifdef COMB
  vec4 comb = readComb(position);
  vNeat = comb.z;
  if (comb.x != 0. || comb.y != 0. || comb.z != 0.) {
    place = bendHair(position, comb, aDetail.y);
    vec3 next = position + aDirection * .5;
    direction = 2. * (bendHair(next, readComb(next), aDetail.y) - place);
  }
#endif
  vec4 world = modelMatrix * vec4(place, 1.);
  vStrand = normalize(mat3(modelMatrix) * direction);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec3 view = normalize(cameraPosition - world.xyz);
  vec3 sideways = normalize(cross(vStrand, view) + 1e-5);
  float taper = smoothstep(0., .08, aDetail.y) * (1. - pow(aDetail.y, 3.) * .92);
  world.xyz += sideways * aDetail.x * uScale * taper;
  vEdge = sign(aDetail.x);
  vDetail = aDetail.yzw;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
${SHADING_HEAD}
varying vec3 vStrand, vNormal, vDetail;
varying float vEdge;
#ifdef COMB
varying float vNeat;
#endif

void main() {
  float neat = 0.;
#ifdef COMB
  neat = vNeat;
#endif
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 strand = normalize(vStrand);
  vec3 normal = normalize(vNormal);
  float along = vDetail.x, tint = vDetail.y, depth = vDetail.z;
  vec3 strand1 = normalize(strand + normal * (-.16 + (tint - .5) * .22 * (1. - neat * .75)));
  vec3 strand2 = normalize(strand + normal * (.14 + (tint - .5) * .3 * (1. - neat * .75)));

  vec3 base = mix(vec3(.018, .008, .0045), vec3(.075, .032, .015), tint * tint * .8 + along * .25);
  float volume = smoothstep(-.55, .9, dot(normal, uKey));
  float light = sqrt(max(1. - pow(dot(strand, uKey), 2.), 0.));
  float hidden = mix(.22, 1., smoothstep(.45, 1., depth)) * mix(.72, 1., smoothstep(-.9, .5, normal.y));

  vec3 color = base * (.42 + 2.5 * volume * light);
  color += vec3(1., .86, .72) * strandShine(strand1, uKey, view, 150.) * .20 * volume * (1. + neat * 1.2);
  color += vec3(.62, .27, .11) * strandShine(strand2, uKey, view, 34.) * .30 * volume * (.5 + tint) * (1. + neat * .7);
  float outline = pow(1. - max(dot(normal, view), 0.), 2.);
  color += vec3(.75, .24, .62) * strandShine(strand2, uRim, view, 26.) * outline * .32;
  color *= hidden * (1. - .18 * abs(vEdge));
  gl_FragColor = vec4(color, 1.);
  ${SHADING_END}
}`,
  });

export interface Mustache {
  group: Group;
  core: Mesh;
}

export function createMustache(
  strands: BufferGeometry,
  hair: ShaderMaterial,
  coreGeometry: BufferGeometry,
  coreMaterial: MeshStandardMaterial,
): Mustache {
  const core = new Mesh(coreGeometry, coreMaterial);
  core.castShadow = true;
  const hairs = new Mesh(strands, hair);
  hairs.frustumCulled = false;
  const group = new Group();
  group.add(core, hairs);
  return { group, core };
}
