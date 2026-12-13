import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { int, withStore } from "@/mock/http";
import { searchProducts } from "@/mock/store";

export const GET = (req: NextRequest) =>
  withStore(req, async (store) => {
    const q = req.nextUrl.searchParams;
    return NextResponse.json(await searchProducts(store.id, { search: q.get("search"), page: int(q.get("page"), 1), page_size: Math.min(int(q.get("page_size"), 15), 100) }));
  });
