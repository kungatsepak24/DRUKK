import "server-only";
import { isDev, record } from "@/backend/messaging/outbox";

/**
 * How the site reaches customers. Choose the provider in .env.local:
 *
 *   SMS_PROVIDER=msg91    MSG91_AUTH_KEY=…  MSG91_OTP_TEMPLATE_ID=…  MSG91_ORDER_TEMPLATE_ID=…
 *                         (India: every SMS must be a DLT-approved template — one for the sign-in
 *                          code, one for order updates with the values ##number##, ##status##, ##link##)
 *   SMS_PROVIDER=twilio   TWILIO_ACCOUNT_SID=…  TWILIO_AUTH_TOKEN=…  TWILIO_FROM=+1…
 *   EMAIL_PROVIDER=resend RESEND_API_KEY=…  EMAIL_FROM="DRUK <hello@your-domain>"
 *
 * Left unset, messages go to the development outbox (/dev/outbox). In production an unset
 * provider is an error: the site will never tell a customer a code was sent when it was not.
 */

const SITE_DOMAIN = (() => {
  try {
    return new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").hostname;
  } catch {
    return "localhost";
  }
})();

function notConfigured(kind: string): never {
  throw new Error(`${kind} provider is not configured — set it in .env.local (see src/backend/messaging/messaging.ts)`);
}

async function twilio(phone: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN ?? ""}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: phone, From: process.env.TWILIO_FROM ?? "", Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio refused the message (${res.status})`);
}

async function msg91(templateId: string | undefined, phone: string, vars: Record<string, string>) {
  if (!templateId) throw new Error("MSG91 template id is not set in .env.local");
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { "content-type": "application/json", authkey: process.env.MSG91_AUTH_KEY ?? "" },
    body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [{ mobiles: phone.replace(/^\+/, ""), ...vars }] }),
  });
  if (!res.ok) throw new Error(`MSG91 refused the message (${res.status})`);
}

/** The sign-in code by SMS. The last line lets Android Chrome offer to fill the code by itself (WebOTP). */
export async function sendOtpSms(phone: string, code: string) {
  const body = `${code} is your DRUK sign-in code. It expires in 5 minutes. Never share it.\n\n@${SITE_DOMAIN} #${code}`;
  const provider = process.env.SMS_PROVIDER;

  if (provider === "msg91") return msg91(process.env.MSG91_OTP_TEMPLATE_ID, phone, { otp: code });
  if (provider === "twilio") return twilio(phone, body);
  if (!isDev) notConfigured("SMS");
  console.info(`[sms → ${phone}] ${code}`);
  record({ channel: "sms", to: phone, body, code });
}

/** An SMS about an order. Twilio sends the words as written; MSG91 fills its approved template with `vars`. */
export async function sendSms(phone: string, body: string, vars: Record<string, string> = {}) {
  const provider = process.env.SMS_PROVIDER;
  if (provider === "msg91") return msg91(process.env.MSG91_ORDER_TEMPLATE_ID, phone, vars);
  if (provider === "twilio") return twilio(phone, body);
  if (!isDev) notConfigured("SMS");
  console.info(`[sms → ${phone}] ${body}`);
  record({ channel: "sms", to: phone, body });
}

/** An email (password reset, address confirmation, order receipt). */
export async function sendEmail(to: string, subject: string, text: string, link?: string) {
  if (to.endsWith(".invalid")) return; // a phone-only account has no real email yet
  const provider = process.env.EMAIL_PROVIDER;

  if (provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY ?? ""}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "DRUK <onboarding@resend.dev>", to, subject, text }),
    });
    if (!res.ok) throw new Error(`Resend refused the email (${res.status})`);
    return;
  }

  if (!isDev) notConfigured("Email");
  console.info(`[email → ${to}] ${subject}${link ? ` · ${link}` : ""}`);
  record({ channel: "email", to, subject, body: text, link });
}
