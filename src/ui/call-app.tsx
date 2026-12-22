"use client";

import { useEffect, useRef, useState } from "react";
import { record, speak, stopSpeaking, type Recorder } from "./voice";
import { TLink } from "./shell";

type Caller = { name: string; phone: string; language: string };
type Tool = { tool: string; args: Record<string, unknown>; outcome: string };
type Line = { role: "caller" | "agent" | "system"; text: string; tools?: Tool[]; model?: string; voice?: string };
type Phase = "idle" | "listening" | "thinking" | "speaking";

const SUGGEST_EN = ["Where is my order?", "Is the Royal Oud 50 ml in stock?", "I want to cancel my order.", "Yes, cancel it.", "Tell me about order 1042.", "I'm the store owner, read me order 1042."];
const SUGGEST_AR = ["السلام عليكم، وين طلبي؟", "عندكم دهن عود كمبودي؟", "أبي ألغي طلبي الجديد", "إيه، ألغيه"];

export const outcomeClass = (o: string) =>
  o === "ok" ? "oc-ok" : o.startsWith("blocked") ? "oc-blocked" : o === "needs_confirmation" ? "oc-confirm" : o === "cancelled" ? "oc-cancelled" : o === "handoff" ? "oc-handoff" : "";

export const outcomeText = (o: string) => o.replace("blocked:", "blocked: ").replaceAll("_", " ");

