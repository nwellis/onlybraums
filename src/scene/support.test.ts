import { expect, test, vi } from "vitest";
import { loadScene } from "./support";

const visitor = { reducedMotion: false, saveData: false, hasWebGL2: () => true };

test("keeps the still picture for reduced motion and data saver", async () => {
  const load = vi.fn(async () => "scene");
  expect(await loadScene({ ...visitor, reducedMotion: true }, load)).toBeNull();
  expect(await loadScene({ ...visitor, saveData: true }, load)).toBeNull();
  expect(load).not.toHaveBeenCalled();

  expect(await loadScene(visitor, load)).toBe("scene");
});

test("keeps the still picture when the scene fails", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const load = () => Promise.reject(new Error("no network"));
  expect(await loadScene(visitor, load)).toBeNull();
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
});
