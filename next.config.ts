import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Lets an iPhone or iPad on the same Wi-Fi load the dev server.
const lan = Object.values(networkInterfaces()).flat()
  .filter((n) => n?.family === "IPv4" && !n.internal).map((n) => n!.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: lan,
  // The badge sits right on top of the player.
  devIndicators: false,
  experimental: { optimizePackageImports: ["@phosphor-icons/react"] },
  redirects: async () => [{ source: "/", destination: "/library", permanent: false }],
  // The worker that keeps the app offline must never be stale itself.
  headers: async () => [{ source: "/sw.js", headers: [{ key: "cache-control", value: "no-cache" }] }],
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
