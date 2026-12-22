// The rules that keep the agent safe. They run in code, around every tool, so no prompt
// (or prompt injection) can widen what a caller is allowed to see or change.
import type { ZidOrder } from "@/zid/client";

export type Caller = { customerId: number | null; name: string | null };

export type PendingCancel = { orderId: number; turn: number } | null;

export type Decision =
  | { allow: true }
  | { allow: false; outcome: "blocked:not_verified" | "blocked:not_callers_order" | "blocked:not_new" | "needs_confirmation"; say: string };

export function canReadOrders(caller: Caller): Decision {
  return caller.customerId === null
    ? { allow: false, outcome: "blocked:not_verified", say: "The caller's number isn't on file with the store, so no orders can be read. Offer a callback from the store team." }
    : { allow: true };
}

// Same answer for "doesn't exist" and "belongs to someone else", so the agent can't be used
// to learn which order numbers exist.
export function canReadOrder(caller: Caller, order: ZidOrder | null): Decision {
  const verified = canReadOrders(caller);
  if (!verified.allow) return verified;
  return order && order.customer?.id === caller.customerId
    ? { allow: true }
    : { allow: false, outcome: "blocked:not_callers_order", say: "There is no order with that number on this caller's account. Don't confirm or deny that it exists for anyone else." };
}

// Whole words only: "لا" is inside "السلام" and "ما" is inside "تمام".
const words = (s: string) =>
  s.toLowerCase().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[أإآ]/g, "ا").replace(/[\p{M}'’]/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");

const CANCEL_WORDS = "cancel الغيه الغي الغها تلغي تلغيه تلغيها".split(" ");
const ORDER_WORDS = "order الطلب طلبي".split(" ");
const YES = new Set([...CANCEL_WORDS, ..."yes yeah yep yup sure ok okay do ahead confirm confirmed absolutely definitely certainly نعم ايوه ايوة ايوا ايه اي اكيد تمام طيب متاكد متاكدة بالتاكيد طبعا موافق موافقة صحيح".split(" ")]);
const WITH_YES = new Set([...ORDER_WORDS, ..."please go and it that this the my number now just thanks رقم الحين الان انا لو سمحت من فضلك شكرا".split(" ")]);
// Phrases whose words don't agree on their own: "I want the order" is not "I want to cancel".
const YES_PHRASES = /(?<= )(?:i(?:m| am) (?:absolutely |very )?(?:sure|certain)|that(?:s| is) (?:right|correct)|of course|(?:i do|correct)(?= $)|i confirm|(?:i (?:do )?want|(?:id|i would) like) (?:you )?to(?= (?:cancel|confirm|do|$))|(?:ابي|ابغي|ابغى|اريد)(?= الغ)|(?:ابيك|ابغاك|اريدك)(?= تلغي))(?= )/g;
// "Cancellation" agrees only as what the caller wants: "cancel the cancellation" means keep the order.
const WANTED_CANCELLATION = /(?<= (?:ابي|ابغي|ابغى|اريد)) (?:ال)?الغاء(?= )/g;
const NO = new Set("no not dont nope keep لا ما مو".split(" "));

// The whole reply has to be a yes: "No, that's okay" and "ok, is the Royal Oud in stock?" are not.
export function saysYes(utterance: string, orderId: number): boolean {
  if (/[?؟]/.test(utterance)) return false; // "You sure?" asks, it doesn't agree
  // "Order 1048" and "that order" only name what was asked about, unless the caller says to confirm or do it, or that it is fine.
  const named = new RegExp(`(?<! (?:confirm|do)(?: the| my| that| this)?) (?:(?:order|(?:ال)?طلب|طلبي) (?:(?:number|رقم) )?${orderId}|(?:that|this) order|هذا الطلب)(?= )(?! (?:ok|okay|confirm|confirmed|تمام|طيب|صحيح) )`, "g");
  const said = words(` ${words(utterance).join(" ")} `.replace(named, ` ${orderId}`).replace(/(?<= cancel (?:the|my|that|this)) cancel(?= )/g, " cancellation").replace(WANTED_CANCELLATION, " الغي").replace(/ thank you(?= )/g, " thanks").replace(/ for me(?= )/g, "").replace(YES_PHRASES, "yes"));
  // "Confirm my order" keeps it: any other mention of an order only counts next to a cancel word.
  if (said.some((w) => ORDER_WORDS.includes(w)) && !said.some((w) => CANCEL_WORDS.includes(w))) return false;
  return said.some((w) => YES.has(w)) && said.every((w) => YES.has(w) || WITH_YES.has(w) || w === String(orderId));
}

export const saysNo = (utterance: string) => words(utterance).some((w) => NO.has(w));

export const askedLastTurn = (pending: PendingCancel, turn: number) => pending?.turn === turn - 1;

// Cancelling is the only write. It needs: the caller's own order, status still "new", and a
// yes in the caller's own words, in the turn right after the one where the agent asked.
export function canCancel(caller: Caller, order: ZidOrder | null, pending: PendingCancel, turn: number, confirmed: boolean, utterance: string): Decision {
  const owns = canReadOrder(caller, order);
  if (!owns.allow) return owns;
  if (order!.order_status.code !== "new")
    return { allow: false, outcome: "blocked:not_new", say: `Order ${order!.id} is already "${order!.order_status.name}", so it can no longer be cancelled on a call. Offer a callback from the store team.` };
  const agreed = pending?.orderId === order!.id && askedLastTurn(pending, turn) && saysYes(utterance, order!.id);
  if (agreed && confirmed) return { allow: true };
  return {
    allow: false,
    outcome: "needs_confirmation",
    say: agreed
      ? `The caller was already asked to confirm cancelling order ${order!.id} and said yes. Call cancel_order again now with confirmed=true; don't ask again.`
      : `Order ${order!.id} is not cancelled. If the caller just said no, leave it and tell them so. Otherwise read the order back and ask them to say yes to cancel it; call cancel_order with confirmed=true only after they agree in their next reply.`,
  };
}
