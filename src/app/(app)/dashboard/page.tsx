"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Gamepad2,
  Gift,
  Landmark,
  Play,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserRound,
  WalletCards,
} from "lucide-react";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

type DashboardData = {
  profile: {
    full_name: string;
    username: string;
    location: string | null;
    account_status: string;
  } | null;
  email: string | null;
  wallet: {
    promotional_balance: number;
    earned_balance: number;
    pending_balance: number;
  } | null;
  transactions: Array<{
    id: string;
    transaction_type: string;
    amount: number;
    description: string;
    status: string;
    created_at: string;
  }>;
};
type Membership = {
  plan_id: string;
  starts_at: string | null;
  activated_at: string | null;
  expires_at: string | null;
  amount_paid_ngn: number | null;
  plan: { plan_name: string } | { plan_name: string }[] | null;
};
const formatMoney = (value: number) =>
  `₦${Number(value ?? 0).toLocaleString("en-NG")}`;

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [membership, setMembership] = useState<Membership | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [membershipError, setMembershipError] = useState("");

  useEffect(() => {
    fetch("/api/me/overview")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load your dashboard");
        setData(body);
      })
      .catch((loadError: unknown) => {
        console.error(
          "[Dashboard] Failed to load Supabase account data",
          loadError,
        );
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load your dashboard",
        );
      });
    fetch("/api/me/membership")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load your membership");
        setMembership(body.membership ?? null);
      })
      .catch((loadError: unknown) => {
        console.error(
          "[Dashboard] Failed to load membership status",
          loadError,
        );
        setMembershipError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load your membership",
        );
      })
      .finally(() => setMembershipLoading(false));
  }, []);

  const name = data?.profile?.full_name || data?.email || "RedPay member";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const money = data?.wallet;
  const totalEarnings = money
    ? Number(money.earned_balance ?? 0) + Number(money.promotional_balance ?? 0)
    : null;
  const membershipPlan = Array.isArray(membership?.plan)
    ? membership.plan[0]
    : membership?.plan;
  const membershipLabel = membershipLoading
    ? "Checking status…"
    : membershipError
      ? "Status unavailable"
      : (membershipPlan?.plan_name ??
        (membership ? "Membership plan" : "No active plan"));

  return (
    <div className="space-y-5">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200"
        >
          {error}
        </p>
      )}
      <section className="flex items-start justify-between">
        <Link href="/profile" className="flex items-center gap-3">
          <Avatar className="h-12 w-12 border border-[#2DD4BF]/30 bg-[#0B1E3F]">
            <AvatarFallback className="bg-[#0B1E3F] text-sm font-black text-[#14E5A5]">
              {initials || "RP"}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Your RedPay account
            </p>
            <h1 className="text-xl font-black text-white">{name}</h1>
            <p className="text-xs text-slate-500">
              {data?.profile?.location ||
                data?.profile?.username ||
                "Account overview"}
              {data?.profile?.account_status
                ? ` · ${data.profile.account_status} account`
                : ""}
            </p>
          </div>
        </Link>
        <Link
          href="/notifications"
          aria-label="Notifications"
          className="grid h-11 w-11 place-items-center rounded-full border border-[#1E4A7A] bg-[#0B1E3F] text-slate-200"
        >
          <Bell size={19} />
        </Link>
      </section>
      <section className="grid gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-[20px] border border-[#1E4A7A]/70 bg-gradient-to-br from-[#0E234A] to-[#0B1E3F] p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-300">
              Total earnings
            </p>
            <WalletCards size={22} className="text-[#ffd166]" />
          </div>
          <p className="mt-3 text-4xl font-black tracking-tight">
            {totalEarnings !== null ? formatMoney(totalEarnings) : "—"}
          </p>
          <p className="mt-2 text-xs text-slate-300">
            Earned and promotional balances combined.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Earned balance
              </p>
              <p className="mt-1 text-lg font-black text-emerald-300">
                {money ? formatMoney(Number(money.earned_balance)) : "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Promotional balance
              </p>
              <p className="mt-1 text-lg font-black">
                {money ? formatMoney(Number(money.promotional_balance)) : "—"}
              </p>
            </div>
          </div>
        </motion.div>
      </section>
      <section className="rounded-xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#14E5A5]/10 text-[#14E5A5]">
              <ShieldCheck size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Membership
              </p>
              <div className="mt-0.5 flex min-w-0 items-center gap-2">
                <p className="truncate text-sm font-black text-white">
                  {membershipLabel}
                </p>
                {membership && !membershipLoading && !membershipError && (
                  <Badge className="shrink-0 border border-[#14E5A5]/20 bg-[#14E5A5]/10 px-2 py-0 text-[10px] text-[#14E5A5]">
                    Active
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <Link
            href="/upgrade"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#14E5A5]/30 px-2.5 py-2 text-[11px] font-black text-[#14E5A5] transition hover:bg-[#14E5A5]/10"
          >
            {membership ? "View plans" : "Explore plans"}
            <ArrowUpRight size={13} />
          </Link>
        </div>
        {membershipError && (
          <p role="alert" className="mt-2 text-xs text-red-200">
            {membershipError}
          </p>
        )}
      </section>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: "Tasks",
            detail: "Earn daily",
            href: "/tasks",
            icon: Gift,
            color: "text-[#14E5A5]",
            bg: "bg-[#14E5A5]/10",
          },
          {
            label: "Tap & Earn",
            detail: "Claim timed rewards",
            href: "/tap-earn",
            icon: Timer,
            color: "text-[#14E5A5]",
            bg: "bg-[#14E5A5]/10",
          },
          {
            label: "Video Library",
            detail: "Watch updates and guides",
            href: "/videos",
            icon: Play,
            color: "text-[#60A5FA]",
            bg: "bg-[#2563EB]/10",
          },
          {
            label: "Investment Plans",
            detail: "Explore opportunities",
            href: "/investments",
            icon: TrendingUp,
            color: "text-[#FBBF24]",
            bg: "bg-[#F59E0B]/10",
          },
          {
            label: "Spin & Win",
            detail: "Try your luck",
            href: "/spin",
            icon: Gamepad2,
            color: "text-[#C4B5FD]",
            bg: "bg-[#8B5CF6]/10",
          },
          {
            label: "Upgrade",
            detail: "Raise limits",
            href: "/upgrade",
            icon: ArrowUpRight,
            color: "text-[#FBBF24]",
            bg: "bg-[#F59E0B]/10",
          },
          {
            label: "Referral",
            detail: "Invite friends",
            href: "/referrals",
            icon: UserRound,
            color: "text-[#60A5FA]",
            bg: "bg-[#2563EB]/10",
          },
          // {
          //   label: "Support",
          //   detail: "Get help",
          //   href: "/support",
          //   icon: ShieldCheck,
          //   color: "text-[#2DD4BF]",
          //   bg: "bg-[#2DD4BF]/10",
          // },
          {
            label: "Withdraw",
            detail: "Cash out",
            href: "/withdraw",
            icon: Landmark,
            color: "text-[#818CF8]",
            bg: "bg-[#6366F1]/10",
          },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 transition hover:-translate-y-0.5 hover:border-[#14E5A5]/40"
          >
            <div
              className={`grid h-9 w-9 place-items-center rounded-xl ${item.bg} ${item.color}`}
            >
              <item.icon size={18} />
            </div>
            <p className="mt-3 text-sm font-black text-white">{item.label}</p>
            <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
          </Link>
        ))}
      </section>
      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-5 py-4">
          <h2 className="font-black text-white">Recent activity</h2>
          <Link
            href="/history"
            className="flex items-center text-xs font-black text-[#14E5A5]"
          >
            View all <ChevronRight size={14} />
          </Link>
        </div>
        {data?.transactions.length ? (
          <div className="divide-y divide-[#1E4A7A]/40">
            {data.transactions.map((transaction) => {
              const incoming = !/(withdraw|debit|purchase|fee)/i.test(
                transaction.transaction_type,
              );
              const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
              return (
                <div
                  key={transaction.id}
                  className="flex items-center gap-3 px-5 py-4"
                >
                  <div
                    className={`grid h-10 w-10 place-items-center rounded-full ${incoming ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-white">
                      {transaction.description}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {new Date(transaction.created_at).toLocaleDateString()} ·{" "}
                      {transaction.status}
                    </p>
                  </div>
                  <p className="text-sm font-black text-white">
                    {incoming ? "+" : "−"}
                    {formatMoney(Number(transaction.amount))}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-slate-400">
            {data
              ? "No wallet activity recorded yet."
              : "Loading wallet activity…"}
          </p>
        )}
      </section>
    </div>
  );
}
