// The mock Zid back end. Route handlers under app/mock/zid call these; Off Hold itself never does.
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { sql, tx } from "@/lib/db";
import { CUSTOMERS, ORDERS, PAYMENT_NAMES, PRODUCTS, STORE_NAME } from "./seed";

export const STATUS_NAMES: Record<string, string> = {
  new: "New",
  preparing: "Preparing",
  ready: "Ready",
  indelivery: "In delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// Spellings used across Zid's docs for the same statuses.
const STATUS_ALIASES: Record<string, string> = { inDelivery: "indelivery", canceled: "cancelled" };
export const normaliseStatus = (s: string) => STATUS_ALIASES[s] ?? s;

const ALLOWED_MOVES: Record<string, string[]> = {
  new: ["preparing", "ready", "cancelled"],
  preparing: ["ready", "indelivery", "cancelled", "new"],
  ready: ["indelivery", "delivered", "cancelled", "preparing"],
  indelivery: ["delivered", "ready"],
  delivered: [],
  cancelled: [],
};

export type StoreRow = { id: number; name: string; manager_token: string };
export type OrderRow = {
  id: number; store_id: number; code: string; customer_id: number; status: string; payment_method: string; payment_status: string;
  shipping: Record<string, unknown>; products: Record<string, unknown>[]; order_total: string; histories: Record<string, unknown>[];
  created_at: Date; updated_at: Date;
};
type CustomerRow = { id: number; name: string; mobile: string; email: string; language: string; created_at: Date };
type ProductRow = { id: string; sku: string; name_en: string; name_ar: string; price: string; sale_price: string | null; quantity: number; is_infinite: boolean; category: string };

const hoursAgo = (now: number, h: number) => new Date(now - h * 3_600_000);
const money = (n: number | string) => Number(n).toFixed(2);

export async function createStore(): Promise<StoreRow> {
  await sql("DELETE FROM zid_stores WHERE created_at < now() - interval '2 days'");
  const now = Date.now();
  return tx(async (db) => {
    const token = randomBytes(24).toString("hex");
    const { rows: [store] } = await db.query<StoreRow>("INSERT INTO zid_stores (name, manager_token) VALUES ($1, $2) RETURNING id, name, manager_token", [STORE_NAME, token]);
    const productIds = new Map<string, { id: string; price: number; en: string; ar: string }>();
    for (const p of PRODUCTS) {
      const id = randomUUID();
      productIds.set(p.sku, { id, price: p.sale ?? p.price, en: p.en, ar: p.ar });
      await db.query(
        "INSERT INTO zid_products (id, store_id, sku, name_en, name_ar, price, sale_price, quantity, is_infinite, category) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, store.id, p.sku, p.en, p.ar, p.price, p.sale ?? null, p.qty, p.infinite ?? false, p.category],
      );
    }
    for (const c of CUSTOMERS) {
      await db.query("INSERT INTO zid_customers (id, store_id, name, mobile, email, language, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)", [c.id, store.id, c.name, c.mobile, c.email, c.language, hoursAgo(now, 2000)]);
    }
    for (const o of ORDERS) {
      const lines = o.items.map(({ sku, qty }) => {
        const p = productIds.get(sku)!;
        return { id: p.id, sku, name: p.en, name_ar: p.ar, quantity: qty, price: p.price, price_string: `${money(p.price)} SAR`, total: p.price * qty, total_string: `${money(p.price * qty)} SAR` };
      });
      const total = lines.reduce((s, l) => s + l.total, 0) + (o.payment === "zid_cod" ? 25 : 0);
      const created = hoursAgo(now, o.createdHoursAgo);
      const updated = hoursAgo(now, o.updatedHoursAgo);
      const histories = [{ order_status_name: "New", order_status_code: "new", comment: "Order has been created.", created_at: created.toISOString() }];
      if (o.status !== "new") histories.push({ order_status_name: STATUS_NAMES[o.status], order_status_code: o.status, comment: "Status changed by the store.", created_at: updated.toISOString() });
      const shipping = {
        method: {
          id: 7001, name: "Home delivery (demo courier)", code: "delivery", estimated_delivery_time: o.eta,
          tracking: { number: ["indelivery", "delivered", "ready"].includes(o.status) ? `DEMO${o.id}SA` : null, status: o.status === "indelivery" ? "out_for_delivery" : null, url: null },
        },
        address: { formatted_address: `${o.city} (fake address)`, city: { id: 1, name: o.city }, country: { id: 184, name: "Saudi Arabia" } },
      };
      await db.query(
        `INSERT INTO zid_orders (id, store_id, code, customer_id, status, payment_method, payment_status, shipping, products, order_total, histories, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [o.id, store.id, randomBytes(5).toString("hex"), o.customer, o.status, o.payment,
          o.payment === "zid_cod" && o.status !== "delivered" ? "pending" : o.status === "cancelled" ? "voided" : "paid",
          shipping, JSON.stringify(lines), total, JSON.stringify(histories), created, updated],
      );
    }
    return store;
  });
}

export async function storeByToken(token: string | null): Promise<StoreRow | null> {
  if (!token) return null;
  const [store] = await sql<StoreRow>("SELECT id, name, manager_token FROM zid_stores WHERE manager_token = $1", [token]);
  return store ?? null;
}

async function orderCounts(storeId: number): Promise<Map<number, { count: number; last: Date | null }>> {
  const rows = await sql<{ customer_id: number; n: string; last: Date }>("SELECT customer_id, count(*) n, max(created_at) last FROM zid_orders WHERE store_id = $1 GROUP BY customer_id", [storeId]);
  return new Map(rows.map((r) => [r.customer_id, { count: Number(r.n), last: r.last }]));
}

function customerJson(c: CustomerRow, counts?: { count: number; last: Date | null }) {
  return {
    id: c.id, name: c.name, email: c.email, mobile: c.mobile, gender: null, birth_date: null, verified: true, is_active: true, is_cod_enabled: true,
    type: "individual", business_name: null, tax_number: null, commercial_registration: null, source: "store", points: null,
    order_total_payments: null, last_order_date: counts?.last?.toISOString() ?? null, created_at: c.created_at.toISOString(), updated_at: c.created_at.toISOString(),
    city: null, nickname: c.name.split(" ")[0], pivotEmail: c.email, pivotMobile: c.mobile, order_counts: counts?.count ?? 0,
  };
}

const digits = (s: string) => s.replace(/\D/g, "");

export async function listCustomers(storeId: number, q: { telephone?: string | null; search_term?: string | null; page: number; per_page: number }) {
  let rows = await sql<CustomerRow>("SELECT id, name, mobile, email, language, created_at FROM zid_customers WHERE store_id = $1 ORDER BY id", [storeId]);
  if (q.telephone) {
    // Zid matches a country code or a full number; normalise 05xxxxxxxx to 9665xxxxxxxx.
    let t = digits(q.telephone);
    if (t.startsWith("05")) t = `966${t.slice(1)}`;
    rows = rows.filter((c) => (t.length <= 4 ? c.mobile.startsWith(t) : c.mobile === t));
  }
  if (q.search_term) rows = rows.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(q.search_term!.toLowerCase()));
  const counts = await orderCounts(storeId);
  const page = rows.slice((q.page - 1) * q.per_page, q.page * q.per_page);
  return { customers: page.map((c) => customerJson(c, counts.get(c.id))), grand_total: rows.length };
}

export async function getCustomer(storeId: number, id: number) {
  const [c] = await sql<CustomerRow>("SELECT id, name, mobile, email, language, created_at FROM zid_customers WHERE store_id = $1 AND id = $2", [storeId, id]);
  return c ? customerJson(c, (await orderCounts(storeId)).get(c.id)) : null;
}

export async function orderJson(o: OrderRow, store: StoreRow) {
  const [c] = await sql<CustomerRow>("SELECT id, name, mobile, email, language, created_at FROM zid_customers WHERE store_id = $1 AND id = $2", [store.id, o.customer_id]);
  return {
    id: o.id, invoice_number: o.id, code: o.code, store_id: store.id, store_name: store.name,
    order_status: { name: STATUS_NAMES[o.status], code: o.status },
    display_status: { code: o.status, name: STATUS_NAMES[o.status] },
    currency_code: "SAR",
    customer: c ? { id: c.id, name: c.name, email: c.email, mobile: c.mobile, note: "", verified: 1, type: "individual" } : null,
    is_guest_customer: 0,
    order_total: money(o.order_total), order_total_string: `${money(o.order_total)} SAR`,
    payment_status: o.payment_status,
    source: "Store", source_code: "catalog",
    created_at: o.created_at.toISOString().replace("T", " ").slice(0, 19),
    updated_at: o.updated_at.toISOString().replace("T", " ").slice(0, 19),
    requires_shipping: true,
    shipping: o.shipping,
    payment: { method: { name: PAYMENT_NAMES[o.payment_method as keyof typeof PAYMENT_NAMES], code: o.payment_method, type: o.payment_method } },
    products: o.products, products_count: o.products.length,
    histories: o.histories,
    language: c?.language ?? "en",
  };
}

const ORDER_COLS = "id, store_id, code, customer_id, status, payment_method, payment_status, shipping, products, order_total, histories, created_at, updated_at";

export async function listOrders(store: StoreRow, q: { customer_id?: number; order_status?: string; page: number; per_page: number }) {
  const where = ["store_id = $1"];
  const params: unknown[] = [store.id];
  if (q.customer_id) { params.push(q.customer_id); where.push(`customer_id = $${params.length}`); }
  if (q.order_status) { params.push(normaliseStatus(q.order_status)); where.push(`status = $${params.length}`); }
  const rows = await sql<OrderRow>(`SELECT ${ORDER_COLS} FROM zid_orders WHERE ${where.join(" AND ")} ORDER BY created_at DESC`, params);
  const page = rows.slice((q.page - 1) * q.per_page, q.page * q.per_page);
  const perStatus: Record<string, number> = {};
  for (const r of rows) perStatus[r.status] = (perStatus[r.status] ?? 0) + 1;
  return { orders: await Promise.all(page.map((o) => orderJson(o, store))), grand_total: rows.length, total_order_count: page.length, total_order_count_per_status: perStatus };
}

export async function getOrder(store: StoreRow, id: number): Promise<OrderRow | null> {
  const [o] = await sql<OrderRow>(`SELECT ${ORDER_COLS} FROM zid_orders WHERE store_id = $1 AND id = $2`, [store.id, id]);
  return o ?? null;
}

export class StatusChangeError extends Error {}

export async function changeOrderStatus(store: StoreRow, id: number, next: string, comment: string | null): Promise<OrderRow> {
  const target = normaliseStatus(next);
  if (!STATUS_NAMES[target]) throw new StatusChangeError(`Unknown order status: ${next}`);
  const order = await tx(async (db) => {
    const { rows: [o] } = await db.query<OrderRow>(`SELECT ${ORDER_COLS} FROM zid_orders WHERE store_id = $1 AND id = $2 FOR UPDATE`, [store.id, id]);
    if (!o) return null;
    if (!ALLOWED_MOVES[o.status].includes(target)) throw new StatusChangeError(`Order ${id} can't move from ${o.status} to ${target}.`);
    const now = new Date();
    const histories = [...o.histories, { order_status_name: STATUS_NAMES[target], order_status_code: target, comment: comment ?? "", created_at: now.toISOString() }];
    const shipping = structuredClone(o.shipping) as { method: { tracking: Record<string, unknown>; estimated_delivery_time: string | null } };
    if (target === "indelivery") Object.assign(shipping.method, { estimated_delivery_time: "Today, by 9 pm", tracking: { number: `DEMO${id}SA`, status: "out_for_delivery", url: null } });
    if (target === "delivered") shipping.method.tracking.status = "delivered";
    const { rows: [u] } = await db.query<OrderRow>(
      `UPDATE zid_orders SET status = $3, histories = $4, shipping = $5, updated_at = $6,
         payment_status = CASE WHEN $3 = 'cancelled' AND payment_status = 'pending' THEN 'voided' WHEN $3 = 'delivered' THEN 'paid' ELSE payment_status END
       WHERE store_id = $1 AND id = $2 RETURNING ${ORDER_COLS}`,
      [store.id, id, target, JSON.stringify(histories), shipping, now],
    );
    return u;
  });
  if (!order) throw new StatusChangeError(`Order ${id} not found.`);
  await deliver(store, "order.status.update", order);
  return order;
}

export async function searchProducts(storeId: number, q: { search?: string | null; page: number; page_size: number }) {
  let rows = await sql<ProductRow>("SELECT id, sku, name_en, name_ar, price, sale_price, quantity, is_infinite, category FROM zid_products WHERE store_id = $1 ORDER BY name_en", [storeId]);
  if (q.search) {
    const words = q.search.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    rows = rows.filter((p) => {
      const hay = `${p.name_en} ${p.name_ar} ${p.category} ${p.sku}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }
  const results = rows.slice((q.page - 1) * q.page_size, q.page * q.page_size).map((p) => ({
    id: p.id, product_class: null, sku: p.sku, parent_id: null,
    name: { en: p.name_en, ar: p.name_ar }, price: Number(p.price), sale_price: p.sale_price === null ? null : Number(p.sale_price),
    formatted_price: ` SAR ${money(p.price)}`, formatted_sale_price: p.sale_price === null ? null : ` SAR ${money(p.sale_price)}`,
    currency: "SAR", currency_symbol: " SAR ", quantity: p.quantity, is_infinite: p.is_infinite, is_draft: false,
    categories: [{ name: { en: p.category, ar: p.category } }], structure: "standalone", store_id: storeId,
  }));
  return { count: rows.length, next: null, previous: null, results };
}

export async function createWebhook(storeId: number, body: { event: string; target_url: string; original_id: string | number; conditions?: Record<string, unknown> | null; username?: string; password?: string }) {
  const id = randomUUID();
  await sql("INSERT INTO zid_webhooks (id, store_id, event, target_url, original_id, conditions, username, password) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    [id, storeId, body.event, body.target_url, String(body.original_id), body.conditions ?? {}, body.username ?? null, body.password ?? null]);
  return { id, event: body.event, target_url: body.target_url, conditions: body.conditions ?? {}, original_id: String(body.original_id), subscriber: "offhold" };
}

type WebhookRow = { id: string; event: string; target_url: string; conditions: Record<string, string>; username: string | null; password: string | null };

async function post(w: WebhookRow, body: unknown): Promise<number> {
  const raw = JSON.stringify(body);
  const headers: Record<string, string> = { "content-type": "application/json", "webhook-event": w.event };
  if (w.password) headers["x-signature"] = createHmac("sha256", w.password).update(raw).digest("hex");
  if (w.username) headers.authorization = `Basic ${Buffer.from(`${w.username}:${w.password ?? ""}`).toString("base64")}`;
  try {
    const res = await fetch(w.target_url, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(8000) });
    return res.status;
  } catch {
    return 0;
  }
}

// Sends the event to every matching subscription, as Zid does after a status change.
export async function deliver(store: StoreRow, event: string, order: OrderRow) {
  const hooks = await sql<WebhookRow>("SELECT id, event, target_url, conditions, username, password FROM zid_webhooks WHERE store_id = $1 AND event = $2", [store.id, event]);
  const body = await orderJson(order, store);
  for (const w of hooks) {
    const c = w.conditions ?? {};
    if (c.status && normaliseStatus(c.status) !== order.status) continue;
    if (c.payment_method && c.payment_method !== body.payment.method.name) continue;
    const status = await post(w, body);
    await sql("INSERT INTO zid_webhook_deliveries (store_id, webhook_id, event, body, http_status) VALUES ($1,$2,$3,$4,$5)", [store.id, w.id, event, body, status]);
  }
}

// Mock-only: re-send the last delivery, like the retry button in Zid's partner dashboard webhook logs.
export async function redeliverLast(store: StoreRow): Promise<number | null> {
  const [d] = await sql<{ webhook_id: string; event: string; body: unknown }>("SELECT webhook_id, event, body FROM zid_webhook_deliveries WHERE store_id = $1 ORDER BY id DESC LIMIT 1", [store.id]);
  if (!d) return null;
  const [w] = await sql<WebhookRow>("SELECT id, event, target_url, conditions, username, password FROM zid_webhooks WHERE id = $1", [d.webhook_id]);
  const status = await post(w, d.body);
  await sql("INSERT INTO zid_webhook_deliveries (store_id, webhook_id, event, body, http_status) VALUES ($1,$2,$3,$4,$5)", [store.id, w.id, d.event, d.body, status]);
  return status;
}
