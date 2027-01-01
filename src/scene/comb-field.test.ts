import { expect, test } from "vitest";
import { CombField, LIMIT, REACH } from "./comb-field";

const FRAME = 1 / 60;
const LONGEST_STEP = 0.04;
const AREA = { left: -3, right: 3, bottom: -1, top: 1 };

const createField = (isHair = (_x: number, _y: number) => true) => new CombField(AREA, isHair);
const cells = (field: CombField) =>
  Array.from(field.neat, (neat, i) => ({
    ...field.center(i),
    neat,
    bendX: field.bendX[i],
    bendY: field.bendY[i],
  }));

function combAll(field: CombField) {
  for (const y of [-0.8, -0.4, 0, 0.4, 0.8]) field.stroke({ x: -3, y }, { x: 3, y });
}

test("a stroke bends hair in the drag direction and only near the comb", () => {
  const field = createField();
  field.stroke({ x: 0, y: 0 }, { x: 0.2, y: 0.1 });

  for (const { x, y, neat, bendX, bendY } of cells(field)) {
    const distance = Math.hypot(x - 0.1, y - 0.05);
    if (distance < 0.2) {
      expect(bendX).toBeGreaterThan(0.05);
      expect(bendY).toBeCloseTo(bendX / 2);
      expect(neat).toBeGreaterThan(0);
    }
    if (distance > REACH + 0.12) expect([bendX, bendY, neat]).toEqual([0, 0, 0]);
  }
});

test("a fast stroke leaves no gaps", () => {
  const field = createField();
  field.stroke({ x: -3, y: 0 }, { x: 3, y: 0 });

  const path = cells(field).filter(({ y }) => Math.abs(y) < 0.2);
  expect(path.length).toBeGreaterThan(64);
  for (const { neat, bendX } of path) {
    expect(neat).toBeGreaterThan(0.9);
    expect(bendX).toBeGreaterThan(0.2);
  }
});

test.each([FRAME, LONGEST_STEP])("bent hair returns to rest (step %f s)", (step) => {
  const field = createField();
  const longest = () => Math.max(...cells(field).map(({ bendX, bendY }) => Math.hypot(bendX, bendY)));

  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 1 : -1;
    field.stroke({ x: -side * 2, y: -side }, { x: side * 2, y: side });
    expect(longest()).toBeLessThanOrEqual(LIMIT + 1e-6);
    field.step(step);
    expect(longest()).toBeLessThanOrEqual(LIMIT + 1e-6);
  }
  combAll(field);
  field.stroke({ x: NaN, y: 0 }, { x: Infinity, y: 0 });
  expect(longest()).toBeCloseTo(LIMIT);

  for (let time = 0; time < 1.2; time += step) field.step(step);
  expect(longest()).toBeLessThan(LIMIT * 0.05);
  expect(field.awake).toBe(true); // The hair is still neat.

  for (let time = 0; time < 31; time += step) field.step(step);
  expect(longest()).toBe(0);
  expect(field.neatPart).toBe(0);
  expect(field.awake).toBe(false);
});

test("the mustache becomes magnificent once for each full comb", () => {
  const field = createField();
  const countGoals = (seconds: number) => {
    let goals = 0;
    for (let time = 0; time < seconds; time += FRAME) if (field.step(FRAME)) goals++;
    return goals;
  };

  field.stroke({ x: -3, y: 0 }, { x: 0, y: 0 });
  expect(countGoals(1)).toBe(0);

  for (let round = 0; round < 2; round++) {
    combAll(field);
    expect(countGoals(3)).toBe(1);
    combAll(field);
    expect(countGoals(1)).toBe(0);
    field.reset();
    expect(countGoals(1)).toBe(0);
    expect(field.neatPart).toBe(0);
  }
});

test("empty cells do not count", () => {
  const field = createField((_x, y) => Math.abs(y) < 0.2);
  field.stroke({ x: -3, y: 0 }, { x: 3, y: 0 });
  expect(field.neatPart).toBe(1);
  expect(field.step(FRAME)).toBe(true);
});
