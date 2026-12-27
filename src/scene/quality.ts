export interface Level {
  /** The highest number of drawn pixels for each CSS pixel. */
  pixelRatio: number;
  furLayers: number;
}

export const LEVELS: readonly Level[] = [
  { pixelRatio: 1.5, furLayers: 32 },
  { pixelRatio: 1.25, furLayers: 26 },
  { pixelRatio: 1, furLayers: 21 },
  { pixelRatio: 0.8, furLayers: 14 },
];

const SAMPLE_FRAMES = 45;
const SLOW_FRAME = 0.0215; // seconds
const PAUSE = 0.2; // seconds. A longer frame is a pause, not a slow device.

/** Watches the frame times and lowers the level when the device is too slow. */
export class Quality {
  private index = 0;
  private frames = 0;
  private total = 0;

  get level(): Level {
    return LEVELS[this.index];
  }

  /** Returns true when the level changes. */
  addFrame(seconds: number): boolean {
    if (seconds >= PAUSE) return false;
    this.frames++;
    this.total += seconds;
    if (this.frames < SAMPLE_FRAMES) return false;

    const slow = this.total / this.frames > SLOW_FRAME;
    this.frames = 0;
    this.total = 0;
    if (!slow || this.index === LEVELS.length - 1) return false;
    this.index++;
    return true;
  }
}
