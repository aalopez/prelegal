import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export served by the FastAPI backend (backend/app/main.py).
  output: "export",
  // Emit login/index.html rather than login.html so StaticFiles(html=True)
  // can serve /login/ without custom routing.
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
