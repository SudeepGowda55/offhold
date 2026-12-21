// Speech to text with Deepgram Nova-3. `language=multi` handles English, Arabic and a mix of
// both in one utterance; key terms nudge the store's product names.
const KEYTERMS = ["Oud House", "Royal Oud", "Taifi", "bakhoor", "musk", "oud oil", "mabkhara", "Zid"];

export async function transcribe(audio: Blob): Promise<{ text: string; language: "en" | "ar" }> {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) throw new Error("Speech recognition is not configured.");
  const url = new URL("https://api.deepgram.com/v1/listen");
  url.searchParams.set("model", "nova-3");
  url.searchParams.set("language", "multi");
  url.searchParams.set("smart_format", "true");
  url.searchParams.set("punctuate", "true");
  for (const k of KEYTERMS) url.searchParams.append("keyterm", k);
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Token ${key}`, "Content-Type": audio.type || "audio/webm" },
    body: audio,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Transcription failed (${res.status})`);
  const json = (await res.json()) as { results?: { channels?: { alternatives?: { transcript?: string; languages?: string[] }[] }[] } };
  const alt = json.results?.channels?.[0]?.alternatives?.[0];
  const text = (alt?.transcript ?? "").trim();
  const arabic = alt?.languages?.[0] === "ar" || /[\u0600-\u06FF]/.test(text);
  return { text, language: arabic ? "ar" : "en" };
}
