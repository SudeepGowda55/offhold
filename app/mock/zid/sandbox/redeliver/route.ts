// Mock-only: re-send the last webhook, like the retry in Zid's partner dashboard webhook logs.
import { NextResponse, type NextRequest } from "next/server";
import { withStore } from "@/mock/http";
import { redeliverLast } from "@/mock/store";

export const POST = (req: NextRequest) => withStore(req, async (store) => NextResponse.json({ http_status: await redeliverLast(store) }));
