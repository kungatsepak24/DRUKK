import { getViewer } from "@/backend/auth/session";
import { UserError } from "@/backend/result";
import { savePhoto } from "@/backend/storage/photos";

/**
 * The back office's photo upload: one photo per request (the form sends several side by
 * side), staff only. Answers with the stored photo's addresses and size.
 */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v?.isStaff) return Response.json({ error: "Please sign in as staff to upload photos." }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("photo");
    if (!(file instanceof Blob)) return Response.json({ error: "No photo was sent." }, { status: 400 });
    return Response.json(await savePhoto(file));
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error("[upload]", e);
    return Response.json({ error: "The upload did not finish. Please try again." }, { status: 500 });
  }
}
