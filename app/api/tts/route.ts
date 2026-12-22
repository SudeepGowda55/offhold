import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail } from "@/core/http";
import { allow, allowRequest } from "@/lib/rate-limit";
import { speak } from "@/voice/tts";

export const maxDuration = 30;

const Body = z.object({ text: z.string().min(1).max(400), language: z.enum(["en", "ar"]) });

// The client falls back to the browser's own speech synthesis when this fails.
export async function POST(req: NextRequest) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(422, "Bad request");
  if (!(await allowRequest(req, "tts", 20, 300)) || !(await allow("tts:all", 1500, 86_400))) return fail(429, "Voice limit reached");
  try {
    const res = await speak(body.data.text, body.data.language);
    return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch {
    return fail(502, "Voice unavailable");
  }
}
