/**
 * Indian mobile numbers, one way everywhere: stored as +91 followed by ten digits starting 6–9.
 * Customers can type "98765 43210", "+91-98765-43210" or "098765 43210" — all become +919876543210.
 */
export function normalizeIndianMobile(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

export const isIndianMobile = (s: string) => /^\+91[6-9]\d{9}$/.test(s);

/** +919876543210 → "+91 98765 43210" */
export const formatIndianMobile = (s: string) => (isIndianMobile(s) ? `+91 ${s.slice(3, 8)} ${s.slice(8)}` : s);

/** the placeholder email a phone-only account carries until the customer adds a real one */
export const phoneEmail = (phone: string) => `${phone.replace(/\D/g, "")}@phone.druk.invalid`;
export const isPlaceholderEmail = (email: string) => email.endsWith("@phone.druk.invalid");
