// Mock-only. On real Zid a store's manager token comes from OAuth when the merchant installs the app.
import { NextResponse, type NextRequest } from "next/server";
import { partnerToken, zidError } from "@/mock/http";
import { createStore } from "@/mock/store";

export async function POST(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${partnerToken()}`) return zidError(401, "ERROR_SESSION_INVALID", "Invalid authentication");
  const store = await createStore();
  return NextResponse.json({ store: { id: store.id, name: store.name }, manager_token: store.manager_token });
}
