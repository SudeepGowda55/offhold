import type { ZidOrder, ZidOrderStatus, ZidProduct } from "@/zid/client";
import { ZidError } from "@/zid/client";

export function order(id: number, customerId: number, status: ZidOrderStatus, items = ["Royal Oud perfume, 50 ml"]): ZidOrder {
  return {
    id, code: `c${id}`, order_status: { code: status, name: status }, customer: { id: customerId, name: `Customer ${customerId}`, mobile: "966500000000" },
    order_total: "320.00", currency_code: "SAR", payment_status: "paid", payment: { method: { name: "Credit Card", code: "zid_credit_card" } },
    shipping: { method: { name: "Courier", estimated_delivery_time: "Today, by 9 pm", tracking: { number: null, status: null, url: null } }, address: { formatted_address: "Riyadh", city: { name: "Riyadh" } } },
    products: items.map((name, i) => ({ id: String(i), sku: `s${i}`, name, quantity: 1, price: 320, total: 320 })),
    histories: [], created_at: "2026-12-12 10:00:00", updated_at: "2026-12-12 10:00:00",
  };
}

export function fakeZid(orders: ZidOrder[], products: ZidProduct[] = []) {
  const writes: { id: number; status: string }[] = [];
  return {
    writes,
    listOrders: async (q: { customer_id?: number } = {}) => orders.filter((o) => !q.customer_id || o.customer?.id === q.customer_id),
    viewOrder: async (id: number) => orders.find((o) => o.id === id) ?? null,
    changeOrderStatus: async (id: number, status: ZidOrderStatus) => {
      const o = orders.find((x) => x.id === id);
      if (!o || o.order_status.code !== "new") throw new ZidError(422, "ERROR_VALIDATION", "can't move");
      o.order_status = { code: status, name: status };
      writes.push({ id, status });
      return o;
    },
    searchProducts: async (q: string) => products.filter((p) => p.name.en.toLowerCase().includes(q.toLowerCase())),
  };
}
