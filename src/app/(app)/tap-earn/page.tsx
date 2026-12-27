"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock3, Coins, Gift, LoaderCircle, Sparkles, Timer, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type TapEarnClaim = {
  id: string;
  amount: number;
  claimedAt: string;
};

type TapEarnStatus = {
  enabled: boolean;
  rewardAmount: number;
  intervalHours: number;
  intervalMinutes: number;
  dailyLimit: number;
  todayClaimCount: number;
  remainingToday: number;
  totalEarnings: number;
  nextClaimAt: string | null;
  canClaim: boolean;
  serverNow: string;
  claims: TapEarnClaim[];
};

const formatMoney = (amount: number) => `₦${Number(amount).toLocaleString("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, "0")).join(":");
};

export default function TapEarnPage() {
  const [status, setStatus] = useState<TapEarnStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const dailyRefreshTarget = useRef<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/me/tap-earn", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load Tap & Earn");
      setStatus(body.status);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Tap & Earn");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadStatus(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadStatus]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadStatus();
    };
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadStatus]);

  useEffect(() => {
    if (!status?.nextClaimAt) return;

    const targetTime = Date.parse(status.nextClaimAt);
    const serverTimeAtFetch = Date.parse(status.serverNow);
    const monotonicStart = performance.now();
    const updateCountdown = () => {
      const estimatedServerTime = serverTimeAtFetch + performance.now() - monotonicStart;
      setRemainingSeconds(Math.max(0, Math.ceil((targetTime - estimatedServerTime) / 1000)));
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [status?.nextClaimAt, status?.serverNow]);

  useEffect(() => {
    if (
      !status?.nextClaimAt ||
      status.remainingToday > 0 ||
      remainingSeconds > 0 ||
      dailyRefreshTarget.current === status.nextClaimAt
    ) {
      return;
    }

    dailyRefreshTarget.current = status.nextClaimAt;
    const timeout = window.setTimeout(() => void loadStatus(), 1000);
    return () => window.clearTimeout(timeout);
  }, [loadStatus, remainingSeconds, status?.nextClaimAt, status?.remainingToday]);

  async function claimReward() {
    setClaiming(true);
    setError("");
    try {
      const response = await fetch("/api/me/tap-earn", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not claim your reward");
      toast.success(`Reward claimed: ${formatMoney(Number(body.claim?.amount))}`);
      await loadStatus();
    } catch (claimError) {
      const message = claimError instanceof Error ? claimError.message : "Could not claim your reward";
      setError(message);
      toast.error(message);
      await loadStatus();
    } finally {
      setClaiming(false);
    }
  }

  const canClaim = Boolean(
    status?.enabled &&
    status.remainingToday > 0 &&
    remainingSeconds === 0,
  );
  const claimLabel = !status?.enabled
    ? "Rewards paused"
    : status.remainingToday === 0
      ? "Daily limit reached"
      : remainingSeconds > 0
        ? `Ready in ${formatDuration(remainingSeconds)}`
        : "Claim reward";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section className="overflow-hidden rounded-[24px] border border-[#1E4A7A]/70 bg-gradient-to-br from-[#0E234A] via-[#0B1E3F] to-[#07172F] p-5 text-white shadow-xl shadow-black/10 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#14E5A5]/20 bg-[#14E5A5]/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#14E5A5]">
              <Sparkles size={13} /> Timed rewards
            </p>
            <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">Tap &amp; Earn</h1>
            <p className="mt-2 text-sm leading-6 text-slate-300">Come back when your timer is ready and claim rewards directly into your earned balance.</p>
          </div>
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]">
            <Coins size={27} />
          </div>
        </div>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold text-red-200">{error}</p>}

        <div className="mt-7 grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#020B1A]/35 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-slate-400">
              <Timer size={16} className="text-[#14E5A5]" /> Next claim
            </div>
            <p className="mt-4 font-mono text-4xl font-black tracking-tight text-white sm:text-5xl">
              {loading ? "--:--:--" : formatDuration(remainingSeconds)}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              {!status?.enabled ? "Tap & Earn is paused by the administrator." : status.remainingToday === 0 ? "You have reached today's claim limit." : remainingSeconds === 0 ? "Your reward is ready to claim." : "Your next reward is loading."}
            </p>
            <Button
              onClick={() => void claimReward()}
              disabled={loading || claiming || !canClaim}
              className="mt-5 h-12 w-full rounded-xl bg-[#14E5A5] font-black text-[#020B1A] transition hover:bg-[#2ff0b6] disabled:bg-slate-700 disabled:text-slate-400"
            >
              {claiming ? <><LoaderCircle size={17} className="mr-2 animate-spin" /> Claiming reward…</> : claimLabel}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1">
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#020B1A]/35 p-5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-slate-400">
                <WalletCards size={16} className="text-[#14E5A5]" /> Total Tap &amp; Earn
              </div>
              <p className="mt-3 text-3xl font-black text-white">{loading ? "—" : formatMoney(status?.totalEarnings ?? 0)}</p>
              <p className="mt-1 text-xs text-slate-400">Added to your earned balance</p>
            </div>
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#020B1A]/35 p-5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-slate-400">
                <Gift size={16} className="text-amber-300" /> Reward per claim
              </div>
              <p className="mt-3 text-3xl font-black text-white">{loading ? "—" : formatMoney(status?.rewardAmount ?? 0)}</p>
              <p className="mt-1 text-xs text-slate-400">
                {status ? `${status.remainingToday} of ${status.dailyLimit} claims remaining today · resets at midnight UTC` : "Reward set by RedPay"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-5 py-4">
          <div>
            <h2 className="font-black text-white">Claim history</h2>
            <p className="mt-1 text-xs text-slate-400">Your latest completed Tap &amp; Earn rewards</p>
          </div>
          <Clock3 size={19} className="text-[#14E5A5]" />
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-slate-400">Loading claim history…</p>
        ) : status?.claims.length ? (
          <div className="divide-y divide-[#1E4A7A]/40">
            {status.claims.map((claim) => (
              <div key={claim.id} className="flex items-center gap-3 px-5 py-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-300"><Coins size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-white">Tap &amp; Earn reward</p>
                  <p className="mt-0.5 text-xs text-slate-400">{new Date(claim.claimedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</p>
                </div>
                <p className="text-sm font-black text-emerald-300">+{formatMoney(Number(claim.amount))}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-slate-400">Your completed claims will appear here.</p>
        )}
      </section>
    </div>
  );
}
