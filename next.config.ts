import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["pg"],
  outputFileTracingIncludes: { "/**": ["./db/schema.sql"] },
};

export default config;
