import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/backend/auth/auth";
import { dbReady } from "@/database";

/** Every sign-in request (codes, passwords, sessions) — after the database is ready. */
const handler = toNextJsHandler(auth);

export async function GET(req: Request) {
  await dbReady();
  return handler.GET(req);
}

export async function POST(req: Request) {
  await dbReady();
  return handler.POST(req);
}
