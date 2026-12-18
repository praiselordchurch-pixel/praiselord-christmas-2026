import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "頌主聖誕2026",
    short_name: "頌主聖誕樹",
    description: "魔法拍貼 × 點亮頌主堂聖誕樹",
    start_url: "/",
    display: "standalone",
    background_color: "#064e3b",
    theme_color: "#064e3b",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
