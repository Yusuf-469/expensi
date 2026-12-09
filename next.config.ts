import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres compiled to WebAssembly) only runs in the browser, so keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  webpack: (config, { webpack, isServer }) => {
    // PGlite imports node:* modules only inside its Node-only branch; the browser bundle cannot resolve that scheme.
    if (!isServer) config.plugins.push(new webpack.IgnorePlugin({ resourceRegExp: /^node:/ }));
    return config;
  },
};

export default nextConfig;
