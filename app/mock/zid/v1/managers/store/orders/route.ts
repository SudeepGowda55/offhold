import type { NextRequest } from "next/server";
import { int, withStore, zidError, zidOk } from "@/mock/http";
import { listOrders } from "@/mock/store";

export const GET = (req: NextRequest) =>
  withStore(req, async (store) => {
    const q = req.nextUrl.searchParams;
    if (!q.get("page") || !q.get("per_page")) return zidError(422, "ERROR_VALIDATION", "page and per_page are required");
    const out = await listOrders(store, {
      customer_id: q.get("customer_id") ? Number(q.get("customer_id")) : undefined,
      order_status: q.get("order_status") ?? undefined,
      page: int(q.get("page"), 1),
      per_page: Math.min(int(q.get("per_page"), 15), 100),
    });
    return zidOk(out);
  });
