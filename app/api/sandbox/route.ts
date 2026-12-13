import { NextResponse, type NextRequest } from "next/server";
import { createSandbox, SANDBOX_COOKIE, sandboxFromRequest } from "@/core/sandbox";
import { fail } from "@/core/http";
import { allowRequest } from "@/lib/rate-limit";
import { CUSTOMERS } from "@/mock/seed";

const DEMO_CALLERS = CUSTOMERS.map((c) => ({ name: c.name, phone: `0${c.mobile.slice(3)}`, language: c.language }));

// GET reuses the visitor's demo store; POST with {reset:true} makes a fresh one.
export async function POST(req: NextRequest) {
  const reset = (await req.json().catch(() => ({})))?.reset === true;
  let sandbox = reset ? null : await sandboxFromRequest(req);
  if (!sandbox) {
    if (!(await allowRequest(req, "sandbox", 6, 40))) return fail(429, "Too many new demo stores from this address. Try again in a minute.");
    sandbox = await createSandbox();
  }
  const res = NextResponse.json({ store: "Oud House Demo (fake)", created_at: sandbox.created_at, callers: DEMO_CALLERS });
  res.cookies.set(SANDBOX_COOKIE, sandbox.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86_400, path: "/" });
  return res;
}
