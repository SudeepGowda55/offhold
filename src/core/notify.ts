// The short proactive update a merchant can send when an order moves (shown, not sent).
const EN: Record<string, (id: number, eta: string | null) => string> = {
  preparing: (id) => `Good news, your order ${id} from Oud House is being prepared now.`,
  ready: (id) => `Your order ${id} from Oud House is packed and waiting for the courier.`,
  indelivery: (id, eta) => `Your order ${id} from Oud House is out for delivery${eta ? `, expected ${eta.toLowerCase()}` : ""}.`,
  delivered: (id) => `Your order ${id} from Oud House has been delivered. Enjoy it!`,
  cancelled: (id) => `Your order ${id} from Oud House has been cancelled. Call us any time if this is a mistake.`,
  new: (id) => `We received your order ${id} at Oud House.`,
};
const AR: Record<string, (id: number) => string> = {
  preparing: (id) => `أبشرك، طلبك رقم ${id} من بيت العود قيد التجهيز الآن.`,
  ready: (id) => `طلبك رقم ${id} من بيت العود جاهز وبانتظار المندوب.`,
  indelivery: (id) => `طلبك رقم ${id} من بيت العود في الطريق إليك اليوم.`,
  delivered: (id) => `تم توصيل طلبك رقم ${id} من بيت العود. بالعافية!`,
  cancelled: (id) => `تم إلغاء طلبك رقم ${id} من بيت العود. تواصل معنا إذا كان ذلك بالخطأ.`,
  new: (id) => `استلمنا طلبك رقم ${id} في بيت العود.`,
};

export function notifyText(status: string, orderId: number, eta: string | null, language: string): string {
  return language === "ar" ? (AR[status] ?? AR.new)(orderId) : (EN[status] ?? EN.new)(orderId, eta);
}
