export const SITE = {
  name: "Off Hold",
  url: process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://offhold-nine.vercel.app"),
  repo: "https://github.com/SudeepGowda55/offhold",
  tagline: "Every \"where is my order?\" call, answered",
  description:
    "Off Hold is a voice support agent for Zid stores. A shopper calls, it finds them by phone number, reads the live order from Zid's Merchant API, answers stock questions and cancels only new orders.",
};

export const OG_IMAGE = { url: "/og.png", width: 1200, height: 627, alt: "Off Hold: a voice support agent for Zid stores" };

export function pageMeta(path: string, title: string, description: string) {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title} · ${SITE.name}`, description, url: path, siteName: SITE.name, images: [OG_IMAGE], type: "website" as const },
    twitter: { card: "summary_large_image" as const, title: `${title} · ${SITE.name}`, description, images: [OG_IMAGE.url] },
  };
}
