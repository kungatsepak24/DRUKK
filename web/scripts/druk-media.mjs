#!/usr/bin/env node
/**
 * DRUK placeholder media — made only from the founder's own material (the intro film and the
 * DRUK 01 product photos), with ordinary editing (cuts, crops, slow pans). No generated images.
 * It replaces every image and film the first build used on the home page, so none of the first build's media
 * is shown anywhere, until real campaign photography and films arrive.
 *
 *   npm run media:druk            build everything and update src/shared/assets/manifest.json
 *
 * Needs ffmpeg on the PATH. Output: public/media/druk/campaign/.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(root, "public");
const OUT = join(PUB, "media", "druk", "campaign");
const PRODUCTS = join(PUB, "media", "druk", "products");
const INTRO = join(PUB, "media", "druk", "intro-desktop.mp4");
const MANIFEST = join(root, "src", "shared", "assets", "manifest.json");
const TMP = join(OUT, ".tmp");
const v = Date.now().toString(36).slice(-6);

mkdirSync(TMP, { recursive: true });
const ff = (args) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(" ")}`);
};
const H264 = ["-an", "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
const web = (name) => `/media/druk/campaign/${name}?v=${v}`;
const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const set = (id, entry) => (manifest[id] = entry);

/* ───────────── stills from the intro film ───────────── */
async function frame(t, file) {
  ff(["-ss", String(t), "-i", INTRO, "-frames:v", "1", join(TMP, file)]);
  return join(TMP, file);
}
/** a crop of a picture to a shape (w:h), centred on (cx, cy) as fractions, saved as WebP */
async function still(id, src, ratio, name, { cx = 0.5, cy = 0.5, width = 1400, blur = 0, dim = 1 } = {}) {
  const img = sharp(src);
  const { width: W, height: H } = await img.metadata();
  const [a, b] = ratio;
  let w = W, h = Math.round((W * b) / a);
  if (h > H) {
    h = H;
    w = Math.round((H * a) / b);
  }
  const left = Math.max(0, Math.min(W - w, Math.round(cx * W - w / 2)));
  const top = Math.max(0, Math.min(H - h, Math.round(cy * H - h / 2)));
  let p = sharp(src).extract({ left, top, width: w, height: h }).resize(width);
  if (blur) p = p.blur(blur);
  if (dim !== 1) p = p.modulate({ brightness: dim });
  const out = join(OUT, `${name}.webp`);
  const info = await p.webp({ quality: 80 }).toFile(out);
  set(id, { kind: "image", src: web(`${name}.webp`), w: info.width, h: info.height });
}
const product = (slug) => join(PRODUCTS, `${slug}.webp`);


/* ───────────── films ───────────── */
function poster(video, name) {
  ff(["-ss", "0.5", "-i", video, "-frames:v", "1", "-q:v", "4", join(OUT, `${name}.jpg`)]);
  return web(`${name}.jpg`);
}

/**
 * A slow, endless pan along a rail of product photos. The rail repeats its first pieces at the
 * end and the pan covers exactly one cycle, so the film loops without a jump.
 */
async function reel(id, slugs, name, { vertical = false, seconds = 16 } = {}) {
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
  const tileW = vertical ? 1080 : 864;
  const tileH = vertical ? 1350 : 1080;
  const gap = 24;
  const step = (vertical ? tileH : tileW) + gap;
  const repeat = Math.ceil((vertical ? H : W) / step) + 1;
  const list = [...slugs, ...slugs.slice(0, repeat)];
  const tiles = await Promise.all(list.map((s) => sharp(product(s)).resize(tileW, tileH).toBuffer()));
  const railW = vertical ? W : list.length * step;
  const railH = vertical ? list.length * step : H;
  const railFile = join(TMP, `${name}-rail.png`);
  await sharp({ create: { width: railW, height: railH, channels: 3, background: { r: 14, g: 14, b: 12 } } })
    .composite(tiles.map((input, i) => (vertical ? { input, left: 0, top: i * step } : { input, left: i * step, top: 0 })))
    .png()
    .toFile(railFile);
  const cycle = slugs.length * step;
  const crop = vertical ? `crop=${W}:${H}:0:'mod(t*${cycle}/${seconds}\\,${cycle})'` : `crop=${W}:${H}:'mod(t*${cycle}/${seconds}\\,${cycle})':0`;
  const out = join(OUT, `${name}.mp4`);
  ff(["-loop", "1", "-framerate", "30", "-i", railFile, "-t", String(seconds), "-vf", crop, ...H264, out]);
  set(id, { kind: "video", src: web(`${name}.mp4`), poster: poster(out, name), w: W, h: H, duration: seconds });
}

/** a still that breathes: a very slow zoom over a darkened frame, for the film behind text */
function drift(id, src, name, seconds = 12) {
  const out = join(OUT, `${name}.mp4`);
  ff(["-loop", "1", "-framerate", "30", "-i", src, "-t", String(seconds), "-vf", `scale=2400:-2,zoompan=z='1+0.0006*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${seconds * 30}:s=1920x1080:fps=30,eq=brightness=-0.08`, ...H264, out]);
  set(id, { kind: "video", src: web(`${name}.mp4`), poster: poster(out, name), w: 1920, h: 1080, duration: seconds });
}

/* ───────────── the choices ───────────── */
const WINTER = ["essential-hoodie-black", "puffer-jacket-black", "sherpa-fleece-bone", "varsity-jacket-black-bone", "stripe-knit-bone-maroon", "peak-logo-hoodie-bone", "mountain-knit-forest", "puffer-jacket-olive"];
const SUMMER = ["red-sun-peaks-tee-white", "manifesto-tee-white", "mountain-camp-shirt-black", "summit-photo-tee-bone", "thunder-dragon-tee-black", "red-sun-peaks-tee-sky", "cargo-pants-bone", "triptych-tee-bone"];
const STRIP = ["essential-hoodie-black", "red-sun-peaks-tee-white", "varsity-jacket-black-bone", "sherpa-fleece-bone", "mountain-camp-shirt-black", "stripe-knit-bone-maroon", "thunder-dragon-tee-black", "puffer-jacket-olive", "triptych-tee-bone", "cap-black"];

// intro v2 (19 Dec): trimmed by 1.25 s to drop an AI-made Tibetan word that was not འབྲུག
console.log("stills from the intro…");
const clouds = await frame(0.45, "clouds.png");
const mark = await frame(7.45, "mark.png");
await still("S11", mark, [4, 3], "story-wordmark"); // the account pages' blurred backdrop

console.log("photo strip…");
for (const [k, slug] of STRIP.entries()) await still(`M${k + 1}`, product(slug), [3, 4], `strip-${k + 1}`, { width: 900 });

console.log("films…");
await reel("K1", WINTER, "hero-winter");
await reel("K2", SUMMER, "hero-summer");
await reel("V1", WINTER, "edit-winter", { vertical: true });
await reel("V2", SUMMER, "edit-summer", { vertical: true });
drift("K0", clouds, "collections-resting");

// what DRUK does not use: the first build's media, the old hero films and the removed story section
for (const id of ["H1", "H2", "H3", "H4", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S12", "S13", "B1", "A1", "C1", "C2", "C3", "O1", "O2", "O3", "O4", "L1", "L2", "L3", "K3", ...Array.from({ length: 16 }, (_, i) => `P${i + 1}`)]) delete manifest[id];

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
rmSync(TMP, { recursive: true, force: true });
console.log("done — manifest updated:", Object.keys(manifest).length, "entries");
