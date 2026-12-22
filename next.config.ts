import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Die App ist nur für uns beide und soll in keiner Suche auftauchen.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // Fremde Seiten dürfen die App nicht einbetten und so zu Klicks verleiten.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
