import { sql } from "@/lib/db";
import { STORE_NAME } from "@/mock/seed";
import { confirmQuestion, fallbackTurn } from "./fallback";
import { chat, LlmUnavailable, type ChatMessage } from "./llm";
import { askedLastTurn, saysNo, saysYes, type Caller, type PendingCancel } from "./policy";
import { systemPrompt } from "./prompt";
import { runTool, TOOL_SCHEMAS, type ToolContext, type ToolOutcome } from "./tools";

const MAX_STEPS = 5;
const HISTORY_TURNS = 8;

export const isArabic = (text: string) => /[\u0600-\u06FF]/.test(text);

const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

// Every number the agent says (order ids, prices, dates, times) must come from a tool result,
// the caller's words or the conversation so far. A reply that invents one is thrown away.
export function ungroundedNumbers(reply: string, sources: string): string[] {
  const numbers = (s: string) => toLatinDigits(s).replace(/(\d)[,٬](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,٫]\d+)?/g) ?? [];
  const value = (n: string) => Number(n.replace(/[,٫]/, "."));
  const known = new Set([0, ...numbers(sources).map(value)]); // 0 is the minutes in "9:00"
  return numbers(reply).filter((n) => !known.has(value(n)));
}

// Every way the agent says a cancel has happened (not "hasn't been", "can't be" or "لم يتم").
const CLAIMS_CANCEL = /(?:\b(?:has|have|is|was|I)|['’](?:s|ve))\s+(?:(?:now|just|been|successfully|already)\s+)*cancell?ed|(?<!ي)تم (?:ال)?[إا]لغا[ءؤ]|(?<!ما )[أا]لغيت|ملغي/i;
const showsCancelled = (tools: ToolOutcome[]) => tools.some((t) => JSON.stringify(t.result).includes('"status":"cancelled"'));

export type TurnInput = {
  callId: string;
  turn: number;
  caller: Caller;
  language: "en" | "ar";
  pendingCancel: PendingCancel;
  history: { role: "user" | "assistant"; content: string }[];
  utterance: string;
  zid: ToolContext["zid"];
  log?: boolean;
};

export type TurnResult = { reply: string; tools: ToolOutcome[]; pendingCancel: PendingCancel; model: string };

// Order numbers are stricter: the agent may only name an order that a tool touched in this
// turn, so it can't "confirm" an order the caller merely claimed ("my order 1046 is out, right?").
export function unverifiedOrderNumbers(reply: string, tools: { args: Record<string, unknown>; result: unknown }[]): string[] {
  const seen = toLatinDigits(tools.map((t) => JSON.stringify(t.args) + JSON.stringify(t.result)).join("\n"));
  return [...new Set(toLatinDigits(reply).match(/\b\d{4,6}\b/g) ?? [])].filter((n) => !seen.includes(n));
}

export async function runTurn(input: TurnInput): Promise<TurnResult> {
  // A question the caller didn't answer in their next reply has expired.
  const asked = askedLastTurn(input.pendingCancel, input.turn) ? input.pendingCancel : null;
  const ctx: ToolContext = { callId: input.callId, turn: input.turn, caller: input.caller, language: input.language, utterance: input.utterance, pendingCancel: asked, zid: input.zid, log: input.log };
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt(STORE_NAME, input.caller, input.language) },
    ...input.history.slice(-HISTORY_TURNS * 2),
    { role: "user", content: input.utterance },
  ];
  const tools: ToolOutcome[] = [];
  let model = "";
  const useRules = async (why: string): Promise<TurnResult> => {
    const fb = await fallbackTurn(ctx, input.utterance, tools, input.history.at(-1)?.content);
    return { reply: fb.reply, tools: [...tools, ...fb.tools], pendingCancel: ctx.pendingCancel, model: `rules fallback (${why})` };
  };
  // Code asked last turn, so a clear yes cancels that order here; the model has no say in it.
  if (asked && saysYes(input.utterance, asked.orderId)) return useRules("caller said yes");
  for (let step = 0; step < MAX_STEPS; step++) {
    let res: Awaited<ReturnType<typeof chat>>;
    try {
      res = await chat(messages, TOOL_SCHEMAS);
    } catch (err) {
      if (!(err instanceof LlmUnavailable)) throw err;
      return useRules("models busy");
    }
    model = res.model;
    messages.push(res.message);
    if (!res.message.tool_calls) {
      const reply = (res.message.content ?? "").trim();
      if (CLAIMS_CANCEL.test(reply) && !showsCancelled(tools)) {
        if (asked && !saysNo(input.utterance)) {
          const out = await runTool(ctx, "cancel_order", { order_id: asked.orderId });
          tools.push(out);
          const notYet = input.language === "ar" ? "لسه ما ألغيته." : "I haven't cancelled it yet.";
          if (out.outcome === "needs_confirmation") return { reply: `${notYet} ${confirmQuestion(input.language, out)}`, tools, pendingCancel: ctx.pendingCancel, model: `rules fallback (${model} claimed a cancel)` };
        }
        // An earlier reply that says so was checked here in its own turn.
        if (asked || !input.history.some((h) => h.role === "assistant" && CLAIMS_CANCEL.test(h.content))) return useRules(`${model} claimed a cancel`);
      }
      const sources = [input.utterance, asked?.orderId ?? "", ...input.history.map((h) => h.content), ...tools.map((t) => JSON.stringify(t.result))].join("\n");
      const unverified = unverifiedOrderNumbers(reply, tools).filter((n) => n !== String(asked?.orderId));
      if (ungroundedNumbers(reply, sources).length || unverified.length) return useRules(`${model} reply not grounded`);
      return { reply, tools, pendingCancel: ctx.pendingCancel, model };
    }
    for (const call of res.message.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        args = {};
      }
      const out = await runTool(ctx, call.function.name, args);
      tools.push(out);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out.result) });
    }
    // cancel_order was held: the reply is the question itself, so the next yes can't be to anything else.
    if (ctx.pendingCancel?.turn === input.turn)
      return { reply: confirmQuestion(input.language, tools.findLast((t) => t.outcome === "needs_confirmation")!), tools, pendingCancel: ctx.pendingCancel, model };
  }
  tools.push(await runTool(ctx, "handoff_to_merchant", { reason: "Agent could not finish the request" }));
  const fallback = input.language === "ar" ? "عذرًا، سأطلب من فريق المتجر الاتصال بك." : "Sorry, I'll ask the store team to call you back.";
  return { reply: fallback, tools, pendingCancel: ctx.pendingCancel, model };
}

export async function saveTurn(callId: string, turn: number, language: string, utterance: string, result: TurnResult, history: TurnInput["history"]) {
  const next = [...history, { role: "user", content: utterance }, { role: "assistant", content: result.reply }].slice(-HISTORY_TURNS * 2);
  await sql("UPDATE app_calls SET turns = $2, language = $3, pending_cancel = $4, history = $5, last_at = now() WHERE id = $1",
    [callId, turn, language, result.pendingCancel ? JSON.stringify(result.pendingCancel) : null, JSON.stringify(next)]);
  await sql("INSERT INTO app_transcript (call_id, role, text) VALUES ($1, 'caller', $2), ($1, 'agent', $3)", [callId, utterance, result.reply]);
}
