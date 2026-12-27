// Makes the still pictures of each scene from the real 3D scene: npm run scene-pictures
// It needs Google Chrome on this computer.
import { mkdir, stat } from "node:fs/promises";
import { dev } from "astro";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { SCENES, type SceneName } from "../src/scene/scenes.ts";

const OUTPUT = "public/assets/scene";

// Each picture is as wide as the widest screen that shows it, and as high as the page header there.
const PICTURES = [
  { name: "wide", width: 2560, height: 780, pixelRatio: 1.5, quality: 84 },
  { name: "phone", width: 768, height: 600, pixelRatio: 2, quality: 80 },
];

await mkdir(OUTPUT, { recursive: true });
const server = await dev({ root: ".", server: { port: 4399 } });
const browser = await chromium.launch({ channel: "chrome" });

try {
  // With reduced motion, the page does not start its own scene.
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto(`http://localhost:${server.address.port}/`);

  const pictures = (Object.keys(SCENES) as SceneName[]).flatMap((scene) =>
    PICTURES.map((picture) => ({ scene, ...picture })),
  );
  for (const { scene: sceneName, name, width, height, pixelRatio, quality } of pictures) {
    const png = await page.evaluate(
      async ({ sceneName, width, height, pixelRatio, wide }) => {
        const host = document.createElement("div");
        host.style.cssText = `position: fixed; width: ${width}px; height: ${height}px`;
        document.body.append(host);
        const { createScene } = await import("/src/scene/index.ts" as string);
        const query = matchMedia(wide ? "all" : "not all");
        const scene = await createScene({ name: sceneName, host, wide: query, pixelRatio, onLost() {} });
        scene.draw(); // The canvas keeps its pixels only until the end of this task.
        const url: string = scene.canvas.toDataURL("image/png");
        scene.stop();
        host.remove();
        return url;
      },
      { sceneName, width, height, pixelRatio, wide: name === "wide" },
    );

    const file = `${OUTPUT}/${sceneName}-${name}.webp`;
    await sharp(Buffer.from(png.split(",")[1], "base64"))
      .webp({ quality, effort: 6, smartSubsample: true })
      .toFile(file);
    console.log(file, `${((await stat(file)).size / 1000).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
  await server.stop();
}
