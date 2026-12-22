export const SITE = {
  name: "Off Hold",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://offhold.sudeepgowda.tech",
  repo: "https://github.com/SudeepGowda55/offhold",
  tagline: "Every \"where is my order?\" call, answered",
  description:
    "Off Hold is a voice support agent for Zid stores. A shopper calls, it finds them by phone number, reads their order through a mock of Zid's Merchant API, answers price and stock questions live from a real Zid store, and cancels only new orders.",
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
