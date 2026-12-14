import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El POS es 100% dinámico y autenticado; no usamos Cache Components por ahora.
  transpilePackages: ["@hog/core"],
  serverExternalPackages: ["pg"],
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
