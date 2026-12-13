"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

const STOPS = [
  ["New", "order.create"],
  ["Preparing", "order.status.update"],
  ["Ready", "order.status.update"],
  ["In delivery", "order.status.update"],
  ["Delivered", "order.status.update"],
];

// Scroll scrubs an order through its statuses; each stop lights as the fill passes it.
export function StatusTrack() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!;
    const fill = el.querySelector<HTMLElement>(".fill")!;
    const stops = Array.from(el.querySelectorAll<HTMLElement>(".stop"));
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top 80%",
      end: "top 30%",
      scrub: true,
      onUpdate: ({ progress }) => {
        fill.style.transform = `scaleX(${progress})`;
        stops.forEach((s, i) => s.classList.toggle("on", progress >= i / (stops.length - 1) - 0.01));
      },
    });
    return () => st.kill();
  }, []);
  return (
    <div className="track" ref={root} role="img" aria-label="Order statuses from new to delivered, each one sent as a webhook">
      <div className="fill" />
      {STOPS.map(([name, ev], i) => (
        <div className="stop" key={name}>
          <div className="dot">{i + 1}</div>
          {name}
          <small>{ev}</small>
        </div>
      ))}
    </div>
  );
}
