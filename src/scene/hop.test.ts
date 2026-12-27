import { expect, test } from "vitest";
import { createHop, jump, moveHop } from "./hop";

const FRAME = 1 / 60;

test("a poro in the air cannot jump again", () => {
  const hop = createHop();
  expect(jump(hop, 7)).toBe(true);

  let highest = 0;
  let frames = 0;
  do {
    expect(jump(hop, 7)).toBe(false);
    moveHop(hop, FRAME);
    highest = Math.max(highest, hop.height);
    frames++;
  } while (hop.height > 0 && frames < 600);

  expect(hop.height).toBe(0);
  expect(highest).toBeLessThan(1.5);
  expect(jump(hop, 7)).toBe(true);
});
