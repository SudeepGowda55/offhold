import { NextResponse, type NextRequest } from "next/server";
import { getCall } from "@/core/calls";
import { fail, withSandbox } from "@/core/http";
import { zidFor } from "@/core/sandbox";
import { isArabic, runTurn, saveTurn } from "@/agent/run";
import { LlmUnavailable } from "@/agent/llm";
import { allowRequest } from "@/lib/rate-limit";
import { transcribe } from "@/voice/stt";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 4_000_000;
const MAX_TURNS = 30;

export const POST = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  withSandbox(req, async (sandbox) => {
    const call = await getCall(sandbox, (await ctx.params).id);
    if (!call) return fail(404, "Call not found.");
    if (call.turns >= MAX_TURNS) return fail(429, "This call is long enough. Hang up and start a new one.");
    if (!(await allowRequest(req, "turn", 20, 300))) return fail(429, "Slow down a little: too many turns from this address.");

    let utterance = "";
    let language: "en" | "ar" = call.language === "ar" ? "ar" : "en";
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const audio = (await req.formData()).get("audio");
      if (!(audio instanceof Blob) || audio.size === 0) return fail(422, "No audio received.");
      if (audio.size > MAX_AUDIO_BYTES) return fail(413, "That recording is too long.");
      const heard = await transcribe(audio);
      utterance = heard.text;
      language = heard.language;
    } else {
      utterance = String((await req.json().catch(() => ({})))?.text ?? "").trim().slice(0, 500);
      if (utterance) language = isArabic(utterance) ? "ar" : "en";
    }
    if (!utterance) return fail(422, "I didn't catch that. Try again.");

    const turn = call.turns + 1;
    try {
      const result = await runTurn({
        callId: call.id,
        turn,
        caller: { customerId: call.customer_id, name: call.customer_name },
        language,
        pendingCancel: call.pending_cancel,
        history: call.history,
        utterance,
        zid: zidFor(sandbox, language),
      });
      await saveTurn(call.id, turn, language, utterance, result, call.history);
      return NextResponse.json({ heard: utterance, reply: result.reply, language, model: result.model, tools: result.tools.map((t) => ({ tool: t.tool, args: t.args, outcome: t.outcome })) });
    } catch (err) {
      if (err instanceof LlmUnavailable) console.error("llm unavailable:", err.message);
      if (err instanceof LlmUnavailable) return fail(503, "The agent's model is busy right now. Try again in a moment.");
      throw err;
    }
  });
