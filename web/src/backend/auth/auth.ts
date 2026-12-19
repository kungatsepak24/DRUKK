import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin, phoneNumber } from "better-auth/plugins";
import { lazyDb } from "@/database";
import { account, rateLimit, session, user, verification } from "@/database/schema";
import { sendEmail, sendOtpSms } from "@/backend/messaging/messaging";
import { isIndianMobile, phoneEmail } from "@/shared/phone";

const DAY = 60 * 60 * 24;
const tidyName = (n: string | null | undefined) => (n ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/**
 * Sign-in for DRUK.
 *
 *  - Phone + one-time code (SMS). The first code for a new number creates the account, so
 *    there is no separate "sign up" for phone customers. A verified phone also makes cash
 *    on delivery safe: every COD order comes from a number that answered.
 *  - Email + password, for customers who prefer it. Passwords are hashed (scrypt), 8–128
 *    characters; forgotten passwords are reset by a one-hour link.
 *  - Staying signed in: a session lasts 60 days and renews itself (once a day) whenever the
 *    customer comes back, so a regular never sees the sign-in page again. The cookie is
 *    httpOnly, SameSite=Lax and Secure in production.
 *  - Every sign-in route is rate-limited in the database (codes: 3 a minute per number/IP).
 *  - Staff: people named in STAFF_PHONES / STAFF_EMAILS (.env.local) get the `admin` role on
 *    their next visit, which opens the back office at /admin (see backend/auth/session.ts).
 */
export const auth = betterAuth({
  appName: "DRUK",
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [baseURL],
  database: drizzleAdapter(lazyDb(), { provider: "pg", schema: { user, session, account, verification, rateLimit } }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user: u, url }) => {
      await sendEmail(u.email, "Reset your DRUK password", `Hello ${u.name},\n\nUse this link within an hour to choose a new password:\n${url}\n\nIf you did not ask for this, you can ignore this email.`, url);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user: u, url }) => {
      await sendEmail(u.email, "Confirm your email for DRUK", `Hello ${u.name},\n\nPlease confirm this is your email:\n${url}`, url);
    },
  },

  session: {
    expiresIn: 60 * DAY,
    updateAge: DAY,
    freshAge: DAY,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/phone-number/send-otp": { window: 60, max: 3 },
      "/phone-number/verify": { window: 60, max: 10 },
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 10 * 60, max: 5 },
      "/request-password-reset": { window: 10 * 60, max: 3 },
    },
  },

  // names are tidied and capped however they arrive (sign-up, profile, phone sign-in)
  databaseHooks: {
    user: {
      create: { before: async (u) => ({ data: { ...u, name: tidyName(u.name) } }) },
      update: { before: async (u) => ({ data: "name" in u && typeof u.name === "string" ? { ...u, name: tidyName(u.name) } : u }) },
    },
  },

  advanced: {
    cookiePrefix: "hb",
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },

  plugins: [
    phoneNumber({
      otpLength: 6,
      expiresIn: 5 * 60,
      allowedAttempts: 5,
      phoneNumberValidator: (p) => isIndianMobile(p),
      sendOTP: async ({ phoneNumber: p, code }) => {
        await sendOtpSms(p, code);
      },
      signUpOnVerification: {
        getTempEmail: (p) => phoneEmail(p),
        getTempName: () => "",
      },
    }),
    admin({ defaultRole: "customer", adminRoles: ["admin"] }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
