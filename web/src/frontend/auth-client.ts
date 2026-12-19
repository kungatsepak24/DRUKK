"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient, phoneNumberClient } from "better-auth/client/plugins";

/** The browser side of sign-in. Same origin, so no URL is needed. */
export const authClient = createAuthClient({
  plugins: [phoneNumberClient(), adminClient()],
});

export const { useSession, signOut } = authClient;
