"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, CircleDollarSign, CreditCard, Gift, Landmark, Users } from "lucide-react";

type Overview = {
  registeredUsers: number;
  verifiedEarnings: number;
  pendingPayments: number;
  verifiedPayments: number;
  withdrawalRequests: number;
  activeMemberships: number;
  recentActivity: Array<{ id: string; title: string; type: string; amount: number; status: string; created_at: string }>;
};

const money = (value: number) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`;

export default function AdminOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/overview").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load dashboard data");
      setOverview(body.overview);
    }).catch((loadError: unknown) => {
      console.error("[Admin overview] Failed to load Supabase data", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load dashboard data");
    });
  }, []);

  const metrics = overview ? [
    ["Registered users", overview.registeredUsers, Users, "text-sky-600", "bg-sky-50"],
    ["Verified earnings", money(overview.verifiedEarnings), CircleDollarSign, "text-emerald-600", "bg-emerald-50"],
    ["Pending payments", overview.pendingPayments, CreditCard, "text-amber-600", "bg-amber-50"],
    ["Verified payments", money(overview.verifiedPayments), ArrowUpRight, "text-violet-600", "bg-violet-50"],
    ["Withdrawal requests", overview.withdrawalRequests, Landmark, "text-red-600", "bg-red-50"],
    ["Active memberships", overview.activeMemberships, Gift, "text-indigo-600", "bg-indigo-50"],
  ] : [];

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Dashboard</p><h1 className="mt-1 text-2xl font-black text-[#132238]">Overview</h1></div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
      {!overview && !error && <p className="text-sm text-slate-500">Loading live database totals…</p>}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(([title, value, Icon, color, bg]) => {
          const IconComponent = Icon as typeof Users;
          return <article key={String(title)} className="rounded-2xl border border-slate-200 bg-white p-5"><div className={`grid h-10 w-10 place-items-center rounded-xl ${String(bg)} ${String(color)}`}><IconComponent size={19} /></div><p className="mt-4 text-xs font-bold text-slate-400">{String(title)}</p><p className="mt-1 text-2xl font-black text-[#132238]">{String(value)}</p></article>;
        })}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between"><h2 className="font-black text-[#132238]">Recent wallet activity</h2><span className="text-xs font-bold text-emerald-600">Live from Supabase</span></div>
        {overview?.recentActivity.length ? <div className="mt-4 divide-y">{overview.recentActivity.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-bold text-[#132238]">{item.title}</p><p className="text-xs text-slate-500">{item.type} · {new Date(item.created_at).toLocaleString()}</p></div><div className="text-right"><p className="text-sm font-black text-[#132238]">{money(item.amount)}</p><p className="text-xs capitalize text-slate-500">{item.status}</p></div></div>)}</div> : overview && <div className="mt-5 rounded-xl bg-slate-50 py-12 text-center text-sm text-slate-400">No wallet transactions recorded yet.</div>}
      </section>
    </div>
  );
}
