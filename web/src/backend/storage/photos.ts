import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Photo } from "@/shared/catalog";
import { UserError } from "@/backend/result";

/**
 * Product photos uploaded in the back office.
 *
 * Each upload is checked (a real photo, at most 25 MB), turned the right way up, and saved
 * twice as WebP: a large one for the product page (up to 1600 × 2000) and a small one for
 * tiles and lists (up to 640 × 800). The originals are not kept — phone photos are huge.
 *
 * Files live next to the database, in web/.data/uploads, so backing up web/.data keeps
 * the photos too; /uploads/<name> serves them (src/app/uploads/[file]/route.ts).
 * On a hosted server with no lasting disk, swap these two functions for cloud storage
 * (S3, Cloudflare R2, Vercel Blob) — nothing else needs to change.
 */

const MAX_BYTES = 25 * 1024 * 1024;
const READABLE = ["jpeg", "png", "webp", "avif", "tiff", "heif"];
const NAME = /^[a-f0-9-]{36}(-sm)?\.webp$/;

// the folder is only known when the site runs; the comments tell the build not to bundle it
export const uploadsDir = () => process.env.UPLOADS_DIR ?? join(/*turbopackIgnore: true*/ process.cwd(), ".data", "uploads");

export async function savePhoto(file: Blob): Promise<Photo> {
  if (!file.size) throw new UserError("That file is empty.");
  if (file.size > MAX_BYTES) throw new UserError("That photo is over 25 MB — please choose a smaller one.");
  const input = Buffer.from(await file.arrayBuffer());

  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    format = undefined;
  }
  if (!format || !READABLE.includes(format)) throw new UserError("That file is not a photo we can read. Please use JPG, PNG or WebP.");

  const id = randomUUID();
  const upright = () => sharp(input, { failOn: "error" }).rotate();
  try {
    const big = await upright().resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
    const small = await upright().resize({ width: 640, height: 800, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    const dir = uploadsDir();
    await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ dir, `${id}.webp`), big.data);
    await writeFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ dir, `${id}-sm.webp`), small);
    return { src: `/uploads/${id}.webp`, thumb: `/uploads/${id}-sm.webp`, w: big.info.width, h: big.info.height };
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.error("[photo]", e);
    throw new UserError("We could not read that photo. Please try another file (JPG or PNG).");
  }
}

/** a stored photo by its file name, or null (unknown names are refused before the disk is touched) */
export async function readPhoto(name: string): Promise<Buffer | null> {
  if (!NAME.test(name)) return null;
  try {
    return await readFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ uploadsDir(), name));
  } catch {
    return null;
  }
}
