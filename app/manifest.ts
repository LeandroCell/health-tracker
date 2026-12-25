import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Health Tracker",
    short_name: "Tracker",
    description: "Gesundheitsdaten für zwei",
    lang: "de",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [
      { src: "/symbole/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/symbole/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/symbole/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
