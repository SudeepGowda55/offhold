import { pageMeta } from "@/site";
import { DashboardApp } from "@/ui/dashboard-app";
import { Dial } from "@/ui/dial";

export const metadata = pageMeta("/dashboard", "Merchant dashboard", "The merchant's side of Off Hold: every support call with its intent and outcome, callback requests, and order status changes arriving live as Zid webhooks, each stored once.");

export default function DashboardPage() {
  return (
    <main className="page">
      <div className="wrap">
        <div className="page-head">
          <div>
            <Dial text="Merchant dashboard" />
            <p>What the store owner sees: the calls the agent took, what it did on each, and order changes arriving from Zid as webhooks.</p>
          </div>
          <span className="unofficial">Unofficial demo · not affiliated with Zid · synthetic data</span>
        </div>
        <DashboardApp />
      </div>
    </main>
  );
}
