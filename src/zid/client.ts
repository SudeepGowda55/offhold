// A small typed client for the parts of Zid's Merchant API that Off Hold uses.
// It talks HTTP to ZID_BASE_URL (api.zid.sa in production, the bundled mock otherwise).
import { publicOrigin } from "@/lib/origin";
import { liveStoreId, searchLive } from "./storefront";

export type ZidOrderStatus = "new" | "preparing" | "ready" | "indelivery" | "delivered" | "cancelled";

export type ZidCustomer = { id: number; name: string; mobile: string; email: string; order_counts: number };

export type ZidOrderLine = { id: string; sku: string; name: string; name_ar?: string; quantity: number; price: number; total: number };

export type ZidOrder = {
  id: number;
  code: string;
  order_status: { name: string; code: ZidOrderStatus };
  customer: { id: number; name: string; mobile: string } | null;
  order_total: string;
  currency_code: string;
  payment_status: string;
  payment: { method: { name: string; code: string } };
  shipping: {
    method: { name: string; estimated_delivery_time: string | null; tracking: { number: string | null; status: string | null; url: string | null } };
    address: { formatted_address: string; city: { name: string } };
  };
  products: ZidOrderLine[];
  histories: { order_status_name: string; order_status_code?: string; comment: string; created_at: string }[];
  created_at: string;
  updated_at: string;
  language?: string;
};

export type ZidProduct = {
  id: string;
  sku: string;
  name: { en: string; ar: string };
  price: number;
  sale_price: number | null;
  quantity: number;
  is_infinite: boolean;
  currency: string;
};

export class ZidError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export const zidBaseUrl = () => (process.env.ZID_BASE_URL || `${publicOrigin()}/mock/zid`).replace(/\/$/, "");

export class ZidClient {
  constructor(
    private readonly managerToken: string,
    private readonly baseUrl = zidBaseUrl(),
    private readonly partnerToken = process.env.ZID_TOKEN || "mock-partner-token",
    private readonly language: "en" | "ar" = "en",
  ) {}

  private async request<T>(method: "GET" | "POST", path: string, query?: Record<string, string | number | undefined>, body?: unknown): Promise<T> {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.partnerToken}`,
        "X-Manager-Token": this.managerToken,
        "Accept-Language": this.language,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { message?: { code?: string; description?: string } };
    if (!res.ok) throw new ZidError(res.status, json.message?.code ?? "HTTP_ERROR", json.message?.description ?? `Zid returned ${res.status}`);
    return json as T;
  }

  async findCustomersByPhone(telephone: string): Promise<ZidCustomer[]> {
    const r = await this.request<{ customers: ZidCustomer[] }>("GET", "/v1/managers/store/customers", { telephone, page: 1, per_page: 5 });
    return r.customers;
  }

  async listOrders(q: { customer_id?: number; order_status?: string; page?: number; per_page?: number } = {}): Promise<ZidOrder[]> {
    const r = await this.request<{ orders: ZidOrder[] }>("GET", "/v1/managers/store/orders", { payload_type: "default", page: 1, per_page: 50, ...q });
    return r.orders;
  }

  async viewOrder(id: number): Promise<ZidOrder | null> {
    try {
      return (await this.request<{ order: ZidOrder }>("GET", `/v1/managers/store/orders/${id}/view`)).order;
    } catch (err) {
      if (err instanceof ZidError && err.status === 404) return null;
      throw err;
    }
  }

  async changeOrderStatus(id: number, order_status: ZidOrderStatus, comment: string): Promise<ZidOrder> {
    return (await this.request<{ order: ZidOrder }>("POST", `/v1/managers/store/orders/${id}/change-order-status`, undefined, { order_status, comment })).order;
  }

  // With ZID_STORE_ID set, products come live from that real Zid store.
  async searchProducts(search: string): Promise<ZidProduct[]> {
    if (liveStoreId()) return searchLive(search);
    return (await this.request<{ results: ZidProduct[] }>("GET", "/v1/products/", { search, page: 1, page_size: 8 })).results;
  }

  async createWebhook(body: { event: string; target_url: string; original_id: string; conditions?: Record<string, string>; username: string; password: string }) {
    return this.request<{ webhook: { id: string } }>("POST", "/v1/managers/webhooks", undefined, body);
  }
}
