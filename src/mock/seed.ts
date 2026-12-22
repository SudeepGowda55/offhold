// Synthetic store. The Oud House name, some first names and the Royal Oud item follow the example
// on Zid's public Zid Voice page; numbers, addresses and orders are invented.
// Phone numbers use the 9665000001xx block and say "(fake)" wherever they are shown.

export const STORE_NAME = "Oud House Demo (fake)";

export type SeedProduct = {
  sku: string;
  en: string;
  ar: string;
  price: number;
  sale?: number;
  qty: number;
  infinite?: boolean;
  category: string;
};

export const PRODUCTS: SeedProduct[] = [
  { sku: "OH-ROYAL-50", en: "Royal Oud perfume, 50 ml", ar: "عطر العود الملكي ٥٠ مل", price: 320, qty: 14, category: "Perfume" },
  { sku: "OH-ROYAL-100", en: "Royal Oud perfume, 100 ml", ar: "عطر العود الملكي ١٠٠ مل", price: 540, qty: 0, category: "Perfume" },
  { sku: "OH-TAIFI-100", en: "Taifi Rose perfume, 100 ml", ar: "عطر الورد الطائفي ١٠٠ مل", price: 285, sale: 249, qty: 22, category: "Perfume" },
  { sku: "OH-MUSK-30", en: "White Musk Tahara, 30 ml", ar: "مسك الطهارة الأبيض ٣٠ مل", price: 75, qty: 60, category: "Musk" },
  { sku: "OH-MUSK-ROSE", en: "Rose Musk oil, 12 ml", ar: "دهن مسك الورد ١٢ مل", price: 95, qty: 3, category: "Musk" },
  { sku: "OH-AMBER-50", en: "Amber Nights perfume, 50 ml", ar: "عطر ليالي العنبر ٥٠ مل", price: 260, qty: 9, category: "Perfume" },
  { sku: "OH-SAFFRON-50", en: "Saffron Leather perfume, 50 ml", ar: "عطر الزعفران والجلد ٥٠ مل", price: 395, qty: 0, category: "Perfume" },
  { sku: "OH-CAMBODI-3", en: "Cambodian oud oil, 3 ml", ar: "دهن عود كمبودي ٣ مل", price: 450, qty: 5, category: "Oud oil" },
  { sku: "OH-HINDI-3", en: "Hindi oud oil, 3 ml", ar: "دهن عود هندي ٣ مل", price: 380, qty: 7, category: "Oud oil" },
  { sku: "OH-MUATTAR-50", en: "Oud Muattar chips, 50 g", ar: "عود معطر ٥٠ جرام", price: 120, qty: 40, category: "Bakhoor" },
  { sku: "OH-BAKHOOR-BOX", en: "Bakhoor gift box", ar: "صندوق بخور هدية", price: 165, qty: 18, category: "Bakhoor" },
  { sku: "OH-MAAMUL-INC", en: "Maamul incense, 12 pieces", ar: "بخور معمول ١٢ قطعة", price: 60, qty: 0, category: "Bakhoor" },
  { sku: "OH-MABKHARA", en: "Electric mabkhara burner", ar: "مبخرة كهربائية", price: 145, qty: 11, category: "Accessories" },
  { sku: "OH-TRAVEL-SET", en: "Travel atomizer set", ar: "طقم عطر للسفر", price: 85, qty: 25, category: "Accessories" },
  { sku: "OH-GIFT-AMBER", en: "Amber gift set", ar: "طقم هدايا العنبر", price: 590, qty: 4, category: "Gift sets" },
  { sku: "OH-GIFT-ROYAL", en: "Royal Oud gift set", ar: "طقم هدايا العود الملكي", price: 890, sale: 799, qty: 2, category: "Gift sets" },
  { sku: "OH-GIFT-MINI", en: "Discovery minis, 5 x 5 ml", ar: "مجموعة عينات ٥ × ٥ مل", price: 140, qty: 30, category: "Gift sets" },
  { sku: "OH-HAIR-MIST", en: "Oud hair mist, 50 ml", ar: "معطر شعر بالعود ٥٠ مل", price: 110, qty: 16, category: "Body" },
  { sku: "OH-BODY-LOTION", en: "Amber body lotion, 200 ml", ar: "لوشن الجسم بالعنبر ٢٠٠ مل", price: 90, qty: 21, category: "Body" },
  { sku: "OH-ENGRAVE", en: "Bottle engraving", ar: "نقش الاسم على الزجاجة", price: 35, qty: 0, infinite: true, category: "Services" },
];

