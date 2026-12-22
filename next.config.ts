import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Die App ist nur für uns beide und soll in keiner Suche auftauchen.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default nextConfig;
