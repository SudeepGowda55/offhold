// Stands in for the merchant changing a status in the Zid dashboard. It goes through the
// same change-order-status endpoint, which then fires the order.status.update webhook.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, withSandbox } from "@/core/http";
import { zidFor } from "@/core/sandbox";
import { ZidError } from "@/zid/client";

const Body = z.object({ order_id: z.number().int().max(2_147_483_647), status: z.enum(["new", "preparing", "ready", "indelivery", "delivered", "cancelled"]) });

export const POST = (req: NextRequest) =>
  withSandbox(req, async (sandbox) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return fail(422, "Bad request");
    try {
      const order = await zidFor(sandbox).changeOrderStatus(body.data.order_id, body.data.status, "Changed by the merchant from the dashboard.");
      return NextResponse.json({ ok: true, status: order.order_status.code });
    } catch (err) {
      if (err instanceof ZidError) return fail(err.status, err.message);
      throw err;
    }
  });
