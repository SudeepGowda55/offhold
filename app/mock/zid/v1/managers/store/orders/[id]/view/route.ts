import type { NextRequest } from "next/server";
import { withStore, zidError, zidOk } from "@/mock/http";
import { getOrder, orderJson } from "@/mock/store";

export const GET = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  withStore(req, async (store) => {
    const order = await getOrder(store, Number((await ctx.params).id));
    return order ? zidOk({ order: await orderJson(order, store) }) : zidError(404, "ERROR_NOT_FOUND", "Order not found");
  });
