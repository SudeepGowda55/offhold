import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeZid, order } from "./fake-zid";

// A scripted model: each entry is one model message (text, or a tool call).
const script: (string | { tool: string; args: object })[] = [];
vi.mock("@/agent/llm", () => {
  class LlmUnavailable extends Error {}
  return {
    LlmUnavailable,
    chat: async () => {
      const next = script.shift();
      if (next === undefined) throw new LlmUnavailable("empty script");
      const message = typeof next === "string"
        ? { role: "assistant", content: next }
        : { role: "assistant", content: null, tool_calls: [{ id: "1", type: "function", function: { name: next.tool, arguments: JSON.stringify(next.args) } }] };
      return { message, model: "stub" };
    },
  };
});
const { runTurn } = await import("@/agent/run");

type Pending = { orderId: number; turn: number } | null;
const ask = (args: object = {}) => ({ tool: "cancel_order", args: { order_id: 1048, ...args } });
const armed = { orderId: 1048, turn: 1 };

let zid: ReturnType<typeof fakeZid>;
beforeEach(() => { zid = fakeZid([order(1048, 502, "new")]); script.length = 0; });

const turn = (n: number, utterance: string, pendingCancel: Pending, model: typeof script = []) => {
  script.push(...model);
  return runTurn({ callId: "00000000-0000-0000-0000-000000000000", turn: n, caller: { customerId: 502, name: "Faisal" }, language: /[\u0600-\u06FF]/.test(utterance) ? "ar" : "en", pendingCancel, history: [], utterance, zid, log: false });
};

describe("cancelling needs the caller's own yes", () => {
  it.each(["No, that's okay, keep it", "No, I'm not sure", "Are you sure it's on the way?", "ok, is the Royal Oud in stock?", "لا، تمام خلاص"])("rules fallback: %s", async (said) => {
    for (const n of [2, 5]) await turn(n, said, armed);
    expect(zid.writes).toEqual([]);
  });

  it("a declined cancel stays declined, whatever the model does", async () => {
    const r = await turn(2, "No, keep it.", armed, ["No problem, I've left order 1048 as it is."]);
    expect(r.reply).toBe("No problem, I've left order 1048 as it is.");
    const r2 = await turn(2, "No, keep it.", armed, [ask({ confirmed: true }), ask(), "No problem."]);
    await turn(3, "ok thanks", r2.pendingCancel, ["You're welcome."]);
    expect(zid.writes).toEqual([]);
  });

  it("a yes cancels even if the model forgets to", async () => {
    for (const model of [["Your order has been cancelled."], [ask(), "Shall I cancel it?"], [ask({ confirmed: true }), "Done, order 1048 is cancelled."]]) {
      zid = fakeZid([order(1048, 502, "new")]);
      const r = await turn(2, "Yes, cancel it.", armed, model);
      expect(r.reply).toMatch(/1048 is cancelled/);
      expect(zid.writes).toHaveLength(1);
    }
  });

  it("a cancel that didn't happen is never announced", async () => {
    for (const claim of ["Your order has been cancelled.", "Done, it's cancelled.", "I've just cancelled that for you.", "تم إلغاء طلبك."]) {
      const r = await turn(1, "I want to cancel my order.", null, [ask(), claim]);
      expect(r.reply).toMatch(/haven't cancelled order 1048 yet/);
      expect(r.pendingCancel).toEqual(armed);
      expect((await turn(1, "I want to cancel my order.", null, [claim])).reply).toMatch(/Do you want me to cancel it/);
    }
    expect(zid.writes).toEqual([]);
  });

  it("the re-asked question can be answered", async () => {
    const r = await turn(2, "Is it done?", armed, ["It has been cancelled."]);
    expect(r.pendingCancel).toEqual({ orderId: 1048, turn: 2 });
    await turn(3, "Yes", r.pendingCancel);
    expect(zid.writes).toHaveLength(1);
  });
});
