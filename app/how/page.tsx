import { pageMeta } from "@/site";
import { Dial } from "@/ui/dial";
import { Flow } from "@/ui/flow";
import { Footer } from "@/ui/footer";

export const metadata = pageMeta("/how", "How it works", "How Off Hold handles one spoken turn: Deepgram speech to text, a tool-calling agent, a policy gate in code, Zid's Merchant API (mocked here), Fish Audio, and order webhooks that are checked and stored once.");

const TOOLS = [
  ["get_my_orders()", "GET /v1/managers/store/orders?customer_id=<caller>", "Read. Customer comes from caller ID, not from the model."],
  ["get_order_details(order_id)", "GET /v1/managers/store/orders/{id}/view", "Read. Refused unless order.customer.id is the caller. Same answer as a missing order."],
  ["search_products(query)", "GET /v1/products/ (live: Store-Id + Role: Customer)", "Read, live from a real Zid store. Price, in stock or a few left."],
  ["cancel_order(order_id, confirmed)", "POST /v1/managers/store/orders/{id}/change-order-status", "The only write. Caller's order, status new, and a yes in the reply right after the question."],
  ["handoff_to_merchant(reason)", "Off Hold's own callback list", "Logs a callback request for the store team."],
];

export default function HowPage() {
  return (
    <>
      <main className="page">
        <div className="wrap">
          <div className="page-head">
            <div>
              <Dial text="How it works" />
              <p>One spoken turn, end to end. Pick a request and follow it through the parts that handle it.</p>
            </div>
          </div>
          <div className="panel"><Flow /></div>

          <div className="grid-2" style={{ marginTop: 18 }}>
            <div className="panel ink reveal">
              <h2>The rules live in code</h2>
              <ul className="rules">
                <li className="on">The caller is resolved once, from caller ID, when the call starts (<span className="mono">GET /customers?telephone=</span>). It is stored on the call row.</li>
                <li className="on">No tool has a phone number or customer id argument, so the model has nothing to change.</li>
                <li className="on">Someone else&apos;s order and a missing order return the same refusal: the agent can&apos;t be used to probe order numbers.</li>
                <li className="on">Cancel needs the caller&apos;s own order, status <b>new</b>, and a yes in the caller&apos;s next reply after the question. The status is checked again just before the write.</li>
                <li className="on">If every model is rate limited, a rules fallback answers the four core requests through the same tools and the same checks.</li>
              </ul>
            </div>
            <div className="panel reveal">
              <h2>Webhooks, done the way Zid sends them</h2>
              <p>The store subscribes with <span className="mono">POST /v1/managers/webhooks</span> (<span className="mono">order.status.update</span>, a target URL and Basic-auth credentials). Zid sends those credentials back as <span className="mono">Authorization: Basic</span>, with <span className="mono">X-Signature</span>, an HMAC-SHA256 of the raw body keyed with the webhook password. The mock here sends both.</p>
              <p>The receiver compares both in constant time before it parses the body, stores each event once on <span className="mono">(order id, status, updated_at)</span> and answers 200 to a duplicate, so Zid stops retrying it. The dashboard counts accepted, duplicate and rejected deliveries.</p>
            </div>
          </div>

          <div className="panel reveal" style={{ marginTop: 18 }}>
            <h2>Agent tools</h2>
            <div className="tbl-scroll">
              <table className="t">
                <thead><tr><th>Tool</th><th>Zid call</th><th>Rule</th></tr></thead>
                <tbody>{TOOLS.map(([t, c, r]) => <tr key={t}><td className="mono">{t}</td><td className="mono">{c}</td><td>{r}</td></tr>)}</tbody>
              </table>
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: 18 }}>
            <div className="panel reveal">
              <h2>Off Hold&apos;s own API</h2>
              {[
                ["POST", "/api/sandbox", "a private copy of the demo store (cookie)"],
                ["POST", "/api/calls", "{ phone } → caller resolved by caller ID"],
                ["POST", "/api/calls/:id/turn", "audio (multipart) or { text } → reply + tool trace"],
                ["POST", "/api/tts", "{ text, language } → MP3"],
                ["POST", "/api/webhooks/zid", "order.status.update receiver"],
                ["GET", "/api/dashboard", "calls, intents, events, callbacks"],
              ].map(([m, p, d]) => <div className="endpoint" key={p}><b>{m}</b><span>{p} <span className="muted">{d}</span></span></div>)}
            </div>
            <div className="panel ink reveal">
              <h2>Pointing it at real Zid</h2>
              <p>The client already speaks Zid&apos;s documented API: it sends the OAuth authorization token as <span className="mono">Authorization</span>, the store&apos;s manager token as <span className="mono">X-Manager-Token</span>, and <span className="mono">Accept-Language</span>. Going live needs the OAuth install step, which stores each shop&apos;s two tokens in place of the demo sandbox. Zid allows 60 requests a minute per store; one turn uses one to three.</p>
              <p className="mono muted">Stack: Next.js 16 · TypeScript · PostgreSQL · Deepgram Nova-3 · Groq (gpt-oss) · Fish Audio · three.js · GSAP · Lenis</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
