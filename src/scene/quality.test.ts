import { expect, test } from "vitest";
import { LEVELS, Quality } from "./quality";

const SLOW = 1 / 30;
const FAST = 1 / 60;

function addFrames(quality: Quality, count: number, seconds: number) {
  for (let i = 0; i < count; i++) quality.addFrame(seconds);
}

test("lowers the detail after slow frames", () => {
  const quality = new Quality();
  addFrames(quality, 100, FAST);
  expect(quality.level).toBe(LEVELS[0]);
  addFrames(quality, 60, SLOW);
  expect(quality.level).toBe(LEVELS[1]);
});

test("does not lower the detail below the last level", () => {
  const quality = new Quality();
  addFrames(quality, 1000, SLOW);
  expect(quality.level).toBe(LEVELS[LEVELS.length - 1]);
});

test("ignores the long frame after a pause", () => {
  const quality = new Quality();
  addFrames(quality, 20, FAST);
  quality.addFrame(60);
  addFrames(quality, 100, FAST);
  expect(quality.level).toBe(LEVELS[0]);
});
