import type { MetadataRoute } from "next";

export default function manifest(): NextRouteManifest {
  return {
    name: "Handshake Chain — Daily Connection Puzzle",
    short_name: "Handshake",
    description:
      "Connect two famous figures each day through real historical handshakes and meetings.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F3EA",
    theme_color: "#171412",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}

type NextRouteManifest = MetadataRoute.Manifest;
