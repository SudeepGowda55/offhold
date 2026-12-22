// Receives Zid's order.status.update webhooks. Zid sends the subscription's Basic-auth credentials
// and X-Signature, the hex HMAC-SHA256 of the raw body keyed with the webhook password; both are
// checked in constant time. Deliveries can repeat, so each event is stored once per
// (order, status, updated_at).
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSandbox } from "@/core/sandbox";
import { sql } from "@/lib/db";

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

type OrderPayload = { id?: number; order_status?: { code?: string }; customer?: { id?: number }; updated_at?: string };

export async function POST(req: NextRequest) {
  const sandbox = await getSandbox(req.nextUrl.searchParams.get("sandbox"));
  if (!sandbox) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const event = "order.status.update";
  const raw = await req.text();
  const basic = `Basic ${Buffer.from(`${sandbox.webhook_user}:${sandbox.webhook_pass}`).toString("base64")}`;
  const signature = createHmac("sha256", sandbox.webhook_pass).update(raw).digest("hex");
  if (!same(req.headers.get("authorization") ?? "", basic) || !same(req.headers.get("x-signature") ?? "", signature)) {
    await sql("INSERT INTO app_webhook_log (sandbox_id, event, verdict) VALUES ($1, $2, 'rejected: bad credentials')", [sandbox.id, event]);
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  let order: OrderPayload | null = null;
  try {
    order = JSON.parse(raw);
  } catch {}
  if (!order?.id || !order.order_status?.code || !order.customer?.id || !order.updated_at) {
    await sql("INSERT INTO app_webhook_log (sandbox_id, event, verdict) VALUES ($1, $2, 'rejected: malformed')", [sandbox.id, event]);
    return NextResponse.json({ error: "malformed" }, { status: 422 });
  }
  const key = `${order.id}:${order.order_status.code}:${order.updated_at}`;
  const inserted = await sql(
    `INSERT INTO app_status_events (sandbox_id, dedupe_key, event, order_id, customer_id, status, payload)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (sandbox_id, dedupe_key) DO NOTHING RETURNING id`,
    [sandbox.id, key, event, order.id, order.customer.id, order.order_status.code, order],
  );
  const verdict = inserted.length ? "accepted" : "duplicate ignored";
  await sql("INSERT INTO app_webhook_log (sandbox_id, event, verdict) VALUES ($1, $2, $3)", [sandbox.id, event, verdict]);
  // 200 either way: a duplicate is a success from Zid's point of view, so it stops retrying.
  return NextResponse.json({ ok: true, verdict });
}
