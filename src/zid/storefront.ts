// The real catalogue, read live from a Zid store through Zid's public storefront API
// (`Role: Customer` + `Store-Id`, no token). Orders and customers still need a verified
// partner app, so they stay on the Zid-shaped mock.
import type { ZidProduct } from "./client";

type StorefrontProduct = { id: string; sku: string; name: string; price: number; sale_price: number | null; quantity: number | null; is_infinite: boolean; currency: string };

const CACHE_MS = 20_000;
let cache: { at: number; products: ZidProduct[] } | null = null;

// The demo's real Zid development store. Set ZID_STORE_ID=none to use the mock catalogue.
const DEMO_STORE = { id: "3318732", storefront: "https://w8tofo.zid.store" };
export const liveStoreId = () => (process.env.ZID_STORE_ID === "none" ? null : process.env.ZID_STORE_ID || DEMO_STORE.id);
export const storefrontUrl = () => process.env.ZID_STOREFRONT_URL || (liveStoreId() === DEMO_STORE.id ? DEMO_STORE.storefront : null);

async function fetchAll(storeId: string, language: "en" | "ar"): Promise<StorefrontProduct[]> {
  const res = await fetch("https://api.zid.sa/v1/products/?page_size=100", {
    headers: { "Store-Id": storeId, Role: "Customer", "Accept-Language": language, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Zid storefront returned ${res.status}`);
  return ((await res.json()) as { results: StorefrontProduct[] }).results;
}

export async function liveCatalog(): Promise<ZidProduct[]> {
  const storeId = liveStoreId();
  if (!storeId) return [];
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.products;
  const [en, ar] = await Promise.all([fetchAll(storeId, "en"), fetchAll(storeId, "ar")]);
  const arById = new Map(ar.map((p) => [p.id, p.name]));
  const products = en.map((p) => ({
    id: p.id, sku: p.sku, name: { en: p.name, ar: arById.get(p.id) ?? p.name },
    price: p.price, sale_price: p.sale_price, quantity: p.quantity ?? 0, is_infinite: p.is_infinite, currency: p.currency || "SAR",
  }));
  cache = { at: Date.now(), products };
  return products;
}

const norm = (s: string) => s.toLowerCase().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}\s]/gu, " ");

// Zid's storefront `search` parameter doesn't filter in customer mode, so match words here.
export async function searchLive(query: string): Promise<ZidProduct[]> {
  const words = norm(query).split(/\s+/).filter((w) => w.length > 1 && !["ml", "مل", "the", "of"].includes(w));
  const all = await liveCatalog();
  const score = (p: ZidProduct) => { const hay = norm(`${p.name.en} ${p.name.ar} ${p.sku}`); return words.filter((w) => hay.includes(w)).length; };
  return all.map((p) => [p, score(p)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p);
}
