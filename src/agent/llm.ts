// One OpenAI-compatible chat client with a provider switch. On a 429 or 5xx it moves down
// the chain (other Groq models have separate quotas, then Kimi on Bedrock, then Mistral) so a live call keeps going.

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

type Target = { provider: string; url: string; key: string | undefined; model: string };

const GROQ = "https://api.groq.com/openai/v1/chat/completions";
const MISTRAL = "https://api.mistral.ai/v1/chat/completions";
// Kimi K3.1 in Sydney: slower, but not bound by Groq's daily free limit.
const BEDROCK = "https://bedrock-runtime.ap-southeast-2.amazonaws.com/openai/v1/chat/completions";
const OPENAI = "https://api.openai.com/v1/chat/completions";

export function chain(): Target[] {
  const groq = (model: string): Target => ({ provider: "groq", url: GROQ, key: process.env.GROQ_API_KEY, model });
  const mistral: Target = { provider: "mistral", url: MISTRAL, key: process.env.MISTRAL_API_KEY, model: "mistral-small-latest" };
  const bedrock: Target = { provider: "bedrock", url: BEDROCK, key: process.env.AWS_BEARER_TOKEN_BEDROCK, model: "global.moonshotai.kimi-k3.1" };
  const openai: Target = { provider: "openai", url: OPENAI, key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || "gpt-5.4-mini" };
  // Only models that reliably call tools; anything weaker is worse than the rules fallback.
  const groqChain = [groq(process.env.GROQ_MODEL || "openai/gpt-oss-120b"), groq("openai/gpt-oss-20b")];
  const order =
    process.env.LLM_PROVIDER === "openai" ? [openai, ...groqChain, bedrock, mistral]
    : process.env.LLM_PROVIDER === "mistral" ? [mistral, ...groqChain, bedrock]
    : [...groqChain, bedrock, mistral];
  return order.filter((t) => t.key);
}

export class LlmUnavailable extends Error {}

export async function chat(messages: ChatMessage[], tools: readonly unknown[]): Promise<{ message: Extract<ChatMessage, { role: "assistant" }>; model: string }> {
  const targets = chain();
  if (!targets.length) throw new LlmUnavailable("No model key is configured.");
  let lastError = "";
  for (const t of targets) {
    const body: Record<string, unknown> = { model: t.model, messages, tools, tool_choice: "auto" };
    // OpenAI's current models take max_completion_tokens and only the default temperature.
    if (t.provider === "openai") body.max_completion_tokens = 800;
    else Object.assign(body, { temperature: 0.2, max_tokens: t.provider === "bedrock" ? 2000 : 500 }); // Kimi reasons before it answers
    if (t.model.startsWith("openai/gpt-oss")) body.reasoning_effort = "low";
    // Groq's per-minute token window refills continuously: a short wait beats a weaker model.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(t.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${t.key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      }).catch((err: Error) => ({ ok: false, status: 0, text: async () => err.message }) as Response);
      if (res.ok) {
        const json = (await res.json()) as { choices: { message: { content: string | null; tool_calls?: ToolCall[] } }[] };
        const m = json.choices[0].message;
        return { message: { role: "assistant", content: m.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim() || null, tool_calls: m.tool_calls?.length ? m.tool_calls : undefined }, model: `${t.provider}:${t.model}` };
      }
      // Rate limits, outages, retired models and malformed tool calls all move to the next model.
      const text = await res.text();
      lastError = `${t.provider}:${t.model} ${res.status} ${text.slice(0, 200)}`;
      // Bedrock's limit is on bursts and names no wait.
      const wait = t.provider === "bedrock" ? 1.5 : Number(/try again in ([\d.]+)s/.exec(text)?.[1]);
      if (res.status !== 429 || !(wait <= 4) || attempt > 0) break;
      await new Promise((r) => setTimeout(r, wait * 1000 + 150));
    }
    console.warn("llm fallback:", lastError);
  }
  throw new LlmUnavailable(lastError);
}
