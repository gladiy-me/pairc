import type { NextConfig } from "next";
import { HOST_REDIRECTS } from "./src/lib/hostRedirect";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: {
    "/*": ["./migrations/**/*"],
  },
  devIndicators: false,
  async redirects() {
    return HOST_REDIRECTS;
  },
};

export default nextConfig;
