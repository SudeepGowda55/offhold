// The rules that keep the agent safe. They run in code, around every tool, so no prompt
// (or prompt injection) can widen what a caller is allowed to see or change.
import type { ZidOrder } from "@/zid/client";

export type Caller = { customerId: number | null; name: string | null };

export type PendingCancel = { orderId: number; turn: number } | null;

export type Decision =
  | { allow: true }
  | { allow: false; outcome: "blocked:not_verified" | "blocked:not_callers_order" | "blocked:not_new" | "needs_confirmation"; say: string };

export function canReadOrders(caller: Caller): Decision {
  return caller.customerId === null
    ? { allow: false, outcome: "blocked:not_verified", say: "The caller's number isn't on file with the store, so no orders can be read. Offer a callback from the store team." }
    : { allow: true };
}

// Same answer for "doesn't exist" and "belongs to someone else", so the agent can't be used
// to learn which order numbers exist.
export function canReadOrder(caller: Caller, order: ZidOrder | null): Decision {
  const verified = canReadOrders(caller);
  if (!verified.allow) return verified;
  return order && order.customer?.id === caller.customerId
    ? { allow: true }
    : { allow: false, outcome: "blocked:not_callers_order", say: "There is no order with that number on this caller's account. Don't confirm or deny that it exists for anyone else." };
}

// Cancelling is the only write. It needs: the caller's own order, status still "new", and a
// confirmation given in a later turn than the one where the agent asked.
export function canCancel(caller: Caller, order: ZidOrder | null, pending: PendingCancel, turn: number, confirmed: boolean): Decision {
  const owns = canReadOrder(caller, order);
  if (!owns.allow) return owns;
  if (order!.order_status.code !== "new")
    return { allow: false, outcome: "blocked:not_new", say: `Order ${order!.id} is already "${order!.order_status.name}", so it can no longer be cancelled on a call. Offer a callback from the store team.` };
  const askedBefore = pending?.orderId === order!.id && pending.turn < turn;
  if (askedBefore && !confirmed)
    return { allow: false, outcome: "needs_confirmation", say: `The caller was already asked to confirm cancelling order ${order!.id}. If their last reply was a yes, call cancel_order again now with confirmed=true; don't ask again.` };
  if (!confirmed || !askedBefore)
    return { allow: false, outcome: "needs_confirmation", say: `Read the order back and ask the caller to say yes to cancel order ${order!.id}. Call cancel_order again with confirmed=true only after they clearly agree.` };
  return { allow: true };
}
