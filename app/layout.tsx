import type { Metadata, Viewport } from "next";
import { Shell } from "../ui/rahmen";
import "./globals.css";

export const metadata: Metadata = {
  title: "Health Tracker",
  description: "Gesundheitsdaten für zwei",
  // Auf dem Home-Bildschirm „Tracker“, damit man die App nicht mit Apple Health verwechselt.
  appleWebApp: { capable: true, title: "Tracker", statusBarStyle: "default" },
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
