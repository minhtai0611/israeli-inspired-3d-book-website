/**
 * Regenerates all branded Android assets from the site's own brand mark
 * (public/icon.svg — the menorah) — no external artwork, ever.
 *
 * Outputs:
 *  - mipmap-{m,h,xh,xxh,xxxh}dpi/ic_launcher{,_round,_foreground}.png
 *  - splash images for each orientation and density, plus drawable/splash.png
 *  - play-store-icon-512.png and feature-graphic source? (icon only)
 *
 * Run: node scripts/generate-android-assets.mjs
 */
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RES = join(root, "android/app/src/main/res");
const ICON_SVG = readFileSync(join(root, "public/icon.svg")); // rounded-rect, gradient bg, menorah
const INK = "#06080f";

const density = {
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4,
};

const launcherBase = 48; // mdpi
const foregroundBase = 108; // adaptive icon viewport in dp

// Menorah-only SVG (transparent background), extracted from the brand mark at
// a larger size and golden strokes for the adaptive foreground.
const MENORAH_FG = readFileSync(join(root, "scripts/assets/menorah-foreground.svg"));

async function launcher(dest, size, round) {
  let img = sharp(ICON_SVG, { density: 384 }).resize(size, size);
  if (round) {
    const circle = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
    );
    img = img.resize(size, size).composite([{ input: circle, blend: "dest-in" }]);
  }
  mkdirSync(dirname(dest), { recursive: true });
  await img.png().toFile(dest);
}

async function foreground(dest, size) {
  mkdirSync(dirname(dest), { recursive: true });
  await sharp(MENORAH_FG, { density: 384 }).resize(size, size).png().toFile(dest);
}

// Splash: radial ink gradient + centered menorah at ~32% of the smallest edge.
function splashSvg(w, h) {
  const menorah = Math.round(Math.min(w, h) * 0.34);
  const cx = w / 2;
  const cy = h / 2;
  const menorahSvg = MENORAH_FG.toString("utf8");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="-10%" r="90%">
      <stop offset="0" stop-color="#d4af37" stop-opacity="0.30"/>
      <stop offset="0.6" stop-color="#d4af37" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="50%" cy="110%" r="80%">
      <stop offset="0" stop-color="#1b3a6b" stop-opacity="0.55"/>
      <stop offset="0.7" stop-color="#1b3a6b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="${INK}"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  <rect width="${w}" height="${h}" fill="url(#glow2)"/>
  <g transform="translate(${cx - menorah / 2}, ${cy - menorah / 2})">
    <image href="data:image/svg+xml;base64,${Buffer.from(menorahSvg).toString("base64")}" width="${menorah}" height="${menorah}"/>
  </g>
</svg>`;
}

async function splash(dest, w, h) {
  mkdirSync(dirname(dest), { recursive: true });
  await sharp(Buffer.from(splashSvg(w, h)), { density: 72 }).png().toFile(dest);
}

const splashDims = {
  mdpi: { port: [320, 480], land: [480, 320] },
  hdpi: { port: [480, 800], land: [800, 480] },
  xhdpi: { port: [720, 1280], land: [1280, 720] },
  xxhdpi: { port: [960, 1600], land: [1600, 960] },
  xxxhdpi: { port: [1280, 1920], land: [1920, 1280] },
};

for (const [name, mult] of Object.entries(density)) {
  const icon = Math.round(launcherBase * mult);
  const fg = Math.round(foregroundBase * mult);
  await launcher(join(RES, `mipmap-${name}/ic_launcher.png`), icon, false);
  await launcher(join(RES, `mipmap-${name}/ic_launcher_round.png`), icon, true);
  await foreground(join(RES, `mipmap-${name}/ic_launcher_foreground.png`), fg);

  const { port, land } = splashDims[name];
  await splash(join(RES, `drawable-port-${name}/splash.png`), port[0], port[1]);
  await splash(join(RES, `drawable-land-${name}/splash.png`), land[0], land[1]);
}

// Generic window-background splash (referenced by the launch theme).
await splash(join(RES, "drawable/splash.png"), 480, 800);

// Play Store 512×512 listing icon (not packaged into the APK).
mkdirSync(join(root, "dist/play-store"), { recursive: true });
await sharp(ICON_SVG, { density: 384 }).resize(512, 512).png().toFile(join(root, "dist/play-store/icon-512.png"));

// Adaptive launcher background color — keep XML, just ensure ink color.
writeFileSync(
  join(RES, "values/ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${INK}</color>\n</resources>\n`,
);
console.log("Android brand assets generated.");
