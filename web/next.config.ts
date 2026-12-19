import type { NextConfig } from "next";

/** Headers every page carries: no framing by other sites, no MIME sniffing, a strict referrer, no stray device access. */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // payment: this site, and Razorpay's payment window (online payments)
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com"), otp-credentials=(self)' },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // the database applies its own migrations on first use (src/database/index.ts); ship the SQL files with every server function
  outputFileTracingIncludes: { "/**": ["./src/database/migrations/**/*"] },
  // the embedded PostgreSQL and the Postgres client run as plain Node packages on the server
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
