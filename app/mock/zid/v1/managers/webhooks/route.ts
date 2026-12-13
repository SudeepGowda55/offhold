import type { NextRequest } from "next/server";
import { z } from "zod";
import { withStore, zidError, zidOk } from "@/mock/http";
import { createWebhook } from "@/mock/store";

const Body = z.object({
  event: z.enum(["order.create", "order.status.update", "order.payment_status.update"]),
  target_url: z.url(),
  original_id: z.union([z.string(), z.number()]),
  conditions: z.record(z.string(), z.string()).nullish(),
  username: z.string().optional(),
  password: z.string().optional(),
});

export const POST = (req: NextRequest) =>
  withStore(req, async (store) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return zidError(422, "ERROR_VALIDATION", body.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    return zidOk({ webhook: await createWebhook(store.id, body.data) });
  });
