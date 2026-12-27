// Makes the card pictures from the large originals: npm run pictures
import { mkdir, stat } from "node:fs/promises";
import sharp from "sharp";

const SOURCE = "ogbraums";
const OUTPUT = "public/assets/braums";
const SIZES = [
  { width: 480, quality: 74 },
  { width: 960, quality: 66 },
];

// The width in pixels of the white frame in each 3000px original, with a few
// extra pixels for its soft edge. Measured by hand: the poro on
// warwick-human covers the frame, so a search for white pixels misses it.
const FRAMES = {
  ashe: { top: 60, right: 40, bottom: 82, left: 40 },
  ornn: { top: 0, right: 0, bottom: 0, left: 0 },
  "pool-sett": { top: 18, right: 18, bottom: 60, left: 48 },
  rengar: { top: 54, right: 32, bottom: 62, left: 36 },
  sett: { top: 34, right: 32, bottom: 46, left: 44 },
  soraka: { top: 60, right: 40, bottom: 96, left: 46 },
  "warwick-human": { top: 66, right: 66, bottom: 36, left: 40 },
  zac: { top: 58, right: 18, bottom: 76, left: 36 },
  zacphelios: { top: 58, right: 46, bottom: 108, left: 66 },
};

await mkdir(OUTPUT, { recursive: true });

for (const [name, frame] of Object.entries(FRAMES)) {
  const source = `${SOURCE}/${name}.png`;
  const { width = 0, height = 0 } = await sharp(source).metadata();
  const cropped = sharp(source)
    .extract({
      left: frame.left,
      top: frame.top,
      width: width - frame.left - frame.right,
      height: height - frame.top - frame.bottom,
    })
    .flatten({ background: "#ffffff" });

  for (const { width: size, quality } of SIZES) {
    const file = `${OUTPUT}/${name}-${size}.webp`;
    await cropped
      .clone()
      .resize(size, size, { fit: "cover" })
      .webp({ quality, effort: 6, smartSubsample: true })
      .toFile(file);
    console.log(file, `${((await stat(file)).size / 1000).toFixed(1)} KB`);
  }
}
