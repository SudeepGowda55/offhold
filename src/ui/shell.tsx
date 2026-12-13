"use client";

import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type MouseEvent } from "react";

gsap.registerPlugin(ScrollTrigger);

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const NAMES: Record<string, string> = { "/": "the story", "/call": "the store", "/dashboard": "the dashboard", "/how": "how it works", "/proof": "the proof" };

type Go = (href: string, x: number, y: number) => void;
const RingCtx = createContext<Go>(() => {});

/* ---------- ring-out page transition: the click rings out, the call connects, the page answers ---------- */
function RingOut({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const fill = useRef<SVGCircleElement>(null);
  const rings = useRef<SVGGElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState("");
  const [timer, setTimer] = useState("00:00");
  const pending = useRef<string | null>(null);
  const origin = useRef({ x: 0, y: 0 });

  const go = useCallback<Go>((href, x, y) => {
    if (href === pathname || pending.current) return;
    if (reduced()) return router.push(href);
    pending.current = href;
    origin.current = { x, y };
    setLabel(NAMES[href] ?? href);
    setTimer("00:00");
    const el = root.current!;
    const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 40;
    el.classList.add("active");
    gsap.set(fill.current, { attr: { cx: x, cy: y, r: 0 } });
    const circles = rings.current!.querySelectorAll("circle");
    gsap.set(circles, { attr: { cx: x, cy: y, r: 0 }, opacity: 1 });
    gsap.set(card.current, { opacity: 0, y: 12 });
    const t0 = performance.now();
    const tick = () => setTimer(`00:0${Math.min(9, Math.floor((performance.now() - t0) / 400))}`);
    const tl = gsap.timeline();
    tl.to(circles, { attr: { r: R * 0.9 }, opacity: 0, duration: 0.9, stagger: 0.12, ease: "power2.out" }, 0)
      .to(fill.current, { attr: { r: R }, duration: 0.7, ease: "power3.inOut" }, 0.12)
      .to(card.current, { opacity: 1, y: 0, duration: 0.3, onUpdate: tick }, 0.5)
      .add(() => router.push(href), 0.75);
  }, [pathname, router]);

  useEffect(() => {
    if (!pending.current) return;
    pending.current = null;
    window.scrollTo(0, 0);
    const el = root.current!;
    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    gsap.timeline({ delay: 0.25, onComplete: () => el.classList.remove("active") })
      .to(card.current, { opacity: 0, y: -10, duration: 0.25 })
      .set(fill.current, { attr: { cx, cy, r: Math.hypot(cx, cy) + 40 } })
      .to(fill.current, { attr: { r: 0 }, duration: 0.65, ease: "power3.inOut" });
  }, [pathname]);

  return (
    <RingCtx.Provider value={go}>
      {children}
      <div className="ringout" ref={root} aria-hidden>
        <svg>
          <g ref={rings}>
            {[0, 1, 2].map((i) => <circle key={i} r="0" fill="none" stroke="#d4ff3a" strokeWidth={3 - i * 0.6} />)}
          </g>
          <circle ref={fill} r="0" fill="#ffffff" />
        </svg>
        <div className="ringout-card" ref={card}>
          <div className="mono">Calling</div>
          <div className="to">{label}</div>
          <div className="timer">{timer} · connecting</div>
        </div>
      </div>
    </RingCtx.Provider>
  );
}

export function TLink({ href, onClick, ...rest }: ComponentProps<typeof NextLink> & { href: string }) {
  const go = useContext(RingCtx);
  return (
    <NextLink
      href={href}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !href.startsWith("/")) return;
        e.preventDefault();
        go(href, e.clientX || innerWidth / 2, e.clientY || innerHeight / 2);
      }}
    />
  );
}

