"use client";

// Browser side of the voice loop: record until the caller stops talking, and play the agent's
// reply (Fish Audio through /api/tts, or the browser's own voice if that fails).

export type Recorder = { stop: () => void; done: Promise<Blob | null> };

export async function record(onLevel: (v: number) => void, maxMs = 15_000): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const buf = new Float32Array(analyser.fftSize);
  let spoke = false;
  let quietSince = 0;
  const started = performance.now();
  let raf = 0;
  const done = new Promise<Blob | null>((resolve) => {
    rec.onstop = () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      onLevel(0);
      resolve(spoke && chunks.length ? new Blob(chunks, { type: rec.mimeType || "audio/webm" }) : null);
    };
  });
  const stop = () => rec.state === "recording" && rec.stop();
  const tick = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    onLevel(Math.min(1, rms * 9));
    const now = performance.now();
    if (rms > 0.02) { spoke = true; quietSince = now; }
    if ((spoke && now - quietSince > 1100) || now - started > maxMs) return stop();
    raf = requestAnimationFrame(tick);
  };
  rec.start(250);
  raf = requestAnimationFrame(tick);
  return { stop, done };
}

let current: HTMLAudioElement | null = null;

export function stopSpeaking() {
  current?.pause();
  current = null;
  speechSynthesis?.cancel();
}

export async function speak(text: string, language: "en" | "ar"): Promise<"fish" | "browser"> {
  stopSpeaking();
  try {
    const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, language }) });
    if (!res.ok) throw new Error(String(res.status));
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    current = audio;
    await audio.play();
    await new Promise<void>((r) => { audio.onended = () => r(); audio.onpause = () => r(); });
    URL.revokeObjectURL(url);
    return "fish";
  } catch {
    await new Promise<void>((r) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === "ar" ? "ar-SA" : "en-US";
      u.onend = () => r();
      u.onerror = () => r();
      speechSynthesis.speak(u);
    });
    return "browser";
  }
}
