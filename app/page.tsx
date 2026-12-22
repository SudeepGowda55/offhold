import { Dial } from "@/ui/dial";
import { HeroCanvas, SimHud } from "@/ui/hero";
import { LabelLink } from "@/ui/label-button";
import { Story } from "@/ui/story";
import { StatusTrack } from "@/ui/track";
import { Footer } from "@/ui/footer";

const LINES = [
  { title: "Where is my order?", en: "\"Your order 1046 is out for delivery, expected today by 9 pm.\"", ar: "«طلبك رقم ١٠٤٩ وصلنا وبنبدأ نجهزه قريب.»" },
  { title: "Is it in stock?", en: "\"Yes, the Royal Oud 50 ml is in stock at 320 riyals.\"", ar: "«نعم، دهن العود الكمبودي متوفر بسعر ٤٥٠ ريال.»" },
  { title: "Cancel it, please.", en: "\"Order 1048 is still new. Do you want me to cancel it?\"", ar: "«الطلب ما زال جديد. تبي ألغيه؟»" },
];

export default function Home() {
  return (
    <>
      <HeroCanvas />
      <section className="hero">
        <div>
          <Dial text="Where is my order?" />
          <div className="hero-sub">
            <div />
            <div className="hero-copy">
              <p>
                Off Hold is the support call that Zid Voice lists as coming soon. A shopper rings the store, the agent knows them by caller ID, reads their order
                through Zid&apos;s Merchant API (mocked here) and answers in English or Arabic, day and night.
              </p>
              <div className="hero-cta">
                <LabelLink href="/call" title="Call the demo store" sub="mic or typed · EN / عربي" tone="lime" cursor="call" />
                <LabelLink href="/dashboard" title="Merchant dashboard" sub="live webhooks" tone="dark" />
              </div>
            </div>
          </div>
        </div>
        <div />
        <div>
          <SimHud />
          <div className="disclaimer-strip">Unofficial demo by Sudeep B D. Not affiliated with Zid. Products live in a Zid development store set up for this demo; shoppers and orders are synthetic.</div>
        </div>
      </section>

      <Story />

      <section className="section paper">
        <div className="wrap">
          <h2 className="big reveal">What the shopper hears</h2>
          <div className="grid-3">
            {LINES.map((l) => (
              <div className="plate rose reveal" key={l.title}>
                <h3>{l.title}</h3>
                <p>{l.en}</p>
                <p className="ar" style={{ marginTop: 10, opacity: 0.85 }}>{l.ar}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section paper" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <h2 className="big reveal">What the merchant sees</h2>
          <div className="grid-2">
            <div className="plate ink reveal">
              <h3>Every call, with what the agent did</h3>
              <p>Intent and outcome come from the tools the agent actually ran (an order lookup, a refused read, a cancel), not from a guess about the words. Callbacks land in a list.</p>
            </div>
            <div className="plate ink reveal">
              <h3>Status changes, as they happen</h3>
              <p>The store subscribes to <span className="mono">order.status.update</span> with Basic-auth credentials and checks the signature on each delivery. Each change shows up once, even when it is delivered twice, with the update the shopper would get.</p>
            </div>
          </div>
          <StatusTrack />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="big reveal">Built only on Zid&apos;s public API</h2>
          <div className="grid-2">
            <div className="plate reveal">
              {[
                ["GET", "/v1/managers/store/customers?telephone="],
                ["GET", "/v1/managers/store/orders?customer_id="],
                ["GET", "/v1/managers/store/orders/{id}/view"],
                ["POST", "/v1/managers/store/orders/{id}/change-order-status"],
                ["GET", "/v1/products/ (live, storefront)"],
                ["POST", "/v1/managers/webhooks"],
              ].map(([m, p]) => <div className="endpoint" key={p}><b>{m}</b><span>{p}</span></div>)}
            </div>
            <div className="plate ink reveal">
              <h3>Live products, mock orders</h3>
              <p>Prices and stock come live from a real Zid development store, read through Zid&apos;s storefront API. Orders and customers need an installed Zid app, which needs a verified partner account, so in this demo they run on a mock that follows the documented shapes, a private copy per visitor. The client already speaks Zid&apos;s documented API. Going live needs the OAuth install step, which stores each shop&apos;s two tokens in place of the demo sandbox.</p>
              <div style={{ display: "flex", gap: 12, marginTop: 22, flexWrap: "wrap" }}>
                <LabelLink href="/how" title="How it works" sub="tools · rules · API" />
                <LabelLink href="/proof" title="Proof" sub="scripted calls · tests" tone="lime" />
              </div>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
