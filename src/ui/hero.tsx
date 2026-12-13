"use client";

import { useEffect, useRef, useState } from "react";
import type { SimState } from "./story-store";

const scenePromise = typeof window !== "undefined" ? import("./hero-scene") : null;
const GATES = ["New", "Preparing", "Ready", "In delivery", "Delivered"];

export function HeroCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let scene: { dispose(): void } | null = null;
    let cancelled = false;
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    scenePromise?.then(({ HeroScene }) => {
      if (cancelled || !canvas.current) return;
      scene = new HeroScene(canvas.current, { labels: labels.current, onSim: (d) => dispatchEvent(new CustomEvent("offhold:sim", { detail: d })), onReady: () => setReady(true) });
    });
    return () => { cancelled = true; scene?.dispose(); };
  }, []);

  return (
    <>
      <canvas ref={canvas} className={`hero-canvas${ready ? " ready" : ""}`} style={{ width: "100%", height: "100%" }} aria-label="A simulated call: a shopper's voice runs along the delivery route to their parcel and lights its status gate" role="img" />
      <div className="gate-labels" aria-hidden>
        {GATES.map((g, i) => <div key={g} className="gate-label" style={{ opacity: 0 }} ref={(el) => { labels.current[i] = el; }}>{g}</div>)}
      </div>
    </>
  );
}

export function SimHud() {
  const [sim, setSim] = useState<SimState>({ caller: "Noura (fake)", order: 1046, status: "In delivery", phase: "idle" });
  useEffect(() => {
    const on = (e: Event) => setSim((e as CustomEvent<SimState>).detail);
    addEventListener("offhold:sim", on);
    return () => removeEventListener("offhold:sim", on);
  }, []);
  const line = sim.phase === "ringing" ? `${sim.caller} is calling: "Where is my order?"` : sim.phase === "answering" ? `Answered: order ${sim.order} is ${sim.status.toLowerCase()}` : "Waiting for the next call";
  return (
    <div id="sim-hud" className="hud" role="status" aria-live="polite">
      <span className="live">simulation</span>
      <span>{line}</span>
      <span className="tag">gate: {sim.status}</span>
    </div>
  );
}
