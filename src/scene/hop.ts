const GRAVITY = 17;
const HARD_LANDING = 1.5;

export interface Hop {
  height: number;
  speed: number;
  /** Above 0 the poro is flat, below 0 it is tall. */
  squash: number;
}

export const createHop = (): Hop => ({ height: 0, speed: 0, squash: 0 });

/** Starts a jump. A poro in the air must land first. */
export function jump(hop: Hop, speed: number): boolean {
  if (hop.height > 0 || hop.speed > 0) return false;
  hop.speed = speed;
  hop.squash = -0.2;
  return true;
}

export function moveHop(hop: Hop, seconds: number) {
  hop.speed -= GRAVITY * seconds;
  hop.height += hop.speed * seconds;
  if (hop.height <= 0) {
    if (hop.speed < -HARD_LANDING) hop.squash = 0.2;
    hop.height = 0;
    hop.speed = 0;
  }
  hop.squash *= Math.exp(-9 * seconds);
}
