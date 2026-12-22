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
    for (const yes of ["Yes, cancel it.", "Yes please", "ok go ahead", "Sure, cancel order 1048", "Cancel my order, please", "إيه، ألغيه", "ايه الغيه.", "نعم من فضلك", "أيوه، ألغي الطلب رقم ١٠٤٨",
      "Yes, I'm sure", "I’m sure.", "Yes, I am absolutely sure", "yes cancel it", "Yes, that's right", "Yes, I do", "Yes, correct", "Yes, I want to cancel it", "Yeah, I'd like you to cancel that for me", "Yes, order 1048", "Yes, order number 1048 please", "Yes, that order", "Order 1048, yes", "Yes, do the cancel", "Yes please, my order 1048", "Of course", "Yes, thank you", "نعم، متأكد", "إيه أنا متأكدة", "أكيد، ألغيه الحين", "نعم أريد إلغاء الطلب", "نعم، أبي الإلغاء", "نعم، الطلب رقم 1048", "ايه طلبي رقم ١٠٤٨", "نعم، هذا الطلب", "ايه ابيك تلغيه", "طبعًا"]) expect(saysYes(yes, 1048), yes).toBe(true);
    for (const no of ["No, that's okay, keep it", "No, I'm not sure", "Are you sure it's on the way?", "ok, is the Royal Oud in stock?", "لا، تمام خلاص", "Cancel order 1050 instead", "Okay where is my other order", "طيب وين طلبي", "thank you", "",
      "Yes, but call me first", "Yes, a callback please", "Yes, I'm not sure", "Of course not", "Absolutely not", "You sure?", "Cancel it?", "Ok, I want the order", "Yes, I'd like to order now", "Yes, that's my order", "Yes, cancel order 1050", "Yes, and is the Royal Oud in stock", "yes don't cancel it", "Correct my order", "Correct it", "Yes, confirm my order", "Yes, confirm order 1048", "Yes, order 1050", "Yes, order it now", "Yes, order that", "Yes, the order please", "Yes, I want order 1048", "Yes, I'd like to order 1048", "Order 1048", "Order 1048 okay", "Yes, order 1048 confirmed", "أجّل الطلب", "أجله",
      "نعم بس اتصلوا فيني أول", "إيه، أبي أحد يتصل فيني", "ايه ابي الطلب", "ايه ابي الطلب رقم 1048", "نعم، الطلب رقم 1050", "ايه هذا طلبي", "ألغي الإلغاء", "إلغاء الإلغاء", "أبي ألغي الإلغاء", "أبي إلغاء الإلغاء", "ألغي إلغاء الطلب", "لو سمحت تلغي الإلغاء", "Yes, cancel the cancellation", "Cancel the cancel", "Yes, cancel that cancel", "هذا الطلب تمام", "نعم هذا الطلب صحيح", "مو متأكد", "غير متأكد", "نعم لا تلغيه", "متأكد؟"]) expect(saysYes(no, 1048), no).toBe(false);
  });

  it("a no is a whole word", () => {
    for (const no of ["No, keep it.", "Don’t cancel it", "لأ", "لا، خله"]) expect(saysNo(no), no).toBe(true);
    for (const other of ["السلام عليكم، وين طلبي؟", "تمام", "I know", "Yes"]) expect(saysNo(other), other).toBe(false);
  });
});
