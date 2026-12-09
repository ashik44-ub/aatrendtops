import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Security headers on every response. These three are safe for the
  // store as-is (no framing, no MIME sniffing, no referrer leaking).
  // A Content-Security-Policy is deliberately NOT set here: the store
  // runs inline scripts (Next.js), the Meta Pixel and Google sign-in,
  // so a strict CSP needs nonce plumbing and a full regression pass
  // before it can be enforced without breaking checkout or login.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
