"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/frontend/auth-client";
import { Button, Field, Notice } from "@/frontend/components/ui/Form";

/** The page the reset email links to: one new password, then straight back to the account. */
export default function ResetPassword() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!token)
    return (
      <div>
        <h1 className="font-royal text-4xl uppercase italic">Link expired</h1>
        <p className="mt-4 text-sm text-ink/60">This reset link is missing or no longer valid. Ask for a new one from the sign-in page.</p>
        <Link href="/account" className="dr-link mt-8 inline-block text-[0.7rem] uppercase tracking-[0.3em]">
          Back to sign in
        </Link>
      </div>
    );

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const { error } = await authClient.resetPassword({ newPassword: password, token });
        setBusy(false);
        if (error) return setErr(error.code === "INVALID_TOKEN" ? "This link has expired. Please ask for a new one." : error.message || "Could not reset the password.");
        setDone(true);
      }}
      className="space-y-8"
    >
      <h1 className="font-royal text-4xl uppercase italic">A new password</h1>
      {done ? (
        <>
          <Notice kind="ok" tone="light">
            Your password is changed, and every other device has been signed out.
          </Notice>
          <Link href="/account" className="dr-oval inline-flex">
            Sign in
          </Link>
        </>
      ) : (
        <>
          <Field tone="light" label="New password" type="password" name="new-password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus hint="At least 8 characters." />
          {err && <Notice tone="light">{err}</Notice>}
          <Button busy={busy} variant="ink" className="w-full">
            Save new password
          </Button>
        </>
      )}
    </form>
  );
}
