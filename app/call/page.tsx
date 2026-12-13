import { pageMeta } from "@/site";
import { CallApp } from "@/ui/call-app";
import { Dial } from "@/ui/dial";

export const metadata = pageMeta("/call", "Call the demo store", "Talk to Off Hold as a shopper of a fake Zid store: ask where your order is, check stock, cancel a new order, or try to read someone else's order and watch it refuse.");

export default function CallPage() {
  return (
    <main className="page">
      <div className="wrap">
        <div className="page-head">
          <div>
            <Dial text="Call the store" />
            <p>Pick a shopper, connect, then talk or type, in English or Arabic. Every answer is read live from the demo store through Zid-shaped APIs.</p>
          </div>
          <span className="unofficial">Unofficial demo · not affiliated with Zid · synthetic data</span>
        </div>
        <CallApp />
      </div>
    </main>
  );
}
