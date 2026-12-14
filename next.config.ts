import type { NextConfig } from "next";

/** Wallets and explorers fetch NFT metadata and images from their own sites: allow cross-origin reads. */
const PUBLIC_METADATA = ["/api/meta/:path*", "/api/og/:path*", "/api/collection", "/apple-icon", "/icon.svg"];

const nextConfig: NextConfig = {
  async headers() {
    return PUBLIC_METADATA.map((source) => ({
      source,
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Access-Control-Allow-Methods", value: "GET, HEAD, OPTIONS" },
      ],
    }));
  },
  /* config options here */
  cacheComponents: true,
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
