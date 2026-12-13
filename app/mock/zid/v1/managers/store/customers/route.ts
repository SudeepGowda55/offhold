import type { NextRequest } from "next/server";
import { int, withStore, zidOk } from "@/mock/http";
import { listCustomers } from "@/mock/store";

export const GET = (req: NextRequest) =>
  withStore(req, async (store) => {
    const q = req.nextUrl.searchParams;
    const { customers, grand_total } = await listCustomers(store.id, { telephone: q.get("telephone"), search_term: q.get("search_term"), page: int(q.get("page"), 1), per_page: Math.min(int(q.get("per_page"), 15), 1000) });
    return zidOk({ customers, grand_total, total_customers_count: grand_total, active_customers_count: grand_total, inactive_customers_count: 0 });
  });
