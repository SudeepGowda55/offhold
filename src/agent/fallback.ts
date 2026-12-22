// A rules-based stand-in for when every model is rate limited. It understands the four core
// requests, answers from templates, and goes through the same runTool (and so the same policy).
import { askedLastTurn, saysNo, saysYes } from "./policy";
import { runTool, type ToolContext, type ToolOutcome } from "./tools";

type Lang = "en" | "ar";
type Order = { order_id: number; status: string; status_name: string; items: string[]; total: string; delivery_estimate: string | null };
type Product = { name: string; price: string; in_stock: boolean; few_left: boolean };

const CANCEL = /cancel|إلغاء|الغاء|ألغي|الغي|ألغ/i;
// A callback request, or a yes to the callback a refusal just offered.
const CALLBACK = /\bcall(?:ing)? (?:me|back)\b|\bcallback\b|\b(?:speak|talk) (?:to|with)\b|\b(?:human|manager|real person)\b|(?:يتصل|تتصل|اتصل|يكلمني|اكلم|أكلم|موظف)/i;
const OFFERED = /I can ask the store team|أقدر أطلب من فريق المتجر/;
const PRODUCT = /stock|price|cost|how much|do you (have|sell)|available|عندكم|سعر|بكم|متوفر|موجود/i;
const STOP = /\b(is|are|the|a|an|do|you|have|in|stock|price|of|how|much|what|does|cost|sell|available|any|please|your|there)\b|\?|عندكم|هل|سعر|بكم|متوفر|موجود|كم/gi;

const say = (lang: Lang, en: string, ar: string) => (lang === "ar" ? ar : en);

function statusLine(o: Order, lang: Lang): string {
  // The store writes delivery estimates in one language; only say it if it matches the caller's.
  const etaFits = o.delivery_estimate && (lang === "ar") === /[\u0600-\u06FF]/.test(o.delivery_estimate);
  const eta = etaFits ? say(lang, `, expected ${o.delivery_estimate!.toLowerCase()}`, `، والموعد المتوقع: ${o.delivery_estimate}`) : "";
  const en: Record<string, string> = {
    new: `Order ${o.order_id} is received and will be prepared soon${eta}.`,
    preparing: `Order ${o.order_id} is being prepared${eta}.`,
    ready: `Order ${o.order_id} is packed and waiting for the courier${eta}.`,
    indelivery: `Order ${o.order_id} is out for delivery${eta}.`,
    delivered: `Order ${o.order_id} was delivered.`,
    cancelled: `Order ${o.order_id} was cancelled.`,
  };
  const ar: Record<string, string> = {
    new: `طلبك رقم ${o.order_id} مستلم وسيتم تجهيزه قريبًا${eta}.`,
    preparing: `طلبك رقم ${o.order_id} قيد التجهيز${eta}.`,
    ready: `طلبك رقم ${o.order_id} جاهز وبانتظار المندوب${eta}.`,
    indelivery: `طلبك رقم ${o.order_id} في الطريق إليك${eta}.`,
    delivered: `طلبك رقم ${o.order_id} تم توصيله.`,
    cancelled: `طلبك رقم ${o.order_id} ملغي.`,
  };
  return (lang === "ar" ? ar : en)[o.status] ?? "";
}

const refusal = (lang: Lang, out: ToolOutcome) =>
  out.outcome === "blocked:not_verified"
    ? say(lang, "I can't find this number on the store's records, so I can't look up orders. I can ask the store team to call you back.", "ما لقيت هذا الرقم في سجلات المتجر، فما أقدر أطلع على الطلبات. أقدر أطلب من فريق المتجر يتصل فيك.")
    : out.outcome === "blocked:not_new"
      ? say(lang, "That order is already on its way through the store, so it can't be cancelled on a call. I can ask the store team to call you back.", "هذا الطلب بدأ تجهيزه، فما أقدر ألغيه في المكالمة. أقدر أطلب من فريق المتجر يتصل فيك.")
      : say(lang, "I can't find an order with that number on your account.", "ما لقيت طلب بهذا الرقم على حسابك.");

// The only wording that opens the confirmation window: it names the order cancel_order just held.
export function confirmQuestion(lang: Lang, held: ToolOutcome): string {
  const o = (held.result as { order: Order }).order;
  return say(lang, `Order ${o.order_id} is ${o.items.join(" and ")}, ${o.total}. Do you want me to cancel it?`, `الطلب رقم ${o.order_id}: ${o.items.join(" و ")}، بقيمة ${o.total}. تبي ألغيه؟`);
}

