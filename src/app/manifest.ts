import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "nomono", short_name: "nomono", description: "Your own audiobooks, on every device, online or off.",
    start_url: "/library", display: "standalone", background_color: "#ede4d3", theme_color: "#ede4d3",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
