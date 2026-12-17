import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // A bare name, not a path: without it, iOS opens some other web app when you tap this one on the lock screen.
    // It's read when the app is added to the home screen. https://bugs.webkit.org/show_bug.cgi?id=267810
    id: "nomono", scope: "/",
    name: "nomono", short_name: "nomono", description: "Your own audiobooks, on every device, online or off.",
    start_url: "/library", display: "standalone", background_color: "#d6d8d7", theme_color: "#d6d8d7",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon-mono.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
    ],
  };
}