/* ---------- smooth scroll ---------- */
function SmoothScroll() {
  const pathname = usePathname();
  const lenis = useRef<Lenis | null>(null);
  useEffect(() => {
    if (reduced()) return;
    const l = new Lenis({ duration: 1.1, smoothWheel: true });
    lenis.current = l;
    l.on("scroll", ScrollTrigger.update);
    const raf = (time: number) => l.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(raf);
      l.destroy();
    };
  }, []);
  useEffect(() => {
    lenis.current?.scrollTo(0, { immediate: true });
    const id = setTimeout(() => ScrollTrigger.refresh(), 120);
    return () => clearTimeout(id);
  }, [pathname]);
  return null;
}

/* ---------- cursor: a ringing line that picks up over controls ---------- */
function Cursor() {
  const el = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || reduced()) return;
    document.body.classList.add("has-cursor");
    const pos = { x: innerWidth / 2, y: innerHeight / 2 };
    const at = { ...pos };
    let angle = 0;
    let idle = 0;
    let magnet: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      pos.x = e.clientX;
      pos.y = e.clientY;
      idle = 0;
      const target = (e.target as HTMLElement).closest<HTMLElement>("a, button, [data-cursor], input, select, textarea");
      const node = el.current!;
      if (target) {
        node.classList.add("on-link");
        label.current!.textContent = target.dataset.cursor ?? (target.tagName === "A" ? "open" : target.tagName === "BUTTON" ? "press" : "type");
      } else node.classList.remove("on-link");
      magnet = target?.classList.contains("magnetic") ? target : null;
    };
    const down = (e: PointerEvent) => {
      el.current!.classList.add("down");
      const btn = (e.target as HTMLElement).closest<HTMLElement>(".label-btn, .small-btn");
      if (btn) {
        const r = btn.getBoundingClientRect();
        const s = document.createElement("span");
        s.className = "ripple";
        const size = Math.max(r.width, r.height) * 2.2;
        Object.assign(s.style, { left: `${e.clientX - r.left}px`, top: `${e.clientY - r.top}px`, width: `${size}px`, height: `${size}px` });
        btn.appendChild(s);
        setTimeout(() => s.remove(), 700);
      }
    };
    const up = () => el.current!.classList.remove("down");
    let raf = 0;
    const loop = () => {
      const dx = pos.x - at.x;
      const dy = pos.y - at.y;
      at.x += dx * 0.32;
      at.y += dy * 0.32;
      if (Math.hypot(dx, dy) > 1.5) angle += (Math.atan2(dy, dx) * 57.3 - angle) * 0.12;
      el.current!.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
      (el.current!.querySelector(".cursor-arcs") as HTMLElement).style.transform = `rotate(${angle}deg)`;
      if (magnet) {
        const r = magnet.getBoundingClientRect();
        const mx = (pos.x - (r.left + r.width / 2)) * 0.18;
        const my = (pos.y - (r.top + r.height / 2)) * 0.25;
        magnet.style.transform = `translate(${mx}px, ${my}px)`;
      }
      document.querySelectorAll<HTMLElement>(".magnetic").forEach((m) => { if (m !== magnet && m.style.transform) m.style.transform = ""; });
      if (++idle === 150) {
        ring.current!.classList.remove("go");
        void ring.current!.offsetWidth;
        ring.current!.classList.add("go");
        idle = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerdown", down);
    addEventListener("pointerup", up);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      document.body.classList.remove("has-cursor");
    };
  }, []);
  return (
    <div className="cursor" ref={el} aria-hidden>
      <div className="cursor-ring" ref={ring} />
      <svg className="cursor-arcs" viewBox="0 0 34 34">
        <path d="M22 11a8 8 0 0 1 0 12" />
        <path d="M25.5 7.5a13 13 0 0 1 0 19" opacity="0.55" />
      </svg>
      <div className="cursor-dot" />
      <span className="cursor-label" ref={label} />
    </div>
  );
}

/* ---------- scroll reveals ---------- */
function Reveals() {
  const pathname = usePathname();
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { rootMargin: "0px 0px -8% 0px" });
    const scan = () => document.querySelectorAll(".reveal:not(.in)").forEach((n) => io.observe(n));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);
  return null;
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <RingOut>
      <SmoothScroll />
      <Reveals />
      <Cursor />
      {children}
    </RingOut>
  );
}
