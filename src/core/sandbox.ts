// Each visitor gets a private copy of the demo store, so one person's cancelled order
// doesn't break the next person's demo. On real Zid this is one store installing the app.
import { randomBytes, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { publicOrigin } from "@/lib/origin";
import { ZidClient, zidBaseUrl } from "@/zid/client";

export const SANDBOX_COOKIE = "offhold_sandbox";
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type Sandbox = { id: string; zid_store_id: number; manager_token: string; webhook_user: string; webhook_pass: string; created_at: Date };

export async function createSandbox(): Promise<Sandbox> {
  await sql("DELETE FROM app_sandboxes WHERE created_at < now() - interval '2 days'");
  await sql("DELETE FROM app_webhook_log WHERE received_at < now() - interval '2 days'");
  const res = await fetch(`${zidBaseUrl()}/sandbox`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.ZID_TOKEN || "mock-partner-token"}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Could not create a demo store (${res.status})`);
  const { store, manager_token } = (await res.json()) as { store: { id: number }; manager_token: string };

  const sandbox: Sandbox = {
    id: randomUUID(),
    zid_store_id: store.id,
    manager_token,
    webhook_user: "offhold",
    webhook_pass: randomBytes(18).toString("base64url"),
    created_at: new Date(),
  };
  await sql("INSERT INTO app_sandboxes (id, zid_store_id, manager_token, webhook_user, webhook_pass) VALUES ($1,$2,$3,$4,$5)",
    [sandbox.id, sandbox.zid_store_id, sandbox.manager_token, sandbox.webhook_user, sandbox.webhook_pass]);

  // Subscribe the way any Zid app does: POST /v1/managers/webhooks with Basic-auth credentials.
  await new ZidClient(manager_token).createWebhook({
    event: "order.status.update",
    target_url: `${publicOrigin()}/api/webhooks/zid?sandbox=${sandbox.id}`,
    original_id: sandbox.id,
    username: sandbox.webhook_user,
    password: sandbox.webhook_pass,
  });
  return sandbox;
}

export async function getSandbox(id: string | undefined | null): Promise<Sandbox | null> {
  if (!id || !UUID.test(id)) return null;
  const [row] = await sql<Sandbox>("SELECT id, zid_store_id, manager_token, webhook_user, webhook_pass, created_at FROM app_sandboxes WHERE id = $1", [id]);
  return row ?? null;
}

export const sandboxFromRequest = (req: NextRequest) => getSandbox(req.cookies.get(SANDBOX_COOKIE)?.value);

export const zidFor = (sandbox: Sandbox, language: "en" | "ar" = "en") => new ZidClient(sandbox.manager_token, undefined, undefined, language);