export type SeedCustomer = { id: number; name: string; mobile: string; email: string; language: "en" | "ar" };

export const CUSTOMERS: SeedCustomer[] = [
  { id: 501, name: "Noura Al-Qahtani", mobile: "966500000101", email: "noura.demo@example.com", language: "en" },
  { id: 502, name: "Faisal Al-Harbi", mobile: "966500000102", email: "faisal.demo@example.com", language: "en" },
  { id: 503, name: "Reem Al-Dosari", mobile: "966500000103", email: "reem.demo@example.com", language: "en" },
  { id: 504, name: "Turki Al-Mutairi", mobile: "966500000104", email: "turki.demo@example.com", language: "en" },
  { id: 505, name: "لولوة الشمري", mobile: "966500000105", email: "lulwa.demo@example.com", language: "ar" },
];

export type SeedOrder = {
  id: number;
  customer: number;
  status: "new" | "preparing" | "ready" | "indelivery" | "delivered" | "cancelled";
  createdHoursAgo: number;
  updatedHoursAgo: number;
  items: { sku: string; qty: number }[];
  payment: "zid_cod" | "zid_credit_card" | "zid_bank_transfer";
  eta: string | null;
  city: string;
};

export const ORDERS: SeedOrder[] = [
  { id: 1041, customer: 502, status: "delivered", createdHoursAgo: 240, updatedHoursAgo: 216, items: [{ sku: "OH-MUSK-30", qty: 2 }], payment: "zid_credit_card", eta: null, city: "Riyadh" },
  { id: 1042, customer: 503, status: "ready", createdHoursAgo: 30, updatedHoursAgo: 4, items: [{ sku: "OH-GIFT-AMBER", qty: 1 }], payment: "zid_credit_card", eta: "Tomorrow, 10 am to 2 pm", city: "Jeddah" },
  { id: 1043, customer: 501, status: "delivered", createdHoursAgo: 480, updatedHoursAgo: 430, items: [{ sku: "OH-MUATTAR-50", qty: 1 }, { sku: "OH-MABKHARA", qty: 1 }], payment: "zid_cod", eta: null, city: "Riyadh" },
  { id: 1044, customer: 504, status: "delivered", createdHoursAgo: 150, updatedHoursAgo: 120, items: [{ sku: "OH-HINDI-3", qty: 1 }], payment: "zid_bank_transfer", eta: null, city: "Dammam" },
  { id: 1045, customer: 503, status: "cancelled", createdHoursAgo: 300, updatedHoursAgo: 296, items: [{ sku: "OH-SAFFRON-50", qty: 1 }], payment: "zid_credit_card", eta: null, city: "Jeddah" },
  { id: 1046, customer: 501, status: "indelivery", createdHoursAgo: 50, updatedHoursAgo: 3, items: [{ sku: "OH-ROYAL-50", qty: 1 }], payment: "zid_credit_card", eta: "Today, by 9 pm", city: "Riyadh" },
  { id: 1047, customer: 504, status: "preparing", createdHoursAgo: 6, updatedHoursAgo: 2, items: [{ sku: "OH-GIFT-MINI", qty: 1 }, { sku: "OH-TRAVEL-SET", qty: 1 }], payment: "zid_cod", eta: "2 to 3 days", city: "Dammam" },
  { id: 1048, customer: 502, status: "new", createdHoursAgo: 0.4, updatedHoursAgo: 0.4, items: [{ sku: "OH-TAIFI-100", qty: 1 }, { sku: "OH-MUATTAR-50", qty: 2 }], payment: "zid_cod", eta: "2 to 3 days", city: "Riyadh" },
  { id: 1049, customer: 505, status: "new", createdHoursAgo: 1.5, updatedHoursAgo: 1.5, items: [{ sku: "OH-BAKHOOR-BOX", qty: 1 }], payment: "zid_credit_card", eta: "2 to 3 days", city: "Riyadh" },
  { id: 1050, customer: 505, status: "preparing", createdHoursAgo: 20, updatedHoursAgo: 5, items: [{ sku: "OH-CAMBODI-3", qty: 1 }], payment: "zid_credit_card", eta: "Tomorrow", city: "Riyadh" },
];

export const PAYMENT_NAMES: Record<SeedOrder["payment"], string> = {
  zid_cod: "Cash On Delivery",
  zid_credit_card: "Credit Card",
  zid_bank_transfer: "Bank Transfer",
};
