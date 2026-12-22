// Speech to text with Deepgram Nova-3. `language=multi` handles English, Arabic and a mix of
// both in one utterance; key terms nudge the store's product names.
const KEYTERMS = ["Oud House", "Royal Oud", "Taifi", "bakhoor", "musk", "oud oil", "mabkhara", "Zid"];

type Heard = { text: string; language: "en" | "ar" };

// Deepgram first; Groq Whisper only as the backup if Deepgram errors or times out.
export async function transcribe(audio: Blob): Promise<Heard> {
  try {
    return await deepgram(audio);
  } catch (err) {
    if (!process.env.GROQ_API_KEY) throw err;
    console.warn("deepgram failed, using whisper:", (err as Error).message);
    return whisper(audio);
  }
}

async function deepgram(audio: Blob): Promise<Heard> {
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

async function whisper(audio: Blob): Promise<Heard> {
  const form = new FormData();
  form.append("file", audio, "speech.webm");
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Transcription failed (${res.status})`);
  const json = (await res.json()) as { text: string; language?: string };
  const text = json.text.trim();
  return { text, language: /arab|^ar$/i.test(json.language ?? "") || /[\u0600-\u06FF]/.test(text) ? "ar" : "en" };
}
