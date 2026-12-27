import { ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, Shape, Vector3 } from "three";
import type { Random } from "./random";

const LIFE = 1.5; // seconds
const MOST = 60; // Many fast clicks must not fill the screen.

interface Heart {
  mesh: Mesh;
  speed: Vector3;
  spin: number;
  life: number;
}

export class Hearts {
  readonly group = new Group();
  readonly material = new MeshPhysicalMaterial({ color: "#d94fc9", roughness: 0.25, clearcoat: 1 });
  private readonly geometry: ExtrudeGeometry;
  private hearts: Heart[] = [];

  constructor(private readonly random: Random) {
    const shape = new Shape();
    shape.moveTo(0, -0.5);
    shape.bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.32);
    shape.bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
    this.geometry = new ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 3,
    });
  }

  add(from: Vector3, count: number) {
    const { random } = this;
    for (let i = 0; i < count && this.hearts.length < MOST; i++) {
      const mesh = new Mesh(this.geometry, this.material);
      mesh.position.copy(from);
      mesh.scale.setScalar(0.36);
      this.group.add(mesh);
      this.hearts.push({
        mesh,
        speed: new Vector3((random() - 0.5) * 3, 2.4 + random() * 2, (random() - 0.3) * 1.5),
        spin: (random() - 0.5) * 5,
        life: LIFE,
      });
    }
  }

  update(seconds: number) {
    this.hearts = this.hearts.filter((heart) => {
      heart.life -= seconds;
      if (heart.life <= 0) {
        this.group.remove(heart.mesh);
        return false;
      }
      heart.speed.y -= 2.5 * seconds;
      heart.mesh.position.addScaledVector(heart.speed, seconds);
      heart.mesh.rotation.y += heart.spin * seconds;
      heart.mesh.scale.setScalar(0.36 * Math.min(1, heart.life * 2));
      return true;
    });
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
