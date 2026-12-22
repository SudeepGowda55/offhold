import { describe, expect, it } from "vitest";
import { canCancel, canReadOrder, canReadOrders, saysNo, saysYes } from "@/agent/policy";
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
    expect(canCancel(noura, order(1046, 501, "indelivery"), { orderId: 1046, turn: 1 }, 2, true, "Yes.")).toMatchObject({ outcome: "blocked:not_new" });
  });

  it("cancel needs a yes in a later turn than the question", () => {
    const o = order(1048, 501, "new");
    expect(canCancel(noura, o, null, 1, true, "Yes.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 2 }, 2, true, "Yes.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1047, turn: 1 }, 2, true, "Yes.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 2, false, "Yes.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 2, true, "No, keep it.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 3, true, "Yes.")).toMatchObject({ outcome: "needs_confirmation" });
    expect(canCancel(noura, o, { orderId: 1048, turn: 1 }, 2, true, "Yes.")).toEqual({ allow: true });
  });

  it("a later call without confirmed tells the agent to confirm, not to ask again", () => {
    const d = canCancel(noura, order(1048, 501, "new"), { orderId: 1048, turn: 1 }, 2, false, "Yes.");
    expect(d).toMatchObject({ outcome: "needs_confirmation" });
    expect(!d.allow && d.say).toMatch(/already asked/);
  });

  it("an armed cancel can't be used on another caller's order", () => {
    expect(canCancel(noura, order(1048, 502, "new"), { orderId: 1048, turn: 1 }, 2, true, "Yes.")).toMatchObject({ outcome: "blocked:not_callers_order" });
  });

  it("only a whole reply that agrees is a yes", () => {
    for (const yes of ["Yes, cancel it.", "Yes please", "ok go ahead", "Sure, cancel order 1048", "Cancel my order, please", "إيه، ألغيه", "ايه الغيه.", "نعم من فضلك", "أيوه، ألغي الطلب رقم ١٠٤٨"]) expect(saysYes(yes, 1048), yes).toBe(true);
    for (const no of ["No, that's okay, keep it", "No, I'm not sure", "Are you sure it's on the way?", "ok, is the Royal Oud in stock?", "لا، تمام خلاص", "Cancel order 1050 instead", "Okay where is my other order", "طيب وين طلبي", "thank you", ""]) expect(saysYes(no, 1048), no).toBe(false);
  });

  it("a no is a whole word", () => {
    for (const no of ["No, keep it.", "Don’t cancel it", "لأ", "لا، خله"]) expect(saysNo(no), no).toBe(true);
    for (const other of ["السلام عليكم، وين طلبي؟", "تمام", "I know", "Yes"]) expect(saysNo(other), other).toBe(false);
  });
});
