import {
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
} from "three";

// The color of the cloth, and then of its stripes.
const CLOTHS = [
  ["#43163d", "#e08fd2"],
  ["#93267f", "#f4d3ea"],
  ["#2c4a96", "#f4d3ea"],
];

function createCloth([color, stripes]: string[]) {
  const SIZE = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d")!;
  context.fillStyle = color;
  context.fillRect(0, 0, SIZE, SIZE);
  context.strokeStyle = stripes;
  context.lineWidth = 11;
  // Three parallel lines, so that the stripe continues when the texture repeats.
  for (const x of [-SIZE, 0, SIZE]) {
    context.beginPath();
    context.moveTo(x - SIZE / 2, SIZE * 1.5);
    context.lineTo(x + SIZE * 1.5, -SIZE / 2);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(5);
  texture.anisotropy = 4;
  return new MeshStandardMaterial({ map: texture, roughness: 0.6 });
}

function createPart(corners: [number, number][], material: MeshStandardMaterial) {
  const shape = new Shape();
  corners.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    bevelSegments: 3,
  });
  const part = new Mesh(geometry, material);
  part.castShadow = true;
  return part;
}

/** A necktie that hangs down from its knot at 0, 0, 0. */
export function createNecktie(index: number) {
  const material = createCloth(CLOTHS[index % CLOTHS.length]);
  const knot = createPart([[-0.12, 0.07], [0.12, 0.07], [0.07, -0.07], [-0.07, -0.07]], material);
  knot.position.z = 0.03;
  const blade = createPart(
    [[-0.05, -0.05], [0.05, -0.05], [0.16, -0.38], [0, -0.51], [-0.16, -0.38]],
    material,
  );
  const necktie = new Group();
  necktie.add(knot, blade);
  return necktie;
}
