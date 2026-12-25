import type { MetadataRoute } from "next";

/** Names the site and its icon for phones that put it on the home screen. */
export default function manifest(): MetadataRoute.Manifest {
  const icons = [192, 512].flatMap((size) => (["any", "maskable"] as const).map((purpose) => (
    { src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png", purpose })));
  return { name: "Kachee", short_name: "Kachee", start_url: "/", display: "browser", background_color: "#B4D5F7", theme_color: "#B4D5F7", icons };
}
