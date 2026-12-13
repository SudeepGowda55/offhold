import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { normalisePhone, startCall } from "@/core/calls";
import { fail, withSandbox } from "@/core/http";
import { allowRequest } from "@/lib/rate-limit";

const Body = z.object({ phone: z.string().min(9).max(20) });

export const POST = (req: NextRequest) =>
  withSandbox(req, async (sandbox) => {
    const body = Body.safeParse(await req.json().catch(() => null));
    const phone = body.success ? normalisePhone(body.data.phone) : null;
    if (!phone) return fail(422, "Enter a Saudi mobile number like 0500000101.");
    if (!(await allowRequest(req, "call", 10, 120))) return fail(429, "Too many calls from this address. Try again in a minute.");
    return NextResponse.json(await startCall(sandbox, phone));
  });
