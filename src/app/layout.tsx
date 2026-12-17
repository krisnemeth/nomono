import type { Metadata, Viewport } from "next";
import { themeCss, themeScript } from "@/lib/themes";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "nomono", template: "%s · nomono" },
  description: "Your own audiobooks, on every device, online or off.",
  applicationName: "nomono",
  appleWebApp: { capable: true, title: "nomono", statusBarStyle: "default" },
  // iOS still reads the prefixed name when deciding to open without browser chrome.
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
