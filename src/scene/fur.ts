import {
  CustomBlending,
  DataTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  OneFactor,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  ZeroFactor,
} from "three";
import type { Random } from "./random";
import { SHADING_END, SHADING_HEAD, lightUniforms } from "./shading";

// The fur is a stack of thin layers around the body. Each layer shows only the strands that are
// longer than its height. The strand pattern is drawn once into a texture that repeats.

const SIZE = 1024;
const STRANDS = 42; // in each direction
const TUFTS = 10; // in each direction
const REACH = 66; // pixels, about the size of a tuft
const HEIGHT_STEPS = 14;

// The distance in a texture that repeats: the shortest way can cross the edge.
const wrap = (distance: number) => distance - SIZE * Math.round(distance / SIZE);

/** Red: strand height. Green: color of the strand. Blue and alpha: direction to the tuft. */
export function createFurTexture(random: Random) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const heights = new Float32Array(SIZE * SIZE);
  const jitter = (cell: number, amount: number, cells: number) =>
    ((cell + 0.5 + (random() - 0.5) * amount) / cells) * SIZE;

  const tufts: { x: number; y: number; height: number }[] = [];
  for (let y = 0; y < TUFTS; y++) {
    for (let x = 0; x < TUFTS; x++) {
      tufts.push({ x: jitter(x, 0.85, TUFTS), y: jitter(y, 0.85, TUFTS), height: random() });
    }
  }

  const drawStrand = (rootX: number, rootY: number) => {
    let tuft = tufts[0];
    let distance = Infinity;
    for (const next of tufts) {
      const length = Math.hypot(wrap(next.x - rootX), wrap(next.y - rootY));
      if (length < distance) {
        distance = length;
        tuft = next;
      }
    }

    const toTuftX = wrap(tuft.x - rootX);
    const toTuftY = wrap(tuft.y - rootY);
    const tint = random() * 255;
    const top =
      (0.62 + 0.38 * random()) *
      (0.72 + 0.28 * tuft.height) *
      (1 - Math.min(1, distance / REACH) * 0.32);

    for (let step = 0; step <= HEIGHT_STEPS; step++) {
      const height = step / HEIGHT_STEPS;
      const centerX = rootX + toTuftX * height * height * 0.5;
      const centerY = rootY + toTuftY * height * height * 0.5;
      const radius = (SIZE / STRANDS) * (0.66 * (1 - height) ** 0.7 + 0.09);
      const reach = Math.ceil(radius);

      for (let y = -reach; y <= reach; y++) {
        for (let x = -reach; x <= reach; x++) {
          const edge = (x * x + y * y) / (radius * radius); // squared
          if (edge > 1) continue;
          const row = (Math.round(centerY + y) + SIZE) % SIZE;
          const column = (Math.round(centerX + x) + SIZE) % SIZE;
          const pixel = row * SIZE + column;
          const value = height * top * (1 - edge * 0.12) + 0.02;
          if (value <= heights[pixel]) continue;
          heights[pixel] = value;
          data[pixel * 4] = Math.min(255, value * 255);
          data[pixel * 4 + 1] = tint;
          data[pixel * 4 + 2] = 128 - (toTuftX / REACH) * 110;
          data[pixel * 4 + 3] = 128 - (toTuftY / REACH) * 110;
        }
      }
    }
  };

  for (let y = 0; y < STRANDS; y++) {
    for (let x = 0; x < STRANDS; x++) drawStrand(jitter(x, 0.9, STRANDS), jitter(y, 0.9, STRANDS));
  }

  const texture = new DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** One ball for each layer, drawn in one call. */
export class FurLayers extends InstancedBufferGeometry {
  constructor(private readonly max: number) {
    super();
    const ball = new SphereGeometry(1, 40, 28);
    this.setIndex(ball.index);
    this.setAttribute("position", ball.attributes.position);
    this.setAttribute("aHeight", new InstancedBufferAttribute(new Float32Array(max), 1));
    this.setCount(max);
  }

  // The outer layers come first, so that they hide the inner layers and save work.
  setCount(count: number) {
    const layers = Math.min(count, this.max);
    const heights = this.getAttribute("aHeight");
    for (let i = 0; i < layers; i++) heights.setX(i, 1 - i / (layers - 1));
    heights.needsUpdate = true;
    this.instanceCount = layers;
  }
}

