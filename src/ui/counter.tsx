"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

// A number that counts up as it scrolls into view (scrubbed, so scrolling back counts down).
export function Counter({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const st = ScrollTrigger.create({
      trigger: el, start: "top 92%", end: "top 55%", scrub: true,
      onUpdate: ({ progress }) => { el.textContent = `${Math.round(value * progress)}${suffix}`; },
    });
    return () => st.kill();
  }, [value, suffix]);
  return <span ref={ref}>{`${value}${suffix}`}</span>;
}
