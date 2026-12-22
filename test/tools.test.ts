import { describe, expect, it } from "vitest";
import { fallbackTurn } from "@/agent/fallback";
import { runTool, type ToolContext } from "@/agent/tools";
import { fakeZid, order } from "./fake-zid";

function ctx(zid: ReturnType<typeof fakeZid>, turn = 1, customerId: number | null = 502): ToolContext {
  return { callId: "00000000-0000-0000-0000-000000000000", turn, caller: { customerId, name: "Faisal" }, language: "en", utterance: "Yes.", pendingCancel: null, zid, log: false };
}

describe("tools", () => {
  it("get_my_orders returns only the caller's orders", async () => {
    const zid = fakeZid([order(1048, 502, "new"), order(1042, 503, "ready")]);
    const out = await runTool(ctx(zid), "get_my_orders", {});
    expect((out.result as { orders: { order_id: number }[] }).orders.map((o) => o.order_id)).toEqual([1048]);
  });

  it("a cancel takes two turns and writes once", async () => {
    const zid = fakeZid([order(1048, 502, "new")]);
    const c = ctx(zid, 1);
    expect((await runTool(c, "cancel_order", { order_id: 1048, confirmed: true })).outcome).toBe("needs_confirmation");
    expect(zid.writes).toHaveLength(0);
    c.turn = 2;
    expect((await runTool(c, "cancel_order", { order_id: 1048, confirmed: true })).outcome).toBe("cancelled");
    expect(zid.writes).toEqual([{ id: 1048, status: "cancelled" }]);
  });

  it("the rules fallback follows the same policy", async () => {
    const zid = fakeZid([order(1048, 502, "new"), order(1042, 503, "ready")]);
    const c = ctx(zid, 1);
    expect((await fallbackTurn(c, "Tell me about order 1042", [])).reply).toMatch(/can't find an order/);
    for (const [said, last] of [["Can someone from the store call me back first?", ""], ["ابي موظف يتصل فيني", ""], ["yes please", "I can ask the store team to call you back."]])
      expect((await fallbackTurn(c, said, [], last)).tools.map((t) => t.outcome)).toEqual(["handoff"]);
    const ask = await fallbackTurn(c, "Please cancel my order", []);
    expect(ask.reply).toMatch(/Do you want me to cancel it\?/);
    c.turn = 2;
    expect((await fallbackTurn(c, "Yes please", [])).reply).toMatch(/order 1048 is cancelled/);
    expect(zid.writes).toEqual([{ id: 1048, status: "cancelled" }]);
  });
});

describe("grounding", () => {
  it("flags numbers the tools never returned", async () => {
    const { ungroundedNumbers } = await import("@/agent/run");
    const sources = JSON.stringify({ order_id: 1046, total: "320.00 SAR", delivery_estimate: "Today, by 9 pm" });
    expect(ungroundedNumbers("Order 1046 costs 320 riyals and arrives by 9 pm.", sources)).toEqual([]);
    expect(ungroundedNumbers("Order 1042 was delivered on 18 November, 350 riyals.", sources)).toEqual(["1042", "18", "350"]);
    expect(ungroundedNumbers("طلبك رقم ١٠٤٦ في الطريق", sources)).toEqual([]);
    expect(ungroundedNumbers("It arrives on 10 December, by 4 pm, for 32 riyals.", sources)).toEqual(["10", "4", "32"]);
    expect(ungroundedNumbers("It's 320.00 riyals, by 9:00 pm.", sources)).toEqual([]);
  });

  it("only names orders a tool touched this turn", async () => {
    const { unverifiedOrderNumbers } = await import("@/agent/run");
    expect(unverifiedOrderNumbers("Your order 1046 is out for delivery.", [])).toEqual(["1046"]);
    expect(unverifiedOrderNumbers("I can't find order 1042 on your account.", [{ args: { order_id: 1042 }, result: { error: "no" } }])).toEqual([]);
    expect(unverifiedOrderNumbers("Order 1046 arrives by 9 pm.", [{ args: {}, result: { orders: [{ order_id: 1046 }] } }])).toEqual([]);
  });
});
