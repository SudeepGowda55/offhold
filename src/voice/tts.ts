// The agent's voice: stock Fish Audio voices (one per language), streamed as MP3.
const VOICES = {
  en: process.env.FISH_VOICE_EN || "933563129e564b19a115bedd57b7406a",
  ar: process.env.FISH_VOICE_AR || "e67cfe727c3743b1a18ea7bb759349b5",
};

export async function speak(text: string, language: "en" | "ar"): Promise<Response> {
  const key = process.env.FISH_API_KEY;
  if (!key) throw new Error("No voice configured");
  const res = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model: process.env.FISH_MODEL || "s2.1-pro-free" },
    body: JSON.stringify({ text, reference_id: VOICES[language], format: "mp3", mp3_bitrate: 64, latency: "balanced", normalize: true }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok || !res.body) throw new Error(`Voice failed (${res.status})`);
  return res;
}
