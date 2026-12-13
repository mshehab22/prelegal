import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: FastAPI serves the files in out/. Cache Components and
  // Partial Prefetching are not supported with static exports.
  output: "export",
  // Each page becomes <route>/index.html, which FastAPI's StaticFiles serves.
  trailingSlash: true,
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
