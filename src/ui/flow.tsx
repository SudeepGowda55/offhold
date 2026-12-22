"use client";

import { useEffect, useRef, useState } from "react";

// The request path for one spoken turn. Pick a request and a packet runs the real path; a
// refused tool stops at the policy gate.
const NODES = [
  { id: "phone", x: 70, y: 70, label: "Shopper's call", sub: "browser mic" },
  { id: "stt", x: 250, y: 70, label: "Deepgram Nova-3", sub: "speech to text" },
  { id: "agent", x: 430, y: 70, label: "Agent loop", sub: "Groq model + tools" },
  { id: "policy", x: 430, y: 220, label: "Policy gate", sub: "caller · status · yes" },
  { id: "zid", x: 640, y: 220, label: "Zid Merchant API", sub: "mocked here" },
  { id: "tts", x: 640, y: 70, label: "Fish Audio", sub: "agent voice" },
  { id: "hook", x: 250, y: 220, label: "Webhook inbox", sub: "signature · dedupe" },
] as const;

const PATHS: Record<string, { stops: string[]; blocked?: boolean; note: string }> = {
  "Where is my order?": { stops: ["phone", "stt", "agent", "policy", "zid", "policy", "agent", "tts", "phone"], note: "get_my_orders() → GET /orders?customer_id=501 → \"out for delivery, today by 9 pm\"" },
  "Tell me about order 1042": { stops: ["phone", "stt", "agent", "policy", "agent", "tts", "phone"], blocked: true, note: "get_order_details(1042) → order belongs to customer 503 → refused before any data reaches the model" },
  "Yes, cancel it": { stops: ["phone", "stt", "agent", "policy", "zid", "hook", "agent", "tts", "phone"], note: "cancel_order(1048, confirmed) → armed last turn, still new → POST change-order-status → webhook comes back" },
};

const pos = (id: string) => NODES.find((n) => n.id === id)!;

export function Flow() {
  const [pick, setPick] = useState(Object.keys(PATHS)[0]);
  const dot = useRef<SVGCircleElement>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    const p = PATHS[pick];
    const pts = p.stops.map(pos);
    let raf = 0;
    const seg = 520;
    const t0 = performance.now();
    setRefused(false);
    const tick = (now: number) => {
      const t = Math.max(0, (now - t0) / seg); // the first frame can be stamped before t0
      const i = Math.min(Math.floor(t), pts.length - 2);
      const f = Math.min(t - i, 1);
      const a = pts[i];
      const b = pts[i + 1];
      const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      dot.current?.setAttribute("cx", String(a.x + (b.x - a.x) * e));
      dot.current?.setAttribute("cy", String(a.y + (b.y - a.y) * e));
      setLit(f > 0.9 ? b.id : a.id);
      if (p.blocked && b.id === "agent" && a.id === "policy") setRefused(true);
      if (t < pts.length - 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pick]);

  const edges: [string, string][] = [["phone", "stt"], ["stt", "agent"], ["agent", "policy"], ["policy", "zid"], ["agent", "tts"], ["zid", "hook"], ["hook", "agent"]];
  return (
    <div className="flow">
      <div className="flow-picks">
        {Object.keys(PATHS).map((k) => <button key={k} className={`small-btn${pick === k ? "" : " ghost"}`} onClick={() => setPick(k)} data-cursor="send">{k}</button>)}
      </div>
      <svg viewBox="-20 20 770 250" role="img" aria-label="Request path for one turn of the call">
        {edges.map(([a, b]) => <line key={a + b} x1={pos(a).x} y1={pos(a).y} x2={pos(b).x} y2={pos(b).y} stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="4 6" />)}
        {NODES.map((n) => (
          <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
            <rect x="-78" y="-30" width="156" height="60" rx="10" fill={lit === n.id ? (n.id === "policy" && refused ? "#17040c" : "#d4ff3a") : "#ffffff"} stroke={n.id === "policy" ? "#c8124a" : "#17040c"} strokeWidth={n.id === "policy" ? 2.5 : 1} />
            <text textAnchor="middle" y="-4" fontSize="14" fontWeight="600" fill={lit === n.id && n.id === "policy" && refused ? "#ff7aa2" : "#17040c"}>{n.label}</text>
            <text textAnchor="middle" y="15" fontSize="10.5" fill={lit === n.id && n.id === "policy" && refused ? "#ffffff" : "#17040c"} opacity="0.65" fontFamily="var(--mono)">{n.sub}</text>
          </g>
        ))}
        <circle ref={dot} r="9" fill="#c8124a" stroke="#ffffff" strokeWidth="3" />
      </svg>
      <p className="mono flow-note">{PATHS[pick].note}</p>
    </div>
  );
}
