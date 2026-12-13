"use client";

import { useEffect, useRef } from "react";

// Headline reveal: each letter is "dialled" like a keypad tone (two tone bars flash, the letter
// snaps up), at an uneven human dialling rhythm.
export function Dial({ text, as: Tag = "h1", className = "", delay = 0.15 }: { text: string; as?: "h1" | "h2"; className?: string; delay?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return void el.classList.add("done");
    const chars = Array.from(el.querySelectorAll<HTMLElement>(".ch"));
    const timers: number[] = [];
    const start = () => {
      let t = delay * 1000;
      chars.forEach((c, i) => {
        t += 38 + ((i * 7919) % 47) + (c.dataset.space ? 90 : 0);
        timers.push(window.setTimeout(() => {
          c.classList.add("tone");
          c.animate([{ opacity: 0, transform: "translateY(0.18em) scaleY(0.6)" }, { opacity: 1, transform: "translateY(-0.04em) scaleY(1.06)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
        }, t));
      });
      timers.push(window.setTimeout(() => el.classList.add("done"), t + 450));
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { start(); io.disconnect(); } });
    io.observe(el);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, [delay]);

  const words = text.split(" ");
  return (
    <Tag ref={ref} className={`dial ${className}`} aria-label={text}>
      {words.map((w, wi) => (
        <span key={wi}>
          <span className="w" aria-hidden>
            {Array.from(w).map((c, ci) => <span key={ci} className="ch" data-space={ci === 0 && wi > 0 ? "1" : undefined}>{c}</span>)}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </Tag>
  );
}
