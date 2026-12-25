import path from "node:path";
import type { NextConfig } from "next";

const root = path.join(import.meta.dirname, "..");
const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
];

export default {
  poweredByHeader: false,
  agentRules: false,
  outputFileTracingRoot: root,
  turbopack: { root },
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: { "/**": ["./src/assets/*", "./public/art.webp"] },
  headers: async () => [
    { source: "/:path*", headers },
    { source: "/:file(art|shadow).webp", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
  ],
} satisfies NextConfig;
