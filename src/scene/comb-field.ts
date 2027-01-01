// The state of the combed hair: a grid over the front of the mustache, in its local x and y.

export const COLUMNS = 64;
export const ROWS = 32;
/** The comb makes hair neat up to this distance from its center. */
export const REACH = 0.68;
const PUSH_REACH = 0.5; // It moves hair up to this distance.
/** The longest bend. */
export const LIMIT = 0.34;

const SPRING = 42;
const DAMPING = 9;
const STILL = 0.0005;
const NEAT_TIME = 30; // seconds
const RESET_TIME = 0.5; // seconds
const NEAT = 0.5; // A cell counts from this neatness.
const GOAL = 0.8;

export interface Point {
  x: number;
  y: number;
}

export interface Area {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export class CombField {
  readonly bendX = new Float32Array(COLUMNS * ROWS);
  readonly bendY = new Float32Array(COLUMNS * ROWS);
  readonly neat = new Float32Array(COLUMNS * ROWS);
  /** The cells with hair. Only these count for the goal. */
  readonly hair: readonly boolean[];
  /** At rest, the grid needs no step and no upload. */
  awake = false;
  /** Stays true from the goal until the end of the reset. */
  magnificent = false;

  private readonly speedX = new Float32Array(COLUMNS * ROWS);
  private readonly speedY = new Float32Array(COLUMNS * ROWS);
  private readonly held = new Float32Array(COLUMNS * ROWS);
  private readonly hairCells: number;
  private resetting = false;

  constructor(
    readonly area: Area,
    isHair: (x: number, y: number) => boolean,
  ) {
    this.hair = Array.from(this.neat, (_, cell) => {
      const { x, y } = this.center(cell);
      return isHair(x, y);
    });
    this.hairCells = this.hair.filter(Boolean).length;
  }

  center(cell: number): Point {
    const { left, right, bottom, top } = this.area;
    return {
      x: left + (((cell % COLUMNS) + 0.5) / COLUMNS) * (right - left),
      y: bottom + ((Math.floor(cell / COLUMNS) + 0.5) / ROWS) * (top - bottom),
    };
  }

  /** The part of the hair that is neat, from 0 to 1. */
  get neatPart() {
    let count = 0;
    for (let i = 0; i < this.neat.length; i++) if (this.hair[i] && this.neat[i] >= NEAT) count++;
    return this.hairCells ? count / this.hairCells : 0;
  }

  /** Combs the full path between two points. With from = to, the comb only holds the hair. */
  stroke(from: Point, to: Point) {
    const moveX = to.x - from.x;
    const moveY = to.y - from.y;
    const length = Math.hypot(moveX, moveY);
    if (!Number.isFinite(length)) return;
    this.awake = true;
    // A cell feels the comb only while it passes, so a long path does not push more.
    const push = length > PUSH_REACH ? PUSH_REACH / length : 1;

    for (let i = 0; i < this.neat.length; i++) {
      const { x, y } = this.center(i);
      const along = length
        ? clamp(((x - from.x) * moveX + (y - from.y) * moveY) / length / length, 0, 1)
        : 0;
      const distance = Math.hypot(x - from.x - moveX * along, y - from.y - moveY * along);
      if (distance >= REACH) continue;

      const near = Math.max(0, 1 - (distance / PUSH_REACH) ** 2) ** 2;
      this.held[i] = Math.max(this.held[i], near);
      this.setBend(i, this.bendX[i] + moveX * push * near, this.bendY[i] + moveY * push * near);
      if (length && !this.resetting) {
        const neat = Math.min(1, 3 * (1 - (distance / REACH) ** 2));
        this.neat[i] = Math.max(this.neat[i], neat);
      }
    }
  }

  /** Moves the hair back to rest. Returns true one time, when enough of the hair is neat. */
  step(seconds: number): boolean {
    if (!this.awake) return false;
    const { bendX, bendY, speedX, speedY, neat, held } = this;
    const fade = seconds / (this.resetting ? RESET_TIME : NEAT_TIME);
    let moving = false;
    let anyNeat = false;

    for (let i = 0; i < neat.length; i++) {
      const free = 1 - held[i];
      held[i] = 0;
      speedX[i] = (speedX[i] - (SPRING * bendX[i] + DAMPING * speedX[i]) * seconds) * free;
      speedY[i] = (speedY[i] - (SPRING * bendY[i] + DAMPING * speedY[i]) * seconds) * free;
      this.setBend(i, bendX[i] + speedX[i] * seconds, bendY[i] + speedY[i] * seconds);

      const size = Math.abs(bendX[i]) + Math.abs(bendY[i]);
      if (size + (Math.abs(speedX[i]) + Math.abs(speedY[i])) * 0.1 < STILL) {
        bendX[i] = bendY[i] = speedX[i] = speedY[i] = 0;
      } else moving = true;

      neat[i] = Math.max(0, neat[i] - fade);
      if (neat[i] > 0) anyNeat = true;
    }

    if (this.resetting && !anyNeat) this.resetting = this.magnificent = false;
    this.awake = moving || anyNeat;
    if (this.magnificent || this.neatPart < GOAL) return false;
    this.magnificent = true;
    return true;
  }

  /** Makes all hair normal again, in a short time. Then the goal counts from zero. */
  reset() {
    this.resetting = true;
    this.awake = true;
  }

  private setBend(cell: number, x: number, y: number) {
    const scale = Math.min(1, LIMIT / (Math.hypot(x, y) || 1));
    this.bendX[cell] = x * scale;
    this.bendY[cell] = y * scale;
  }
}
