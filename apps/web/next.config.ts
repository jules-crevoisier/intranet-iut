import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permet de lancer une seconde instance de développement (aperçu) sans partager le dossier .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  transpilePackages: ["@nexus/db"],
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "mammoth", "pdf-parse"],
  partialPrefetching: true,
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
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
