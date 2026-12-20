import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.devcatalyst.in",
      },
    ],
  },
};

export default nextConfig;
