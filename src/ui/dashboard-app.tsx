"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { outcomeClass, outcomeText } from "./call-app";
import { speak } from "./voice";

type Order = { id: number; status: string; status_name: string; customer: string; total: number; items: string; payment: string; eta: string | null; updated_at: string };
type CallRow = { id: string; caller_phone: string; customer_name: string | null; language: string | null; turns: number; started_at: string; intent: string; outcome: string; tools: { turn: number; tool: string; args: Record<string, unknown>; outcome: string }[]; transcript: { role: string; text: string }[] };
type EventRow = { id: number; order_id: number; status: string; customer: string; received_at: string; notify: string; language: "en" | "ar" };
type Live = { storeId: string | null; storefront: string | null; products: { sku: string; name: string; name_ar: string; price: number; in_stock: boolean; quantity: number | null }[] };
type Data = { live: Live; orders: Order[]; calls: CallRow[]; events: EventRow[]; handoffs: { reason: string; created_at: string; customer_name: string | null; caller_phone: string }[]; webhooks: Record<string, number> };

const NEXT: Record<string, string[]> = { new: ["preparing", "cancelled"], preparing: ["ready"], ready: ["indelivery"], indelivery: ["delivered"], delivered: [], cancelled: [] };
const NAME: Record<string, string> = { new: "New", preparing: "Preparing", ready: "Ready", indelivery: "In delivery", delivered: "Delivered", cancelled: "Cancelled" };
const time = (s: string) => new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function DashboardApp() {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const seen = useRef<Map<number, string>>(new Map());
  const [flash, setFlash] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    const res = await fetch("/api/dashboard", { cache: "no-store" });
    if (res.status === 409) { await fetch("/api/sandbox", { method: "POST" }); return; }
    if (!res.ok) return;
    const d: Data = await res.json();
    const changed = new Set<number>();
    d.orders.forEach((o) => { const prev = seen.current.get(o.id); if (prev && prev !== o.status) changed.add(o.id); seen.current.set(o.id, o.status); });
    if (changed.size) { setFlash(changed); setTimeout(() => setFlash(new Set()), 2300); }
    setData(d);
  }, []);

  useEffect(() => {
    fetch("/api/sandbox", { method: "POST" }).then(load);
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, [load]);

  async function move(id: number, status: string) {
    setBusy(`${id}`);
    const res = await fetch("/api/dashboard/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: id, status }) });
    setNote(res.ok ? `Order ${id} → ${NAME[status]}. The mock sent order.status.update.` : (await res.json()).error);
    setBusy("");
    await load();
  }

  async function replay() {
    setBusy("replay");
    const res = await fetch("/api/dashboard/redeliver", { method: "POST" });
    const d = await res.json();
    setNote(d.http_status ? `Replayed the last webhook (HTTP ${d.http_status}). It should show as a duplicate, ignored.` : "No webhook to replay yet: move an order first.");
    setBusy("");
    await load();
  }

  async function reset() {
    if (!confirm("Start over with a fresh copy of the demo store?")) return;
    await fetch("/api/sandbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) });
    seen.current.clear();
    setNote("Fresh demo store created.");
    await load();
  }

  if (!data) return <div className="panel">Opening the demo store…</div>;
  const w = data.webhooks;

  return (
    <div className="dash">
      <div className="dash-stats">
        {[
          ["Calls", data.calls.length],
          ["Callbacks asked", data.handoffs.length],
          ["Webhooks accepted", w["accepted"] ?? 0],
          ["Duplicates ignored", w["duplicate ignored"] ?? 0],
          ["Rejected (bad auth)", w["rejected: bad credentials"] ?? 0],
        ].map(([k, v]) => <div className="stat" key={k}><b>{v}</b><span className="mono">{k}</span></div>)}
      </div>
      {note && <p className="dash-note mono" role="status">{note}</p>}

      <div className="dash-grid">
        <section className="panel" aria-label="Calls">
          <div className="panel-title"><h2>Calls</h2><span className="mono muted">newest first</span></div>
          {data.calls.length === 0 && <p className="muted">No calls yet. Open <a href="/call">Call the store</a> in another tab and ask something.</p>}
          <div className="calls" data-lenis-prevent>
            {data.calls.map((c) => (
              <div key={c.id} className="call-row">
                <button className="call-sum" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id} data-cursor={open === c.id ? "close" : "transcript"}>
                  <span className="mono">{time(c.started_at)}</span>
                  <span dir="auto"><b>{c.customer_name ?? "Unknown caller"}</b> <span className="mono muted">{c.caller_phone.replace(/^966/, "0")}</span></span>
                  <span className="chip">{c.intent}</span>
                  <span className={`chip ${c.outcome.startsWith("blocked") ? "oc-blocked" : c.outcome === "order cancelled" ? "oc-cancelled" : c.outcome === "callback requested" ? "oc-handoff" : "oc-ok"}`}>{c.outcome}</span>
                </button>
                {open === c.id && (
                  <div className="call-detail">
                    {c.transcript.map((l, i) => <p key={i} className={l.role} dir="auto"><span className="mono">{l.role}</span> {l.text}</p>)}
                    <div className="tools">{c.tools.map((t, i) => <span key={i} className={`chip ${outcomeClass(t.outcome)}`}>turn {t.turn} · {t.tool}({Object.values(t.args).join(", ")}) · {outcomeText(t.outcome)}</span>)}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
          {data.handoffs.length > 0 && (
            <>
              <h2 style={{ marginTop: 22 }}>Callback requests</h2>
              {data.handoffs.map((h, i) => <p key={i} className="handoff" dir="auto"><span className="mono">{time(h.created_at)}</span> <b>{h.customer_name ?? h.caller_phone}</b>: {h.reason}</p>)}
            </>
          )}
        </section>

        <section className="panel ink" aria-label="Status webhooks">
          <div className="panel-title"><h2>Status webhooks (Zid-shaped mock)</h2><button className="small-btn ghost" onClick={replay} disabled={busy === "replay"} data-cursor="replay">Replay last webhook</button></div>
          <p className="mono muted" style={{ marginTop: -6 }}>order.status.update · Basic auth and signature checked · one row per order, status and time</p>
          {data.events.length === 0 && <p className="muted">Move an order below and its webhook lands here.</p>}
          <div className="events" data-lenis-prevent>
            {data.events.map((e) => (
              <div key={e.id} className="event">
                <div><span className="mono">{time(e.received_at)}</span> <b>#{e.order_id}</b> <span dir="auto">{e.customer}</span> → <span className={`chip st st-${e.status}`} style={{ color: "inherit" }}>{NAME[e.status]}</span></div>
                <p dir="auto">{e.notify}</p>
                <button className="small-btn ghost" onClick={() => speak(e.notify, e.language)} data-cursor="play">Play the update to the shopper</button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {data.live.storeId && (
        <section className="panel ink" aria-label="Live products" style={{ marginTop: 18 }}>
          <div className="panel-title">
            <h2>Products, live from Zid</h2>
            <span className="chip oc-ok" style={{ color: "inherit" }}>real Zid store {data.live.storeId}</span>
          </div>
          <p className="muted" style={{ marginTop: -6 }}>
            Read from a real Zid development store through Zid&apos;s storefront API, the same source the agent uses for price and stock questions.
            {data.live.storefront && <> Storefront: <a href={data.live.storefront} target="_blank" rel="noreferrer" style={{ color: "var(--lime)" }}>{data.live.storefront.replace("https://", "")}</a></>}
          </p>
          <div className="live-grid">
            {data.live.products.filter((p) => p.sku.startsWith("OH-")).map((p) => (
              <div key={p.sku} className="live-item">
                <b>{p.name}</b>
                <span className="ar">{p.name_ar}</span>
                <span className="mono">{p.price.toFixed(2)} SAR · {p.in_stock ? (p.quantity === null ? "unlimited" : `${p.quantity} in stock`) : "out of stock"}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel" aria-label="Orders" style={{ marginTop: 18 }}>
        <div className="panel-title">
          <h2>Orders (Zid-shaped mock)</h2>
          <button className="small-btn ghost" onClick={reset} data-cursor="reset">Reset demo store</button>
        </div>
        <p className="muted" style={{ marginTop: -6 }}>Orders and customers need an installed Zid app, which needs a verified partner account, so in this demo they run on a mock that follows Zid's documented shapes. These buttons stand in for the merchant changing a status; they call the same change-order-status endpoint, which fires the webhook.</p>
        <div className="tbl-scroll">
          <table className="t">
            <thead><tr><th>Order</th><th>Shopper</th><th>Items</th><th>Total</th><th>Status</th><th>Delivery</th><th>Move to</th></tr></thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o.id} className={flash.has(o.id) ? "flash" : ""}>
                  <td className="mono">#{o.id}</td>
                  <td dir="auto">{o.customer}</td>
                  <td>{o.items}</td>
                  <td className="mono">{o.total.toFixed(2)} SAR</td>
                  <td><span className={`chip st st-${o.status}`}>{o.status_name}</span></td>
                  <td>{o.eta ?? "–"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{NEXT[o.status].map((s) => <button key={s} className="small-btn" style={{ marginRight: 6 }} disabled={busy === `${o.id}`} onClick={() => move(o.id, s)}>{NAME[s]}</button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
