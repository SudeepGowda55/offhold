import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import type { PendingCancel } from "@/agent/policy";
import { STORE_NAME } from "@/mock/seed";
import { zidFor, type Sandbox } from "./sandbox";

export type CallRow = {
  id: string; sandbox_id: string; caller_phone: string; customer_id: number | null; customer_name: string | null;
  language: string | null; turns: number; pending_cancel: PendingCancel; history: { role: "user" | "assistant"; content: string }[];
};

export const STORE_LABEL = STORE_NAME;

export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("05") && d.length === 10) d = `966${d.slice(1)}`;
  if (d.startsWith("5") && d.length === 9) d = `966${d}`;
  return /^9665\d{8}$/.test(d) ? d : null;
}

// The phone number entered before the call stands in for caller ID. It is resolved to a Zid
// customer once, here, and every tool reads the customer from the call row, never from the model.
export async function startCall(sandbox: Sandbox, phone: string) {
  const zid = zidFor(sandbox);
  const matches = await zid.findCustomersByPhone(phone);
  const customer = matches.length === 1 ? matches[0] : null;
  const id = randomUUID();
  await sql("INSERT INTO app_calls (id, sandbox_id, caller_phone, customer_id, customer_name) VALUES ($1,$2,$3,$4,$5)",
    [id, sandbox.id, phone, customer?.id ?? null, customer?.name ?? null]);
  return { id, customer: customer ? { name: customer.name, orders: customer.order_counts } : null };
}

export async function getCall(sandbox: Sandbox, id: string): Promise<CallRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await sql<CallRow>("SELECT id, sandbox_id, caller_phone, customer_id, customer_name, language, turns, pending_cancel, history FROM app_calls WHERE id = $1 AND sandbox_id = $2", [id, sandbox.id]);
  return row ?? null;
}
