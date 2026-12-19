import { readPhoto } from "@/backend/storage/photos";

/** Uploaded product photos (web/.data/uploads). Names never change, so browsers keep them for a year. */
export async function GET(_req: Request, { params }: RouteContext<"/uploads/[file]">) {
  const { file } = await params;
  const photo = await readPhoto(file);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
