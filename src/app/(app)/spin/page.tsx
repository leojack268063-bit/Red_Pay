"use client";

import { useCallback, useEffect, useMemo, useState, type TransitionEvent } from "react";
import { CircleHelp, Clock3, Gift, RotateCw, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { formatNgn, type SpinHistoryEntry, type SpinOption, type SpinSettings, type SpinUserState } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

const HISTORY_LIMIT = 12;

function spinTokenFor(userId: string) {
  const key = `redpay:spin:${userId}`;
  let token = window.sessionStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    window.sessionStorage.setItem(key, token);
  }
  return { key, token };
}

function validColor(color: string) {
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color : "#2563EB";
}

function rewardText(entry: Pick<SpinHistoryEntry, "outcome_type" | "cash_amount_ngn" | "extra_spins">) {
  if (entry.outcome_type === "cash") return formatNgn(entry.cash_amount_ngn);
  if (entry.outcome_type === "extra_spins") return `${entry.extra_spins} bonus ${entry.extra_spins === 1 ? "spin" : "spins"}`;
  return "No prize this time";
}

export default function SpinPage() {
  const client = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState("");
  const [settings, setSettings] = useState<SpinSettings | null>(null);
  const [options, setOptions] = useState<SpinOption[]>([]);
  const [userState, setUserState] = useState<SpinUserState | null>(null);
  const [history, setHistory] = useState<SpinHistoryEntry[]>([]);
  const [lastResult, setLastResult] = useState<SpinHistoryEntry | null>(null);
  const [pendingResult, setPendingResult] = useState<SpinHistoryEntry | null>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    if (!client) return;

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) {
      console.error("[Spin & Win] Failed to verify user session", userError);
      setError(userError.message);
      setLoading(false);
      return;
    }
    if (!userData.user) {
      setError("Sign in again to play Spin & Win.");
      setLoading(false);
      return;
    }

    const currentUserId = userData.user.id;
    setUserId(currentUserId);
    setLoading(true);
    const [settingsResult, optionsResult, stateResult, historyResult] = await Promise.all([
      client.from("spin_settings").select("*").limit(1).maybeSingle(),
      client.from("spin_options").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
      client.from("spin_user_state").select("*").eq("user_id", currentUserId).maybeSingle(),
      client.from("spin_history").select("*").eq("user_id", currentUserId).order("created_at", { ascending: false }).limit(HISTORY_LIMIT),
    ]);
    const loadError = settingsResult.error ?? optionsResult.error ?? stateResult.error ?? historyResult.error;
    if (loadError) {
      console.error("[Spin & Win] Failed to load game or player state", loadError);
      setError(loadError.message);
      setLoading(false);
      return;
    }

    setSettings(settingsResult.data as SpinSettings | null);
    setOptions((optionsResult.data ?? []) as SpinOption[]);
    setUserState(stateResult.data as SpinUserState | null);
    setHistory((historyResult.data ?? []) as SpinHistoryEntry[]);
    setLoadedAt(Date.now());
    setError("");
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const now = loadedAt;
  const periodExpired = Boolean(
    userState &&
    settings &&
    new Date(userState.window_started_at).getTime() + settings.reset_hours * 60 * 60 * 1000 <= now,
  );
  const usedStandardSpins = periodExpired ? 0 : userState?.standard_spins_used ?? 0;
  const standardRemaining = Math.max(0, (settings?.standard_spins ?? 0) - usedStandardSpins);
  const bonusRemaining = userState?.bonus_spins ?? 0;
  const spinsRemaining = standardRemaining + bonusRemaining;
  const gameEnabled = Boolean(settings?.is_enabled && options.length);
  const segmentAngle = options.length ? 360 / options.length : 360;
  const wheelGradient = options.length
    ? `conic-gradient(${options.map((option, index) => `${validColor(option.color)} ${index * segmentAngle}deg ${(index + 1) * segmentAngle}deg`).join(", ")})`
    : "conic-gradient(#1E4A7A 0deg 360deg)";

  async function refreshPlayerStateAfterSpin() {
    try {
      await loadData();
    } catch (refreshError) {
      console.error("[Spin & Win] Failed to refresh player state after a spin", refreshError);
      setError(refreshError instanceof Error ? refreshError.message : "The spin completed, but your game state could not be refreshed.");
      toast.error("The spin completed, but your game state could not be refreshed.");
    } finally {
      setSpinning(false);
    }
  }

  async function spin() {
    if (!client || !userId || spinning || !gameEnabled || spinsRemaining <= 0) return;
    setSpinning(true);
    setLastResult(null);
    setPendingResult(null);

    const { key, token } = spinTokenFor(userId);
    try {
      const { error: rpcError } = await client.rpc("spin_and_win", { p_request_token: token });
      if (rpcError) throw rpcError;

      const { data: result, error: historyError } = await client
        .from("spin_history")
        .select("*")
        .eq("request_token", token)
        .single();
      if (historyError) throw historyError;

      const entry = result as SpinHistoryEntry;
      window.sessionStorage.removeItem(key);
      setHistory((current) => [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, HISTORY_LIMIT));
      const optionIndex = options.findIndex((option) =>
        option.id === entry.option_id || option.label === entry.outcome_label,
      );
      if (optionIndex < 0) {
        setLastResult(entry);
        await refreshPlayerStateAfterSpin();
        return;
      }

      const targetAngle = (360 - (optionIndex + 0.5) * segmentAngle + 360) % 360;
      const currentAngle = ((rotation % 360) + 360) % 360;
      const delta = (targetAngle - currentAngle + 360) % 360;
      setPendingResult(entry);
      setRotation(rotation + 5 * 360 + (delta === 0 ? 360 : delta));
    } catch (spinError) {
      console.error("[Spin & Win] The spin request failed", spinError);
      toast.error(spinError instanceof Error ? spinError.message : "Could not spin right now. Please try again.");
      setSpinning(false);
    }
  }

  function finishAnimation(event: TransitionEvent<HTMLDivElement>) {
    if (event.propertyName !== "transform" || !pendingResult) return;
    setLastResult(pendingResult);
    setPendingResult(null);
    toast.success(`${pendingResult.outcome_label}: ${rewardText(pendingResult)}`);
    void refreshPlayerStateAfterSpin();
  }

  const resetAt = userState && settings
    ? new Date(new Date(userState.window_started_at).getTime() + settings.reset_hours * 60 * 60 * 1000)
    : null;

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">RedPay rewards</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Spin &amp; Win</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Use your available spins for a chance at the configured rewards. Each result is selected and recorded securely by the server.</p>
      </header>

      <div className="flex items-start gap-3 rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/10 p-4 text-sm leading-6 text-blue-100/80">
        <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[#60A5FA]" />
        <p>The wheel animation only displays the result returned by RedPay. It does not choose prizes or change wallet balances.</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}

      {loading ? <p className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-6 text-sm text-slate-400">Loading Spin &amp; Win…</p> : (
        <>
          {!settings && <p role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-sm text-amber-100/80">Spin &amp; Win has not been configured yet.</p>}
          {settings && !settings.is_enabled && <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-sm text-amber-100/80">Spin &amp; Win is temporarily paused. Please check back later.</p>}

          <section className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
            <div className="rounded-3xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><p className="text-xs font-black uppercase tracking-wider text-slate-500">Spins available</p><p className="mt-1 text-3xl font-black text-white">{spinsRemaining}</p></div>
                <div className="flex gap-2">
                  <div className="rounded-xl bg-[#14E5A5]/10 px-3 py-2 text-center"><p className="text-[9px] font-black uppercase tracking-wider text-[#14E5A5]">Standard</p><p className="mt-1 text-lg font-black text-white">{standardRemaining}</p></div>
                  <div className="rounded-xl bg-[#8B5CF6]/10 px-3 py-2 text-center"><p className="text-[9px] font-black uppercase tracking-wider text-[#C4B5FD]">Bonus</p><p className="mt-1 text-lg font-black text-white">{bonusRemaining}</p></div>
                </div>
              </div>

              <div className="relative mx-auto mt-8 aspect-square w-full max-w-[340px]">
                <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 border-x-[13px] border-t-[22px] border-x-transparent border-t-[#FBBF24] drop-shadow-lg" />
                <div
                  onTransitionEnd={finishAnimation}
                  className="absolute inset-2 rounded-full border-[9px] border-[#0B1E3F] shadow-[0_0_45px_rgba(20,229,165,0.16)]"
                  style={{ background: wheelGradient, transform: `rotate(${rotation}deg)`, transition: spinning && pendingResult ? "transform 4.5s cubic-bezier(0.12,0.72,0.12,1)" : "none" }}
                  aria-label="Spin wheel"
                >
                  {options.map((option, index) => {
                    const angle = index * segmentAngle + segmentAngle / 2;
                    return <span key={option.id} aria-hidden="true" className="absolute left-1/2 top-1/2 h-1 w-[48%] origin-left" style={{ transform: `rotate(${angle}deg)` }}><span className="block h-1 w-3 rounded-full bg-white/70" /></span>;
                  })}
                  <div className="absolute left-1/2 top-1/2 z-10 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#0B1E3F] bg-[#14E5A5] text-[#020B1A] shadow-xl"><Sparkles size={25} /></div>
                </div>
              </div>

              <Button onClick={() => void spin()} disabled={!gameEnabled || spinsRemaining <= 0 || spinning} className="mt-7 h-12 w-full rounded-xl bg-[#14E5A5] text-base font-black text-[#020B1A] hover:bg-[#2ff0b6]">
                <RotateCw size={18} className={`mr-2 ${spinning ? "animate-spin" : ""}`} />{spinning ? "Waiting for your result…" : spinsRemaining <= 0 ? "No spins available" : !gameEnabled ? "Game unavailable" : "Spin now"}
              </Button>
              {spinsRemaining <= 0 && resetAt && <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500"><Clock3 size={13} />Standard spins reset {resetAt.toLocaleString()}</p>}
              {lastResult && <div role="status" aria-live="polite" className="mt-4 rounded-2xl border border-[#14E5A5]/25 bg-[#14E5A5]/[0.07] p-4 text-center"><p className="text-xs font-black uppercase tracking-wider text-[#14E5A5]">Your result</p><p className="mt-1 text-lg font-black text-white">{lastResult.outcome_label}</p><p className="mt-1 text-sm text-slate-300">{rewardText(lastResult)}</p></div>}
            </div>

            <aside className="space-y-4">
              <section className="rounded-3xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
                <h2 className="flex items-center gap-2 font-black text-white"><Gift size={18} className="text-[#14E5A5]" />Possible outcomes</h2>
                {options.length ? <ul className="mt-4 space-y-2">{options.map((option) => <li key={option.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#1E4A7A]/40 bg-[#020B1A]/60 px-3 py-2.5"><span className="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-200"><span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: validColor(option.color) }} /><span className="truncate">{option.label}</span></span><span className="shrink-0 text-xs font-black text-[#14E5A5]">{option.outcome_type === "cash" ? formatNgn(option.cash_amount_ngn) : option.outcome_type === "extra_spins" ? `+${option.extra_spins} spins` : "Try again"}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-400">No outcomes are available yet.</p>}
                <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><CircleHelp size={14} className="mt-0.5 shrink-0" />Outcome labels show possible rewards. Each result is decided by the server using configured weights.</p>
              </section>

              <section className="rounded-3xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
                <div className="flex items-center justify-between gap-3"><h2 className="font-black text-white">Recent spins</h2><span className="text-[10px] text-slate-500">Latest {history.length}</span></div>
                {history.length ? <ul className="mt-3 divide-y divide-[#1E4A7A]/30">{history.map((entry) => <li key={entry.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{entry.outcome_label}</p><p className="mt-1 text-[10px] text-slate-500">{new Date(entry.created_at).toLocaleString()} · {entry.used_bonus_spin ? "Bonus spin" : "Standard spin"}</p></div><span className="shrink-0 text-xs font-black text-[#14E5A5]">{rewardText(entry)}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-400">Your spin history will appear here.</p>}
              </section>
            </aside>
          </section>
        </>
      )}
    </div>
  );
}
