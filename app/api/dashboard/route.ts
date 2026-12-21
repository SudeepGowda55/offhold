import { NextResponse, type NextRequest } from "next/server";
import { withSandbox } from "@/core/http";
import { notifyText } from "@/core/notify";
import { zidFor } from "@/core/sandbox";
import { sql } from "@/lib/db";
import { liveCatalog, liveStoreId, storefrontUrl } from "@/zid/storefront";

type CallRow = { id: string; caller_phone: string; customer_name: string | null; language: string | null; turns: number; started_at: Date; last_at: Date };
type ToolRow = { call_id: string; turn: number; tool: string; args: Record<string, unknown>; outcome: string; created_at: Date };
type LineRow = { call_id: string; role: string; text: string; created_at: Date };
type EventRow = { id: number; order_id: number; customer_id: number; status: string; payload: { shipping?: { method?: { estimated_delivery_time?: string | null } }; language?: string; customer?: { name?: string } }; received_at: Date };

// Intent comes from what the agent actually did, not from a guess about the words.
function intentOf(tools: ToolRow[]): string {
  const names = new Set(tools.map((t) => t.tool));
  if (names.has("cancel_order")) return "cancel";
  if (names.has("handoff_to_merchant")) return "handoff";
  if (names.has("get_my_orders") || names.has("get_order_details")) return "order status";
  if (names.has("search_products")) return "product question";
  return "other";
}

function outcomeOf(tools: ToolRow[]): string {
  if (tools.some((t) => t.outcome === "cancelled")) return "order cancelled";
  const blocked = tools.find((t) => t.outcome.startsWith("blocked"));
  if (blocked) return blocked.outcome.replace("blocked:", "blocked: ").replaceAll("_", " ");
  if (tools.some((t) => t.outcome === "handoff")) return "callback requested";
  if (tools.some((t) => t.outcome === "needs_confirmation")) return "waiting for a yes";
  return tools.length ? "answered" : "talking";
}

export const GET = (req: NextRequest) =>
  withSandbox(req, async (sandbox) => {
    const [catalog, orders, calls, tools, lines, events, handoffs, webhooks] = await Promise.all([
      liveCatalog().catch(() => []),
      zidFor(sandbox).listOrders({ per_page: 50 }),
      sql<CallRow>("SELECT id, caller_phone, customer_name, language, turns, started_at, last_at FROM app_calls WHERE sandbox_id = $1 ORDER BY started_at DESC LIMIT 20", [sandbox.id]),
      sql<ToolRow>("SELECT t.call_id, t.turn, t.tool, t.args, t.outcome, t.created_at FROM app_tool_calls t JOIN app_calls c ON c.id = t.call_id WHERE c.sandbox_id = $1 ORDER BY t.id", [sandbox.id]),
      sql<LineRow>("SELECT l.call_id, l.role, l.text, l.created_at FROM app_transcript l JOIN app_calls c ON c.id = l.call_id WHERE c.sandbox_id = $1 ORDER BY l.id", [sandbox.id]),
      sql<EventRow>("SELECT id, order_id, customer_id, status, payload, received_at FROM app_status_events WHERE sandbox_id = $1 ORDER BY id DESC LIMIT 30", [sandbox.id]),
      sql<{ call_id: string; reason: string; created_at: Date; customer_name: string | null; caller_phone: string }>(
        "SELECT h.call_id, h.reason, h.created_at, c.customer_name, c.caller_phone FROM app_handoffs h JOIN app_calls c ON c.id = h.call_id WHERE c.sandbox_id = $1 ORDER BY h.id DESC", [sandbox.id]),
      sql<{ verdict: string; n: string }>("SELECT verdict, count(*) n FROM app_webhook_log WHERE sandbox_id = $1 GROUP BY verdict", [sandbox.id]),
    ]);
    return NextResponse.json({
      store: "Oud House Demo (fake)",
      live: { storeId: liveStoreId(), storefront: storefrontUrl(), products: catalog.map((p) => ({ sku: p.sku, name: p.name.en, name_ar: p.name.ar, price: p.sale_price ?? p.price, in_stock: p.is_infinite || p.quantity > 0, quantity: p.is_infinite ? null : p.quantity })) },
      orders: orders.map((o) => ({
        id: o.id, status: o.order_status.code, status_name: o.order_status.name, customer: o.customer?.name ?? "", total: Number(o.order_total),
        items: o.products.map((p) => `${p.quantity} x ${p.name}`).join(", "), payment: o.payment.method.name, eta: o.shipping.method.estimated_delivery_time,
        created_at: o.created_at, updated_at: o.updated_at,
      })),
      calls: calls.map((c) => {
        const t = tools.filter((x) => x.call_id === c.id);
        return { ...c, intent: intentOf(t), outcome: outcomeOf(t), tools: t.map(({ turn, tool, args, outcome }) => ({ turn, tool, args, outcome })), transcript: lines.filter((l) => l.call_id === c.id).map(({ role, text }) => ({ role, text })) };
      }),
      events: events.map((e) => ({
        id: e.id, order_id: e.order_id, status: e.status, customer: e.payload.customer?.name ?? "", received_at: e.received_at,
        notify: notifyText(e.status, e.order_id, e.payload.shipping?.method?.estimated_delivery_time ?? null, e.payload.language ?? "en"),
        language: e.payload.language === "ar" ? "ar" : "en",
      })),
      handoffs,
      webhooks: Object.fromEntries(webhooks.map((w) => [w.verdict, Number(w.n)])),
    });
  });
