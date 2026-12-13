import type { NextRequest } from "next/server";
import { z } from "zod";
import { withStore, zidError, zidOk } from "@/mock/http";
import { changeOrderStatus, orderJson, StatusChangeError } from "@/mock/store";

const Body = z.object({ order_status: z.string(), comment: z.string().nullish() });

export const POST = (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
  withStore(req, async (store) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return zidError(422, "ERROR_VALIDATION", "order_status is required");
    try {
      const order = await changeOrderStatus(store, Number((await ctx.params).id), body.data.order_status, body.data.comment ?? null);
      return zidOk({ order: await orderJson(order, store) });
    } catch (err) {
      if (err instanceof StatusChangeError) return zidError(422, "ERROR_VALIDATION", err.message);
      throw err;
    }
  });
