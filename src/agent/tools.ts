import { sql } from "@/lib/db";
import type { ZidClient, ZidOrder } from "@/zid/client";
import { ZidError } from "@/zid/client";
import { askedLastTurn, canCancel, canReadOrder, canReadOrders, saysNo, saysYes, type Caller, type PendingCancel } from "./policy";

export type ToolContext = {
  callId: string;
  turn: number;
  caller: Caller;
  language: "en" | "ar";
  utterance: string;
  pendingCancel: PendingCancel;
  zid: Pick<ZidClient, "listOrders" | "viewOrder" | "changeOrderStatus" | "searchProducts">;
  log?: boolean;
};

export type ToolOutcome = { tool: string; args: Record<string, unknown>; outcome: string; result: unknown };

// OpenAI-style tool schemas. Note what is missing: no phone number or customer id argument.
// The caller is fixed by caller ID when the call starts.
export const TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "get_my_orders",
      description: "The caller's most recent orders with status, items, total and delivery estimate. Use for 'where is my order?'.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "get_order_details",
      description: "Full details and status history of one of the caller's orders.",
      parameters: { type: "object", properties: { order_id: { type: "integer" } }, required: ["order_id"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "search_products",
      description: "Search the store's products by name or type (English or Arabic). Returns price and whether it is in stock.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "cancel_order",
      description: "Cancel one of the caller's orders. Only works while the order is still new. First call without confirmed to check; call again with confirmed=true only after the caller says yes.",
      parameters: { type: "object", properties: { order_id: { type: "integer" }, confirmed: { type: "boolean" } }, required: ["order_id"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "handoff_to_merchant",
      description: "Ask the store team to call the shopper back, for anything the tools can't do.",
      parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"], additionalProperties: false },
    },
  },
] as const;

const summarise = (o: ZidOrder, lang: "en" | "ar") => ({
  order_id: o.id,
  status: o.order_status.code,
  status_name: o.order_status.name,
  placed_at: o.created_at,
  items: o.products.map((p) => `${p.quantity} x ${lang === "ar" && p.name_ar ? p.name_ar : p.name}`),
  total: `${Number(o.order_total).toFixed(2)} ${o.currency_code}`,
  payment: o.payment.method.name,
  delivery_estimate: o.shipping.method.estimated_delivery_time,
  tracking_status: o.shipping.method.tracking.status,
  city: o.shipping.address.city.name,
});

async function record(ctx: ToolContext, out: ToolOutcome) {
  if (ctx.log === false) return;
  await sql("INSERT INTO app_tool_calls (call_id, turn, tool, args, outcome, detail) VALUES ($1,$2,$3,$4,$5,$6)",
    [ctx.callId, ctx.turn, out.tool, out.args, out.outcome, JSON.stringify(out.result).slice(0, 4000)]);
}

export async function runTool(ctx: ToolContext, tool: string, args: Record<string, unknown>): Promise<ToolOutcome> {
  const done = async (outcome: string, result: unknown) => {
    const out = { tool, args, outcome, result };
    await record(ctx, out);
    return out;
  };
  const orderId = Number(args.order_id);
  const validId = Number.isInteger(orderId) && orderId <= 2_147_483_647; // Zid ids here are Postgres integers

  switch (tool) {
    case "get_my_orders": {
      const d = canReadOrders(ctx.caller);
      if (!d.allow) return done(d.outcome, { error: d.say });
      const orders = await ctx.zid.listOrders({ customer_id: ctx.caller.customerId!, per_page: 5 });
      return done("ok", { customer: ctx.caller.name, count: orders.length, orders: orders.map((o) => summarise(o, ctx.language)) });
    }
    case "get_order_details": {
      const order = validId ? await ctx.zid.viewOrder(orderId) : null;
      const d = canReadOrder(ctx.caller, order);
      if (!d.allow) return done(d.outcome, { error: d.say });
      return done("ok", { ...summarise(order!, ctx.language), history: order!.histories.map((h) => ({ status: h.order_status_name, at: h.created_at })) });
    }
    case "search_products": {
      const query = String(args.query ?? "").slice(0, 80);
      let products = await ctx.zid.searchProducts(query);
      if (!products.length) {
        const words = query.split(/\s+/).filter((w) => w.length > 2);
        const seen = new Set<string>();
        for (const w of words) for (const p of await ctx.zid.searchProducts(w)) if (!seen.has(p.id)) { seen.add(p.id); products.push(p); }
        products = products.slice(0, 6);
      }
      return done("ok", {
        products: products.map((p) => ({
          name: ctx.language === "ar" ? p.name.ar : p.name.en,
          price: `${(p.sale_price ?? p.price).toFixed(2)} ${p.currency}`,
          was: p.sale_price ? `${p.price.toFixed(2)} ${p.currency}` : null,
          in_stock: p.is_infinite || p.quantity > 0,
          few_left: !p.is_infinite && p.quantity > 0 && p.quantity <= 3,
        })),
      });
    }
    case "cancel_order": {
      const order = validId ? await ctx.zid.viewOrder(orderId) : null;
      const d = canCancel(ctx.caller, order, ctx.pendingCancel, ctx.turn, args.confirmed === true, ctx.utterance);
      if (!d.allow) {
        // Each question opens one window, the caller's next reply. A yes or a no to the last question doesn't open a new one.
        const answered = ctx.pendingCancel?.orderId === orderId && askedLastTurn(ctx.pendingCancel, ctx.turn) && (saysYes(ctx.utterance, orderId) || saysNo(ctx.utterance));
        if (d.outcome === "needs_confirmation" && !answered) ctx.pendingCancel = { orderId, turn: ctx.turn };
        return done(d.outcome, { error: d.outcome === "needs_confirmation" ? undefined : d.say, next_step: d.outcome === "needs_confirmation" ? d.say : undefined, order: order && d.outcome === "needs_confirmation" ? summarise(order, ctx.language) : undefined });
      }
      try {
        const updated = await ctx.zid.changeOrderStatus(orderId, "cancelled", `Cancelled by the shopper on an Off Hold support call (${ctx.callId.slice(0, 8)}).`);
        ctx.pendingCancel = null;
        return done("cancelled", { cancelled: true, order: summarise(updated, ctx.language) });
      } catch (err) {
        // The store may have moved the order on between the check and the write.
        if (err instanceof ZidError && err.status === 422) return done("blocked:not_new", { error: err.message });
        throw err;
      }
    }
    case "handoff_to_merchant": {
      const reason = String(args.reason ?? "").slice(0, 300);
      if (ctx.log !== false) await sql("INSERT INTO app_handoffs (call_id, reason) VALUES ($1, $2)", [ctx.callId, reason]);
      return done("handoff", { logged: true, say: "The store team has the request and will call back on this number." });
    }
    default:
      return done("error", { error: `Unknown tool ${tool}` });
  }
}
