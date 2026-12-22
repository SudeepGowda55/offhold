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

  it("a yes cancels whatever the model would say", async () => {
    for (const said of ["Yes, cancel it.", "Yes, I'm sure"]) {
      zid = fakeZid([order(1048, 502, "new")]);
      const r = await turn(2, said, armed, ["Would you like a callback?"]);
      expect(r.reply).toMatch(/1048 is cancelled/);
      expect(zid.writes).toHaveLength(1);
    }
  });

  it("a cancel that didn't happen is never announced", async () => {
    for (const claim of ["Your order has been cancelled.", "Done, it's cancelled.", "I've just cancelled that for you.", "تم إلغاء طلبك."]) {
      const r = await turn(2, "Is it done?", armed, [claim]);
      expect(r.reply).toMatch(/haven't cancelled it yet.*1048.*Do you want me to cancel it/);
      expect((await turn(1, "I want to cancel my order.", null, [claim])).reply).toMatch(/Do you want me to cancel it/);
    }
    expect(zid.writes).toEqual([]);
  });

  // Whatever the model says or fails to say after a held cancel, the caller hears the question.
  it.each([
    ["Get rid of 1048", "Do you want me to cancel it?"],
    ["ما أبغى 1048", "تبي ألغيه؟"],
  ])("a held cancel is always followed by its question: %s", async (said, question) => {
    for (const model of [[ask(), "Would you like a callback?"], [ask()], [ask(), ask(), ask(), ask(), ask()], [{ tool: "get_my_orders", args: {} }, ask({ confirmed: true }), "ok"]]) {
      script.length = 0;
      const r = await turn(1, said, null, model);
      expect(r.pendingCancel).toEqual(armed);
      expect(r.reply).toContain("1048");
      expect(r.reply.endsWith(question)).toBe(true);
    }
    expect(zid.writes).toEqual([]);
  });

  it.each([
    ["Yes, but get me a person", "Would you like a callback?", "yes"],
    ["نعم بس أبي أكلم أحد", "تبي أحد يتصل فيك؟", "نعم"],
  ])("a yes to a callback offer cancels nothing: %s", async (said, offer, yes) => {
    const r = await turn(2, said, armed, [offer]);
    expect(r.reply).toBe(offer);
    await turn(3, yes, r.pendingCancel, ["The store will call you."]);
    await turn(3, yes, r.pendingCancel); // rules fallback
    expect(zid.writes).toEqual([]);
  });

  it.each([
    ["Please cancel my order", "Do you want me to cancel it?", "Yes, but get me a person", "Yes, I'm sure"],
    ["أبي ألغي طلبي", "تبي ألغيه؟", "نعم بس أبي أكلم أحد", "إيه، متأكد"],
  ])("rules fallback, start to finish: %s", async (request, question, unclear, yes) => {
    const r = await turn(1, request, null);
    expect(r.reply).toContain("1048");
    expect(r.reply.endsWith(question)).toBe(true);
    const r2 = await turn(2, unclear, r.pendingCancel);
    await turn(3, yes, r2.pendingCancel);
    expect(zid.writes).toEqual([]);
    await turn(2, yes, r.pendingCancel);
    expect(zid.writes).toEqual([{ id: 1048, status: "cancelled" }]);
  });

  it.each(["لو سمحت تلغي الإلغاء", "ابيك تلغي الإلغاء", "ألغي الإلغاء", "هذا الطلب تمام"])("a reply that keeps the order cancels nothing: %s", async (said) => {
    expect((await turn(2, said, armed, ["تمام، تركته."])).reply).toBe("تمام، تركته.");
    await turn(2, said, armed); // rules fallback
    await turn(2, said, armed, [ask({ confirmed: true })]);
    expect(zid.writes).toEqual([]);
  });

  it.each(["Yes, order 1048", "Yes, that order", "نعم، الطلب رقم 1048"])("a yes that names the order cancels it: %s", async (said) => {
    for (const model of [[], [ask({ confirmed: true })]]) {
      zid = fakeZid([order(1048, 502, "new")]);
      await turn(2, said, armed, model);
      expect(zid.writes).toEqual([{ id: 1048, status: "cancelled" }]);
    }
  });

  it("the question names the order the yes will cancel", async () => {
    zid = fakeZid([order(1048, 502, "new"), order(1050, 502, "new")]);
    const r = await turn(2, "No wait, order 1050", armed, [{ tool: "cancel_order", args: { order_id: 1050 } }]);
    expect(r.reply).toMatch(/Order 1050 .*Do you want me to cancel it\?$/);
    await turn(3, "Yes", r.pendingCancel);
    expect(zid.writes).toEqual([{ id: 1050, status: "cancelled" }]);
  });

  it("the re-asked question can be answered", async () => {
    const r = await turn(2, "Is it done?", armed, ["It has been cancelled."]);
    expect(r.pendingCancel).toEqual({ orderId: 1048, turn: 2 });
    await turn(3, "Yes", r.pendingCancel);
    expect(zid.writes).toHaveLength(1);
  });
});
