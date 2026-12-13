import type { MetadataRoute } from "next";
import { SITE } from "@/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/call", "/dashboard", "/how", "/proof"].map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: "weekly", priority: p === "/" ? 1 : 0.8 }));
}