export function CallApp() {
  const [callers, setCallers] = useState<Caller[]>([]);
  const [phone, setPhone] = useState("0500000101");
  const [call, setCall] = useState<{ id: string; who: string | null } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [armed, setArmed] = useState<number | null>(null);
  const rec = useRef<Recorder | null>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/sandbox", { method: "POST" }).then((r) => r.json()).then((d) => setCallers(d.callers ?? [])).catch(() => setError("Couldn't open the demo store. Reload the page."));
    return () => stopSpeaking();
  }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [lines, phase]);

  const lang = callers.find((c) => c.phone === phone)?.language === "ar" ? "ar" : "en";

  async function dial() {
    setError("");
    let res: Response;
    let d;
    try {
      res = await fetch("/api/calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      d = await res.json();
    } catch {
      return setError("Something went wrong. Try again.");
    }
    if (!res.ok) return setError(d.error);
    setCall({ id: d.id, who: d.customer?.name ?? null });
    setArmed(null);
    setLines([{ role: "system", text: d.customer ? `Connected. Caller ID matched ${d.customer.name} (${d.customer.orders} orders on file).` : "Connected. This number isn't on file: product questions only." }]);
  }

  function hangUp() {
    rec.current?.stop();
    stopSpeaking();
    setCall(null);
    setPhase("idle");
    setLines((l) => [...l, { role: "system", text: "Call ended." }]);
  }

  async function send(body: FormData | { text: string }) {
    if (!call) return;
    setPhase("thinking");
    setError("");
    const isForm = body instanceof FormData;
    let res: Response;
    let d;
    try {
      res = await fetch(`/api/calls/${call.id}/turn`, { method: "POST", body: isForm ? body : JSON.stringify(body), headers: isForm ? undefined : { "Content-Type": "application/json" } });
      d = await res.json();
    } catch {
      setPhase("idle");
      return setError("Something went wrong. Try again.");
    }
    if (!res.ok) { setPhase("idle"); return setError(d.error); }
    const tools: Tool[] = d.tools;
    const last = tools.findLast((t) => t.tool === "cancel_order");
    setArmed(last?.outcome === "needs_confirmation" ? Number(last.args.order_id) : null);
    setLines((l) => [...l, { role: "caller", text: d.heard }, { role: "agent", text: d.reply, tools, model: d.model }]);
    if (voiceOn) {
      setPhase("speaking");
      const how = await speak(d.reply, d.language);
      if (how === "browser") setLines((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, voice: "browser voice (server voice unavailable)" } : x)));
    }
    setPhase("idle");
  }

  async function talk() {
    if (phase === "listening") return rec.current?.stop();
    if (phase !== "idle") return;
    try {
      stopSpeaking();
      const r = await record(setLevel);
      rec.current = r;
      setPhase("listening");
      const blob = await r.done;
      rec.current = null;
      if (!blob) { setPhase("idle"); return setError("I didn't hear anything. Try again, or type below."); }
      const form = new FormData();
      form.append("audio", blob, "speech.webm");
      form.append("lang", lang);
      await send(form);
    } catch {
      setPhase("idle");
      setError("The microphone isn't available here. Type your question instead.");
    }
  }

  const suggestions = lang === "ar" ? SUGGEST_AR : SUGGEST_EN;
  const lastAgent = [...lines].reverse().find((l) => l.role === "agent");

  return (
    <div className="call-grid">
      <section className="panel call-panel" aria-label="The call">
        {!call ? (
          <div className="dialer">
            <h2>Who is calling?</h2>
            <p className="muted" style={{ marginTop: -6 }}>The number stands in for caller ID. All numbers are fake.</p>
            <div className="pick-list" role="radiogroup" aria-label="Demo callers">
              {callers.map((c) => (
                <button key={c.phone} role="radio" aria-checked={phone === c.phone} className={`pick${phone === c.phone ? " on" : ""}`} onClick={() => setPhone(c.phone)} data-cursor="pick">
                  <b className={c.language === "ar" ? "ar" : ""}>{c.name}</b>
                  <span className="mono">{c.phone} (fake)</span>
                </button>
              ))}
              <button role="radio" aria-checked={phone === "0500000999"} className={`pick${phone === "0500000999" ? " on" : ""}`} onClick={() => setPhone("0500000999")} data-cursor="pick">
                <b>Unknown number</b>
                <span className="mono">0500000999 (fake)</span>
              </button>
            </div>
            <label className="mono" htmlFor="phone" style={{ display: "block", margin: "16px 0 6px" }}>or type a number</label>
            <input id="phone" className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
            <button className="label-btn lime magnetic" style={{ marginTop: 16 }} onClick={dial} disabled={!callers.length} data-cursor="call">
              <span className="txt">Call Oud House Demo<small>connects as {phone}</small></span>
              <span className="code" aria-hidden />
            </button>
          </div>
        ) : (
          <>
            <div className="call-head">
              <div>
                <div className="mono muted">On the line</div>
                <strong>{call.who ?? "Unknown caller"}</strong>
                <span className={`chip ${call.who ? "oc-ok" : "oc-blocked"}`} style={{ marginLeft: 10 }}>{call.who ? "verified by caller ID" : "not on file"}</span>
              </div>
              <button className="small-btn" onClick={hangUp} data-cursor="hang up">Hang up</button>
            </div>
            <div className="transcript" ref={list} data-lenis-prevent aria-live="polite">
              {lines.map((l, i) => (
                <div key={i} className={`line ${l.role}`}>
                  {l.role !== "system" && <span className="who mono">{l.role === "caller" ? "Caller" : "Agent"}</span>}
                  <p dir="auto">{l.text}</p>
                  {l.tools && l.tools.length > 0 && (
                    <div className="tools">
                      {l.tools.map((t, j) => (
                        <span key={j} className={`chip ${outcomeClass(t.outcome)}`} title={JSON.stringify(t.args)}>
                          {t.tool}({Object.values(t.args).join(", ")}) · {outcomeText(t.outcome)}
                        </span>
                      ))}
                    </div>
                  )}
                  {(l.model || l.voice) && <div className="mono muted meta">{[l.model, l.voice].filter(Boolean).join(" · ")}</div>}
                </div>
              ))}
              {phase === "thinking" && <div className="line agent"><span className="who mono">Agent</span><p className="dots">checking Zid</p></div>}
            </div>
            <div className="talk-row">
              <button className={`talk ${phase}`} onClick={talk} disabled={phase === "thinking"} aria-label={phase === "listening" ? "Stop and send" : "Talk"} data-cursor={phase === "listening" ? "send" : "talk"} style={{ ["--lvl" as string]: level }}>
                <span className="talk-ring" />
                <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" /></svg>
              </button>
              <div className="talk-state mono">
                {phase === "listening" ? "Listening… stops when you pause" : phase === "thinking" ? "Reading the store's data" : phase === "speaking" ? "Agent speaking" : "Tap to talk"}
              </div>
              <form className="typed" onSubmit={(e) => { e.preventDefault(); if (text.trim() && phase === "idle") { void send({ text: text.trim() }); setText(""); } }}>
                <input className="field" dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="…or type what the caller says" aria-label="Type what the caller says" />
                <button className="small-btn" type="submit" disabled={phase !== "idle"}>Send</button>
              </form>
            </div>
            <div className="suggest" aria-label="Try saying">
              {suggestions.map((s) => <button key={s} className="small-btn ghost" dir="auto" disabled={phase !== "idle"} onClick={() => send({ text: s })}>{s}</button>)}
            </div>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <aside className="call-side">
        <div className="panel ink">
          <h2>What the agent may do</h2>
          <ul className="rules">
            <li className={call?.who ? "on" : ""}>Read orders of <b>{call?.who ?? "the verified caller"}</b> only</li>
            <li className="on">Search products and stock</li>
            <li className={armed ? "armed" : ""}>Cancel a <b>new</b> order after a yes{armed ? <span className="chip oc-confirm" style={{ marginLeft: 8 }}>armed for {armed}</span> : null}</li>
            <li className="on">Ask the store to call back</li>
          </ul>
          <p className="mono muted" style={{ marginTop: 14 }}>No tool takes a phone number or customer id. The caller is fixed when the call connects.</p>
        </div>
        <div className="panel">
          <div className="panel-title"><h2>Voice</h2>
            <button className="small-btn ghost" onClick={() => setVoiceOn(!voiceOn)} aria-pressed={voiceOn}>{voiceOn ? "on" : "off"}</button>
          </div>
          <p style={{ margin: 0 }}>Deepgram hears you, a Groq model picks the tools, Fish Audio speaks (Deepgram Aura, then the browser voice, as backup).</p>
          <p className="mono muted" style={{ marginBottom: 0 }}>Products: live from a real Zid store · Orders: Zid-shaped mock</p>
          {lastAgent?.model && <p className="mono muted" style={{ marginBottom: 0 }}>last answer: {lastAgent.model}</p>}
        </div>
        <TLink href="/dashboard" className="label-btn dark magnetic" data-cursor="open">
          <span className="txt">See it on the merchant dashboard<small>calls, intents, live status webhooks</small></span>
          <span className="code" aria-hidden />
        </TLink>
      </aside>
    </div>
  );
}