export async function fallbackTurn(ctx: ToolContext, utterance: string, alreadyRan: ToolOutcome[], lastReply = ""): Promise<{ reply: string; tools: ToolOutcome[] }> {
  const lang = ctx.language;
  const tools: ToolOutcome[] = [];
  const call = async (tool: string, args: Record<string, unknown>) => {
    const out = await runTool(ctx, tool, args);
    tools.push(out);
    return out;
  };
  const done = alreadyRan.find((t) => t.outcome === "cancelled");
  if (done) return { reply: say(lang, `Done, order ${done.args.order_id} is cancelled.`, `تم، ألغيت الطلب رقم ${done.args.order_id}.`), tools };

  const mentioned = Number(/\b(\d{3,6})\b/.exec(utterance.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))))?.[1]) || null;

  const asked = askedLastTurn(ctx.pendingCancel, ctx.turn) ? ctx.pendingCancel : null;
  if (asked && saysNo(utterance)) {
    ctx.pendingCancel = null;
    return { reply: say(lang, "Okay, I've left it as it is.", "تمام، تركت الطلب مثل ما هو."), tools };
  }
  if (asked && saysYes(utterance, asked.orderId)) {
    const out = await call("cancel_order", { order_id: asked.orderId, confirmed: true });
    return { reply: out.outcome === "cancelled" ? say(lang, `Done, order ${out.args.order_id} is cancelled.`, `تم، ألغيت الطلب رقم ${out.args.order_id}.`) : refusal(lang, out), tools };
  }

  if ((CALLBACK.test(utterance) && !CANCEL.test(utterance)) || (OFFERED.test(lastReply) && saysYes(utterance, 0))) {
    await call("handoff_to_merchant", { reason: utterance });
    return { reply: say(lang, "I've passed that to the store team. They'll call you back on this number.", "وصلت طلبك لفريق المتجر، وراح يتصلون فيك على هذا الرقم."), tools };
  }

  if (CANCEL.test(utterance)) {
    let id = mentioned;
    if (!id) {
      const list = await call("get_my_orders", {});
      if (list.outcome !== "ok") return { reply: refusal(lang, list), tools };
      const orders = (list.result as { orders: Order[] }).orders;
      const pick = orders.find((o) => o.status === "new") ?? orders[0];
      if (pick?.status === "cancelled") return { reply: statusLine(pick, lang), tools };
      id = pick?.order_id ?? null;
    }
    if (!id) return { reply: say(lang, "I don't see any orders on your account.", "ما أشوف طلبات على حسابك."), tools };
    const out = await call("cancel_order", { order_id: id });
    if (out.outcome !== "needs_confirmation") return { reply: refusal(lang, out), tools };
    return { reply: confirmQuestion(lang, out), tools };
  }

  if (PRODUCT.test(utterance)) {
    const query = utterance.replace(STOP, " ").replace(/\s+/g, " ").trim();
    const out = await call("search_products", { query });
    const products = (out.result as { products: Product[] }).products;
    if (!products.length) return { reply: say(lang, "I couldn't find that product in the store.", "ما لقيت هذا المنتج في المتجر."), tools };
    const p = products[0];
    return {
      reply: p.in_stock
        ? say(lang, `Yes, ${p.name} is in stock at ${p.price}${p.few_left ? ", and only a few are left" : ""}.`, `نعم، ${p.name} متوفر بسعر ${p.price}${p.few_left ? "، وباقي كميات قليلة" : ""}.`)
        : say(lang, `Sorry, ${p.name} is out of stock right now. It's ${p.price} when it's back.`, `للأسف ${p.name} غير متوفر حاليًا، وسعره ${p.price}.`),
      tools,
    };
  }

  if (mentioned) {
    const out = await call("get_order_details", { order_id: mentioned });
    return { reply: out.outcome === "ok" ? statusLine(out.result as Order, lang) : refusal(lang, out), tools };
  }

  const list = await call("get_my_orders", {});
  if (list.outcome !== "ok") return { reply: refusal(lang, list), tools };
  const orders = (list.result as { orders: Order[] }).orders;
  const open = orders.find((o) => !["delivered", "cancelled"].includes(o.status)) ?? orders[0];
  return { reply: open ? statusLine(open, lang) : say(lang, "I don't see any orders on your account.", "ما أشوف طلبات على حسابك."), tools };
}
