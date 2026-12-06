import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg"],
  experimental: {
    // Workbook uploads send ~100 KB of extracted data; leave headroom for bigger years.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