export const createFurMaterial = (texture: DataTexture, seed: number) =>
  new ShaderMaterial({
    alphaToCoverage: true,
    // The alpha value only selects the samples. It must not reach the canvas, because then the page
    // shows through the fur as white grain. So this keeps the alpha of the canvas at 1.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: ZeroFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    uniforms: {
      ...lightUniforms(),
      uFur: { value: texture },
      uBend: { value: new Vector3() },
      uSeed: { value: seed },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
attribute float aHeight;
uniform vec3 uBend;
uniform float uSeed, uTime;
varying vec3 vWorld, vBall, vNormal, vStrand;
varying float vHeight, vFace;

float waves(vec3 p) {
  return sin(p.x * 3.1 + uSeed) * sin(p.y * 3.7 + uSeed * 2.) * sin(p.z * 3.3 + 1.);
}

void main() {
  vec3 ball = normalize(position);
  vec3 front = vec3(0., -.02, 1.);
  float face = smoothstep(.52, .95, dot(ball, front));

  // Short fur on the face, long fur on the sides, and a little shorter below.
  float len = mix(.46, .16, face) * (1. + .25 * waves(ball * 1.7)) * mix(1., .7, smoothstep(-.3, -.95, ball.y));

  vec3 comb = normalize(ball - front * dot(ball, front) + 1e-4) * .5 + vec3(0., -.5, 0.);
  comb += vec3(waves(ball * 2.3 + 4.), waves(ball.yzx * 2.6), waves(ball.zxy * 2.1)) * .8;
  comb -= ball * dot(comb, ball);

  vec3 bend = comb * .6 + uBend + vec3(sin(uTime * 1.3 + ball.y * 3.), 0., 0.) * .035;
  vec3 direction = normalize(ball + bend * aHeight * 1.1);
  vec3 place = ball * vec3(.74, .68, .70) + direction * len * aHeight - vec3(0., .09, 0.) * aHeight * aHeight;

  vBall = ball;
  vHeight = aHeight;
  vFace = face;
  vStrand = normalize(mat3(modelMatrix) * normalize(ball + bend * 2. * aHeight));
  vNormal = normalize(mat3(modelMatrix) * ball);
  vec4 world = modelMatrix * vec4(place, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
${SHADING_HEAD}
uniform sampler2D uFur;
uniform float uSeed;
varying vec3 vBall, vNormal, vStrand;
varying float vHeight, vFace;

void main() {
  // Put the texture on the six sides of a cube around the ball.
  vec3 ball = normalize(vBall), size = abs(ball);
  bool sideX = size.x > size.y && size.x > size.z, sideY = !sideX && size.y > size.z;
  vec2 uv = sideX ? ball.yz / size.x : sideY ? ball.xz / size.y : ball.xy / size.z;
  uv = atan(uv) * .6366 + uSeed * .37;

  // The level comes from the ball, because uv jumps at the edges of the cube.
  float lod = log2(max(length(dFdx(vBall)), length(dFdy(vBall))) * 660.) - .3;
  vec4 fur = textureLod(uFur, uv, max(lod, 0.));

  float alpha = clamp((fur.r - vHeight) / clamp(fwidth(fur.r), .015, .12) + .6, 0., 1.);
  if (vHeight < .02) alpha = 1.;
  if (alpha < .3) discard;

  vec2 lean = (fur.ba - .502) * 2.;
  vec3 tuft = sideX ? vec3(0., lean) : sideY ? vec3(lean.x, 0., lean.y) : vec3(lean, 0.);
  vec3 view = normalize(cameraPosition - vWorld);
  vec3 strand = normalize(vStrand);
  vec3 body = normalize(vNormal);
  vec3 normal = normalize(body + tuft * (.62 - .3 * vFace));

  float light = smoothstep(-.45, 1., dot(normal, uKey));
  float rise = smoothstep(0., .6, vHeight);
  float hidden = mix(.5, 1., rise) * mix(1., .84, min(1., length(lean) * 1.1) * (1. - vFace * .5));
  hidden = mix(hidden, mix(.72, 1., rise), vFace * .75);

  vec3 tip = mix(vec3(.70, .73, .80), vec3(.88, .84, .81), fur.g);
  vec3 color = mix(vec3(.42, .42, .54), tip, smoothstep(0., .55, vHeight + vFace * .35));
  color *= hidden * (vec3(.31, .30, .38) + vec3(1., .93, .84) * light * .66 + vec3(.14, .06, .12) * smoothstep(.2, -1., body.y));
  color += vec3(1., .95, .9) * strandShine(strand, uKey, view, 24.) * .05 * vHeight * light;
  float outline = pow(1. - max(dot(body, view), 0.), 2.5);
  color += vec3(1., .5, .84) * outline * (.05 + .26 * max(dot(body, uRim), 0.)) * vHeight;
  gl_FragColor = vec4(color * 1.75, alpha); // white fur, also after the tone mapping
  ${SHADING_END}
}`,
  });
