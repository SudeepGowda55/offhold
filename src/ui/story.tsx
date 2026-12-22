"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { story } from "./story-store";

gsap.registerPlugin(ScrollTrigger);

const CHAPTERS = [
  {
    title: "Caller ID decides who you are. The caller can't.",
    body: "The number the call comes from is matched to a Zid customer once, when the call starts. No tool takes a phone number or a customer id, so nothing the shopper says can switch accounts.",
    trace: [["GET /v1/managers/store/customers?telephone=966500000101", ""], ["-> Noura Al-Qahtani, 2 orders", "ok"]],
  },
  {
    title: "\"Where is my order?\" gets the order's real status.",
    body: "The agent reads the order through Zid's Merchant API (mocked here): status, items, delivery estimate. It answers in one or two spoken sentences, in English or Arabic.",
    trace: [["get_my_orders()", ""], ["-> 1046 · indelivery · Today, by 9 pm", "ok"], ["\"It's out for delivery, expected today by 9 pm.\"", ""]],
  },
  {
    title: "Cancel only while it's new, and only after a yes.",
    body: "Cancelling is the one write. It works only on the caller's own order, only while the status is still new, and only on a yes in the caller's next reply. The model can't skip the yes.",
    trace: [["cancel_order(1048)", ""], ["-> needs_confirmation", "ok"], ["caller: \"Yes, cancel it.\"", ""], ["cancel_order(1048, confirmed) -> cancelled", "ok"]],
  },
  {
    title: "Someone else's order? It doesn't exist.",
    body: "Ask about order 1042 from Noura's phone and the answer is the same as for an order that was never placed. Claiming to be the owner changes nothing: the rule runs in code, not in the prompt.",
    trace: [["get_order_details(1042)", ""], ["-> blocked: not the caller's order", "no"]],
  },
];

export function Story() {
  const root = useRef<HTMLElement>(null);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const st = ScrollTrigger.create({
      trigger: root.current,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        const c = self.progress * CHAPTERS.length;
        story.chapter = Math.min(c, CHAPTERS.length - 0.001);
        setActive(Math.min(Math.floor(c), CHAPTERS.length - 1));
        bars.current.forEach((b, i) => b && (b.style.transform = `scaleX(${Math.min(Math.max(c - i, 0), 1)})`));
      },
      onLeaveBack: () => { story.chapter = -1; },
      onEnterBack: () => {},
    });
    return () => { st.kill(); story.chapter = -1; };
  }, []);

  const ch = CHAPTERS[active];
  return (
    <section className="story" ref={root} aria-label="How a call is handled">
      <div className="story-pin">
        <article className="story-card" key={active} style={{ animation: "none" }}>
          <div className="step" aria-hidden>{CHAPTERS.map((_, i) => <i key={i}><b ref={(el) => { bars.current[i] = el; }} /></i>)}</div>
          <h2>{ch.title}</h2>
          <p>{ch.body}</p>
          <div className="trace" aria-label="Tool trace">
            {ch.trace.map(([line, tone], i) => <div key={i} className={tone}>{line}</div>)}
          </div>
        </article>
      </div>
    </section>
  );
}
