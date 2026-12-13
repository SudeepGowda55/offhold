// Replays the last webhook delivery to show that a repeated event is ignored.
import { NextResponse, type NextRequest } from "next/server";
import { withSandbox } from "@/core/http";
import { zidBaseUrl } from "@/zid/client";

export const POST = (req: NextRequest) =>
  withSandbox(req, async (sandbox) => {
    const res = await fetch(`${zidBaseUrl()}/sandbox/redeliver`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.ZID_TOKEN || "mock-partner-token"}`, "X-Manager-Token": sandbox.manager_token },
      cache: "no-store",
    });
    return NextResponse.json(await res.json(), { status: res.status });
  });
