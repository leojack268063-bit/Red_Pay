"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Copy, Gift, Link2, Share2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Referral = {
  id: string;
  status: string;
  reward_status: string;
  reward: number | null;
  registered_at: string;
  qualified_at: string | null;
  referred_user: { full_name: string | null; username: string | null } | null;
};

type ReferralData = {
  referralCode: string | null;
  referrals: Referral[];
  totalCount: number;
  pendingCount: number;
  qualifiedCount: number;
  approvedRewardCount: number;
  earnings: number;
  rewardPerReferral: number | null;
  settingsError: string | null;
};

const money = (value: number) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`;
const formatDate = (value: string) => new Date(value).toLocaleDateString("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const readableStatus = (status: string) => status.replaceAll("_", " ").replaceAll("-", " ");

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/me/referrals", { signal: controller.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load referral activity");
      setData(body);
    }).catch((loadError: unknown) => {
      if (controller.signal.aborted) return;
      console.error("[Referrals] Failed to load Supabase referrals", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load referral activity");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, []);

  const code = data?.referralCode ?? "";
  const referralPath = `/register?ref=${encodeURIComponent(code)}`;
  const referralLink = () => `${window.location.origin}${referralPath}`;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch (copyError) {
      console.error("[Referrals] Clipboard copy failed", copyError);
      toast.error("Clipboard access is unavailable");
    }
  }

  const stats = [
    { label: "Total referred", value: data?.totalCount },
    { label: "Pending referrals", value: data?.pendingCount },
    { label: "Qualified referrals", value: data?.qualifiedCount },
    { label: "Approved rewards", value: data?.approvedRewardCount },
  ];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Referrals</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Invite friends, earn together</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Your referral code, rewards, and activity are read from your RedPay account.</p>
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
      {data?.settingsError && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm font-bold text-amber-200">{data.settingsError}</p>}

      <section className="overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 text-white sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Referral rewards</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight">
              {data?.rewardPerReferral === null || !data ? "—" : money(data.rewardPerReferral)}
              <span className="text-base font-bold text-slate-300"> per eligible referral</span>
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Rewards are credited after the referral meets eligibility requirements and is approved.</p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#14E5A5]/10 text-[#14E5A5]"><Gift size={22} /></span>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:max-w-md">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total referral earnings</p>
            <p className="mt-1 text-xl font-black">{data ? money(data.earnings) : "—"}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{stat.label}</p>
            <p className="mt-2 text-2xl font-black text-white">{stat.value ?? "—"}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="min-w-0 rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><Share2 size={19} /></span>
            <div>
              <h2 className="font-black text-white">Your invite details</h2>
              <p className="mt-1 text-xs leading-5 text-slate-400">Copy and share your code or registration link.</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172f] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Referral code</p>
                  <p className="mt-1 text-lg font-black tracking-[0.12em] text-white">{code || (loading ? "Loading…" : "Unavailable")}</p>
                </div>
                <Button disabled={!code} onClick={() => void copy(code, "Referral code")} className="h-10 bg-[#14E5A5]/10 font-bold text-[#5df0c0] hover:bg-[#14E5A5]/20">
                  <Copy size={16} /> Copy code
                </Button>
              </div>
            </div>
            <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172f] p-4">
              <div className="flex items-center gap-3">
                <Link2 size={17} className="shrink-0 text-[#60A5FA]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Registration link</p>
                  <p className="mt-1 truncate text-sm font-bold text-slate-200">{referralPath}</p>
                </div>
                <button disabled={!code} onClick={() => void copy(referralLink(), "Referral link")} aria-label="Copy referral link" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#1E4A7A] text-slate-300 transition hover:border-[#14E5A5]/50 hover:text-[#14E5A5]">
                  <Copy size={17} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 sm:p-6">
          <h2 className="font-black text-white">How it works</h2>
          <ol className="mt-5 space-y-4">
            {[
              "Share your referral code or sign-up link.",
              "Your friend registers using your referral details.",
              "Qualified referrals and approved rewards appear in your activity.",
            ].map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#14E5A5]/10 text-xs font-black text-[#14E5A5]">{index + 1}</span>
                <p className="pt-1 text-sm leading-5 text-slate-300">{step}</p>
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-xl border border-[#1E4A7A]/50 bg-[#07172f]/70 p-3 text-xs leading-5 text-slate-400">Rewards are subject to referral eligibility and account verification.</div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90">
        <div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-5 py-4">
          <div>
            <h2 className="font-black text-white">Referral activity</h2>
            <p className="mt-1 text-xs text-slate-400">People who joined using your referral code.</p>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2563EB]/15 text-[#60A5FA]"><Users size={19} /></span>
        </div>
        {data?.referrals.length ? (
          <div className="divide-y divide-[#1E4A7A]/50">
            {data.referrals.map((referral) => {
              const name = referral.referred_user?.full_name || referral.referred_user?.username || "RedPay member";
              const username = referral.referred_user?.username && referral.referred_user.full_name
                ? `@${referral.referred_user.username}`
                : null;

              return (
                <article key={referral.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">{name}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Joined {formatDate(referral.registered_at)}{username ? ` · ${username}` : ""}
                    </p>
                    <p className="mt-1 text-xs capitalize text-slate-400">
                      {readableStatus(referral.status)} · reward {readableStatus(referral.reward_status)}
                      {referral.qualified_at ? ` · qualified ${formatDate(referral.qualified_at)}` : ""}
                    </p>
                  </div>
                  <p className="text-sm font-black text-[#5df0c0]">{referral.reward === null ? "—" : money(referral.reward)}</p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#14E5A5]/10 text-[#14E5A5]"><Users size={22} /></span>
            <p className="mt-3 text-sm font-black text-white">{loading ? "Loading referral records…" : error ? "Referral activity is unavailable" : "No referrals yet"}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">
              {error ? "Please try again later." : "Share your invite details to get started. New activity will show here."}
            </p>
            {!loading && !error && <button disabled={!code} onClick={() => void copy(referralLink(), "Referral link")} className="mt-4 inline-flex items-center gap-2 text-xs font-black text-[#14E5A5] transition hover:text-[#5df0c0]">Copy invite link <ArrowRight size={14} /></button>}
          </div>
        )}
      </section>
    </div>
  );
}
