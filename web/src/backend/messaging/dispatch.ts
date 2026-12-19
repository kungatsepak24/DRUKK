import "server-only";
import { after } from "next/server";
import { getDb } from "@/database";
import { sendWaiting } from "@/backend/services/notifications";

/**
 * Send the customer's waiting SMS / emails once the page has its answer — nobody waits for
 * the SMS company. Called after every order change, and when staff open the back office
 * (which also retries anything that failed earlier).
 */
export function sendMessagesSoon() {
  after(async () => {
    try {
      const r = await sendWaiting(await getDb());
      if (r.failed) console.warn(`[messages] ${r.failed} could not be sent yet — they will be tried again`);
    } catch (e) {
      console.error("[messages]", e);
    }
  });
}
