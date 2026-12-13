import type { NextRequest } from "next/server";
import { withStore, zidError, zidOk } from "@/mock/http";
import { getCustomer } from "@/mock/store";

export const GET = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  withStore(req, async (store) => {
    const customer = await getCustomer(store.id, Number((await ctx.params).id));
    return customer ? zidOk({ customer }) : zidError(404, "ERROR_NOT_FOUND", "Customer not found");
  });
