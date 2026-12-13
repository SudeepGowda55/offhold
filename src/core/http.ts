import { NextResponse, type NextRequest } from "next/server";
import { sandboxFromRequest, type Sandbox } from "./sandbox";

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function withSandbox(req: NextRequest, fn: (sandbox: Sandbox) => Promise<Response>): Promise<Response> {
  const sandbox = await sandboxFromRequest(req);
  if (!sandbox) return fail(409, "No demo store yet. Reload the page to create one.");
  return fn(sandbox);
}
