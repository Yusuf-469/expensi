import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres compiled to WebAssembly) only runs in the browser, so keep it out of the server bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
