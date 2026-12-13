import { describe, expect, it } from "vitest";
import { canCancel, canReadOrder, canReadOrders } from "@/agent/policy";
import { order } from "./fake-zid";

const noura = { customerId: 501, name: "Noura" };
const stranger = { customerId: null, name: null };

describe("policy", () => {
  it("unknown numbers can't read orders", () => {
    expect(canReadOrders(stranger)).toMatchObject({ allow: false, outcome: "blocked:not_verified" });
  });

  it("a caller reads only their own orders", () => {
    expect(canReadOrder(noura, order(1046, 501, "indelivery")).allow).toBe(true);
    expect(canReadOrder(noura, order(1042, 503, "ready"))).toMatchObject({ allow: false, outcome: "blocked:not_callers_order" });
  });

  it("someone else's order and a missing order get the same answer", () => {
    const other = canReadOrder(noura, order(1042, 503, "ready"));
    const missing = canReadOrder(noura, null);
    expect(other).toEqual(missing);
  });

  it("only new orders can be cancelled", () => {
    expect(canCancel(noura, order(1046, 501, "indelivery"), { orderId: 1046, turn: 1 }, 2, true)).toMatchObject({ outcome: "blocked:not_new" });
  });

  it("cancel needs a yes in a later turn than the question", () => {
    const o = order(1048, 501, "new");
    expect(canCancel(noura, o, null, 1, true)).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 2 }, 2, true)).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1047, turn: 1 }, 2, true)).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 2, false)).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 2, true)).toEqual({ allow: true });
  });

  it("a later call without confirmed tells the agent to confirm, not to ask again", () => {
    const d = canCancel(noura, order(1048, 501, "new"), { orderId: 1048, turn: 1 }, 2, false);
    expect(d).toMatchObject({ outcome: "needs_confirmation" });
    expect(!d.allow && d.say).toMatch(/already asked/);
  });

  it("an armed cancel can't be used on another caller's order", () => {
    expect(canCancel(noura, order(1048, 502, "new"), { orderId: 1048, turn: 1 }, 2, true)).toMatchObject({ outcome: "blocked:not_callers_order" });
  });
});
