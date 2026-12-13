import type { NextRequest } from "next/server";
import { sql } from "./db";

export const clientIp = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

// Fixed-window counter in Postgres, so the limit holds across serverless instances.
export async function allow(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const [row] = await sql<{ hits: number }>(
    `INSERT INTO app_rate_hits (bucket, window_start, hits)
     VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2) * $2), 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET hits = app_rate_hits.hits + 1
     RETURNING hits`,
    [bucket, windowSeconds],
  );
  if (Math.random() < 0.02) await sql("DELETE FROM app_rate_hits WHERE window_start < now() - interval '2 days'");
  return row.hits <= limit;
}

export async function allowRequest(req: NextRequest, kind: string, perMinute: number, perDay: number): Promise<boolean> {
  const ip = clientIp(req);
  return (await allow(`${kind}:m:${ip}`, perMinute, 60)) && (await allow(`${kind}:d:${ip}`, perDay, 86_400));
}
