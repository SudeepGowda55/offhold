import { NextResponse, type NextRequest } from "next/server";
import { storeByToken, type StoreRow } from "./store";

const ok = { type: "success", code: "MSG_POPUP_OK", name: null, description: null };

export const zidOk = (body: Record<string, unknown>) => NextResponse.json({ status: "object", ...body, message: ok });

export const zidError = (status: number, code: string, description: string) =>
  NextResponse.json({ status: "error", message: { type: "error", code, name: "Sorry", description } }, { status });

export const partnerToken = () => process.env.ZID_TOKEN || "mock-partner-token";

// Zid needs both headers: the partner's Authorization token and the store's X-Manager-Token.
export async function withStore(req: NextRequest, fn: (store: StoreRow) => Promise<Response>): Promise<Response> {
  if (req.headers.get("authorization") !== `Bearer ${partnerToken()}`) return zidError(401, "ERROR_SESSION_INVALID", "Invalid authentication");
  const store = await storeByToken(req.headers.get("x-manager-token"));
  if (!store) return zidError(401, "ERROR_SESSION_MISSING", "Please login first.");
  return fn(store);
}

export const int = (v: string | null, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};
