"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Save, ToggleLeft, ToggleRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { formatNgn, type SpinHistoryEntry, type SpinOption, type SpinSettings } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

type OptionForm = {
  label: string;
  outcome_type: SpinOption["outcome_type"];
  cash_amount_ngn: string;
  extra_spins: string;
  weight: string;
  color: string;
};

type CustomerProfile = { id: string; full_name: string; username: string | null };
const emptyOption: OptionForm = { label: "", outcome_type: "no_prize", cash_amount_ngn: "0", extra_spins: "0", weight: "1", color: "#2563EB" };

export default function AdminSpinPage() {
  const client = useMemo(() => createClient(), []);
  const [settings, setSettings] = useState<SpinSettings | null>(null);
  const [standardSpins, setStandardSpins] = useState("3");
  const [resetHours, setResetHours] = useState("24");
  const [enabled, setEnabled] = useState(false);
  const [options, setOptions] = useState<SpinOption[]>([]);
  const [history, setHistory] = useState<SpinHistoryEntry[]>([]);
  const [profiles, setProfiles] = useState<Record<string, CustomerProfile>>({});
  const [form, setForm] = useState<OptionForm>(emptyOption);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingOption, setSavingOption] = useState(false);
  const [busyOptionId, setBusyOptionId] = useState<string | null>(null);
  const [profileWarning, setProfileWarning] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    if (!client) return;
    const [settingsResult, optionsResult, historyResult] = await Promise.all([
      client.from("spin_settings").select("*").limit(1).maybeSingle(),
      client.from("spin_options").select("*").order("sort_order", { ascending: true }),
      client.from("spin_history").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    const loadError = settingsResult.error ?? optionsResult.error ?? historyResult.error;
    if (loadError) {
      console.error("[Admin Spin & Win] Failed to load game configuration", loadError);
      setError(loadError.message);
      setLoading(false);
      return;
    }

    const loadedSettings = settingsResult.data as SpinSettings | null;
    const loadedOptions = (optionsResult.data ?? []) as SpinOption[];
    const loadedHistory = (historyResult.data ?? []) as SpinHistoryEntry[];
    setSettings(loadedSettings);
    if (loadedSettings) {
      setStandardSpins(String(loadedSettings.standard_spins));
      setResetHours(String(loadedSettings.reset_hours));
      setEnabled(loadedSettings.is_enabled);
    }
    setOptions(loadedOptions);
    setHistory(loadedHistory);
    setError("");

    const userIds = [...new Set(loadedHistory.map((entry) => entry.user_id))];
    if (userIds.length) {
      const { data: profileData, error: profileError } = await client
        .from("profiles")
        .select("id,full_name,username")
        .in("id", userIds);
      if (profileError) {
        console.error("[Admin Spin & Win] Failed to load player profiles", profileError);
        setProfiles({});
        setProfileWarning("Player profile details could not be loaded; user IDs are shown instead.");
      } else {
        setProfiles(Object.fromEntries((profileData ?? []).map((profile) => [profile.id, profile as CustomerProfile])));
        setProfileWarning("");
      }
    } else {
      setProfiles({});
      setProfileWarning("");
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function saveSettings() {
    if (!client) return;
    const standard = Number(standardSpins);
    const reset = Number(resetHours);
    if (!Number.isInteger(standard) || standard < 0 || !Number.isInteger(reset) || reset <= 0) {
      toast.error("Standard spins must be a non-negative whole number and reset hours must be a positive whole number.");
      return;
    }

    setSavingSettings(true);
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before changing game settings.");
      const payload = {
        standard_spins: standard,
        reset_hours: reset,
        is_enabled: enabled,
        updated_by: userData.user.id,
      };
      const result = settings
        ? await client.from("spin_settings").update(payload).eq("id", settings.id).select("*").single()
        : await client.from("spin_settings").insert(payload).select("*").single();
      if (result.error) throw result.error;
      setSettings(result.data as SpinSettings);
      toast.success("Spin & Win settings saved.");
    } catch (saveError) {
      console.error("[Admin Spin & Win] Failed to save game settings", saveError);
      toast.error(saveError instanceof Error ? saveError.message : "Could not save game settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  function editOption(option: SpinOption) {
    setEditingId(option.id);
    setForm({
      label: option.label,
      outcome_type: option.outcome_type,
      cash_amount_ngn: String(option.cash_amount_ngn),
      extra_spins: String(option.extra_spins),
      weight: String(option.weight),
      color: option.color,
    });
  }

  function optionPayload() {
    const amount = Number(form.cash_amount_ngn);
    const extras = Number(form.extra_spins);
    const weight = Number(form.weight);
    if (!form.label.trim() || !Number.isFinite(amount) || amount < 0 ||
      !Number.isInteger(extras) || extras < 0 || !Number.isFinite(weight) || weight < 0 ||
      !/^#[0-9A-Fa-f]{6}$/.test(form.color)) {
      throw new Error("Enter a label, non-negative prize amounts and weight, and a valid six-digit hex color.");
    }
    if (form.outcome_type === "cash" && amount <= 0) throw new Error("Cash outcomes must have a positive amount.");
    if (form.outcome_type === "extra_spins" && extras <= 0) throw new Error("Extra-spin outcomes must grant at least one spin.");
    return {
      label: form.label.trim(),
      outcome_type: form.outcome_type,
      cash_amount_ngn: form.outcome_type === "cash" ? amount : 0,
      extra_spins: form.outcome_type === "extra_spins" ? extras : 0,
      weight,
      color: form.color,
    };
  }

  async function saveOption() {
    if (!client) return;
    setSavingOption(true);
    try {
      const payload = optionPayload();
      if (editingId) {
        const { data, error: updateError } = await client
          .from("spin_options")
          .update(payload)
          .eq("id", editingId)
          .select("*")
          .single();
        if (updateError) throw updateError;
        setOptions((current) => current.map((option) => option.id === editingId ? data as SpinOption : option));
        toast.success("Spin outcome updated.");
      } else {
        const { data, error: insertError } = await client
          .from("spin_options")
          .insert({ ...payload, is_active: true, sort_order: options.length })
          .select("*")
          .single();
        if (insertError) throw insertError;
        setOptions((current) => [...current, data as SpinOption]);
        toast.success("Spin outcome added.");
      }
      setForm(emptyOption);
      setEditingId(null);
    } catch (saveError) {
      console.error("[Admin Spin & Win] Failed to save outcome", saveError);
      toast.error(saveError instanceof Error ? saveError.message : "Could not save outcome.");
    } finally {
      setSavingOption(false);
    }
  }

  async function toggleOption(option: SpinOption) {
    if (!client) return;
    setBusyOptionId(option.id);
    try {
      const { data, error: updateError } = await client
        .from("spin_options")
        .update({ is_active: !option.is_active })
        .eq("id", option.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      setOptions((current) => current.map((item) => item.id === option.id ? data as SpinOption : item));
    } catch (updateError) {
      console.error("[Admin Spin & Win] Failed to change outcome status", updateError);
      toast.error(updateError instanceof Error ? updateError.message : "Could not update outcome.");
    } finally {
      setBusyOptionId(null);
    }
  }

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">Games</p>
        <h1 className="mt-1 text-2xl font-black text-white">Spin &amp; Win</h1>
        <p className="mt-1 text-sm text-slate-400">Configure spin availability, weighted outcomes, and review play history.</p>
      </header>
      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
      {profileWarning && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-xs text-amber-100/80">{profileWarning}</p>}

      <section className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
        <h2 className="font-black text-white">Game settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div><Label htmlFor="standard-spins">Standard spins per period</Label><Input id="standard-spins" inputMode="numeric" value={standardSpins} onChange={(event) => setStandardSpins(event.target.value.replace(/\D/g, ""))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="reset-hours">Reset period (hours)</Label><Input id="reset-hours" inputMode="numeric" value={resetHours} onChange={(event) => setResetHours(event.target.value.replace(/\D/g, ""))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#1E4A7A]/50 bg-[#020B1A]/60 px-3 py-2 text-sm font-bold text-slate-300"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="size-4 accent-[#14E5A5]" />Enable Spin &amp; Win</label>
        </div>
        <Button onClick={() => void saveSettings()} disabled={savingSettings} className="mt-4 bg-[#14E5A5] font-black text-[#020B1A]">{savingSettings ? "Saving…" : "Save settings"}</Button>
      </section>

      <section className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
        <h2 className="font-black text-white">{editingId ? "Edit outcome" : "Add wheel outcome"}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><Label htmlFor="outcome-label">Label</Label><Input id="outcome-label" value={form.label} onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="outcome-type">Outcome type</Label><select id="outcome-type" value={form.outcome_type} onChange={(event) => setForm((current) => ({ ...current, outcome_type: event.target.value as SpinOption["outcome_type"] }))} className="mt-2 h-9 w-full rounded-lg border border-[#1E4A7A]/60 bg-[#020B1A] px-3 text-sm text-white"><option value="cash">Cash</option><option value="extra_spins">Extra spins</option><option value="no_prize">No prize</option></select></div>
          <div><Label htmlFor="outcome-weight">Weight</Label><Input id="outcome-weight" inputMode="decimal" value={form.weight} onChange={(event) => setForm((current) => ({ ...current, weight: event.target.value.replace(/[^\d.]/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="outcome-cash">Cash amount (₦)</Label><Input id="outcome-cash" inputMode="decimal" value={form.cash_amount_ngn} disabled={form.outcome_type !== "cash"} onChange={(event) => setForm((current) => ({ ...current, cash_amount_ngn: event.target.value.replace(/[^\d.]/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="outcome-spins">Extra spins</Label><Input id="outcome-spins" inputMode="numeric" value={form.extra_spins} disabled={form.outcome_type !== "extra_spins"} onChange={(event) => setForm((current) => ({ ...current, extra_spins: event.target.value.replace(/\D/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="outcome-color">Wheel color</Label><div className="mt-2 flex h-9 items-center gap-2 rounded-lg border border-[#1E4A7A]/60 bg-[#020B1A] px-2"><input id="outcome-color" type="color" value={form.color} onChange={(event) => setForm((current) => ({ ...current, color: event.target.value }))} className="h-7 w-9 cursor-pointer border-0 bg-transparent" /><span className="text-xs text-slate-400">{form.color}</span></div></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => void saveOption()} disabled={savingOption} className="bg-[#14E5A5] font-black text-[#020B1A]">{savingOption ? "Saving…" : editingId ? <><Save size={14} className="mr-2" />Save outcome</> : <><Plus size={14} className="mr-2" />Add outcome</>}</Button>{editingId && <Button variant="outline" onClick={() => { setEditingId(null); setForm(emptyOption); }}>Cancel</Button>}</div>
        <p className="mt-3 text-xs leading-5 text-slate-500">The server uses each active outcome’s weight to determine results. The wheel display never chooses or changes a prize.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-black text-white">Configured outcomes</h2>
        {loading ? <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-5 text-sm text-slate-400">Loading outcomes…</p> : options.length ? options.map((option) => (
          <article key={option.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4">
            <span className="size-5 shrink-0 rounded-full border border-white/10" style={{ backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(option.color) ? option.color : "#2563EB" }} />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-white">{option.label}</h3><span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${option.is_active ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-slate-700/40 text-slate-400"}`}>{option.is_active ? "Active" : "Paused"}</span></div><p className="mt-1 text-xs text-slate-400">{option.outcome_type === "cash" ? formatNgn(option.cash_amount_ngn) : option.outcome_type === "extra_spins" ? `${option.extra_spins} extra spins` : "No prize"} · weight {Number(option.weight)}</p></div>
            <Button size="sm" variant="outline" onClick={() => editOption(option)}><Pencil size={14} className="mr-1.5" />Edit</Button>
            <Button size="sm" variant="outline" onClick={() => void toggleOption(option)} disabled={busyOptionId === option.id}>{option.is_active ? <ToggleLeft size={15} className="mr-1.5" /> : <ToggleRight size={15} className="mr-1.5" />}{option.is_active ? "Pause" : "Activate"}</Button>
          </article>
        )) : <p className="rounded-2xl border border-dashed border-[#1E4A7A]/60 p-7 text-center text-sm text-slate-400">No wheel outcomes have been configured.</p>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black text-white">Recent spin history</h2><span className="text-xs text-slate-500">Latest 100 results</span></div>
        {loading ? <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-5 text-sm text-slate-400">Loading history…</p> : history.length ? <div className="overflow-x-auto rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-[#1E4A7A]/50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="p-3">Customer</th><th className="p-3">Outcome</th><th className="p-3">Reward</th><th className="p-3">Spin type</th><th className="p-3">Date</th></tr></thead><tbody className="divide-y divide-[#1E4A7A]/30">{history.map((entry) => { const profile = profiles[entry.user_id]; return <tr key={entry.id}><td className="p-3"><p className="font-bold text-white">{profile?.full_name ?? "Customer"}</p><p className="mt-1 text-[10px] text-slate-500">{profile?.username ? `@${profile.username} · ` : ""}{entry.user_id}</p></td><td className="p-3 font-bold text-white">{entry.outcome_label}</td><td className="p-3 text-slate-300">{entry.outcome_type === "cash" ? formatNgn(entry.cash_amount_ngn) : entry.outcome_type === "extra_spins" ? `${entry.extra_spins} extra spins` : "—"}</td><td className="p-3 text-slate-400">{entry.used_bonus_spin ? "Bonus" : "Standard"}</td><td className="p-3 text-slate-400">{new Date(entry.created_at).toLocaleString()}</td></tr>; })}</tbody></table></div> : <p className="rounded-2xl border border-dashed border-[#1E4A7A]/60 p-7 text-center text-sm text-slate-400">No spins have been recorded yet.</p>}
      </section>
    </div>
  );
}
