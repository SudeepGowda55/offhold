// Speech to text with Groq Whisper. The prompt nudges spelling of the store's words.
const PROMPT = "Oud House. Where is my order? Royal Oud, Taifi rose, musk, bakhoor, oud oil, gift set. وين طلبي؟ عود، بخور، مسك.";

export async function transcribe(audio: Blob): Promise<{ text: string; language: "en" | "ar" }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("Speech recognition is not configured.");
  const form = new FormData();
  form.append("file", audio, "speech.webm");
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  form.append("prompt", PROMPT);
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Transcription failed (${res.status})`);
  const json = (await res.json()) as { text: string; language?: string };
  const text = json.text.trim();
  const arabic = /arab|^ar$/i.test(json.language ?? "") || /[\u0600-\u06FF]/.test(text);
  return { text, language: arabic ? "ar" : "en" };
}
