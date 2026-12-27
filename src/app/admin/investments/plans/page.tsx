"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Save, ToggleLeft, ToggleRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { formatNgn, type InvestmentPlan } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

type PlanForm = {
  name: string;
  description: string;
  investment_amount_ngn: string;
  projected_return_percent: string;
  duration_days: string;
  risk_disclosure: string;
};

const emptyForm: PlanForm = {
  name: "",
  description: "",
  investment_amount_ngn: "",
  projected_return_percent: "",
  duration_days: "",
  risk_disclosure: "",
};

export default function AdminInvestmentPlansPage() {
  const client = useMemo(() => createClient(), []);
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [form, setForm] = useState<PlanForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadPlans = useCallback(async () => {
    if (!client) return;
    const { data, error: loadError } = await client
      .from("investment_plans")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (loadError) {
      console.error("[Admin investment plans] Failed to load plans", loadError);
      setError(loadError.message);
    } else {
      setPlans((data ?? []) as InvestmentPlan[]);
      setError("");
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadPlans);
  }, [loadPlans]);

  function editPlan(plan: InvestmentPlan) {
    setEditingId(plan.id);
    setForm({
      name: plan.name,
      description: plan.description ?? "",
      investment_amount_ngn: String(plan.investment_amount_ngn),
      projected_return_percent: String(plan.projected_return_percent),
      duration_days: String(plan.duration_days),
      risk_disclosure: plan.risk_disclosure ?? "",
    });
  }

  function validatedPayload() {
    const amount = Number(form.investment_amount_ngn);
    const returnPercent = Number(form.projected_return_percent);
    const durationDays = Number(form.duration_days);
    if (!form.name.trim() || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isFinite(returnPercent) || returnPercent < 0 ||
      !Number.isInteger(durationDays) || durationDays <= 0) {
      throw new Error("Enter a plan name, positive amount, non-negative return percentage, and whole-number duration.");
    }
    return {
      name: form.name.trim(),
      description: form.description.trim() || null,
      investment_amount_ngn: amount,
      projected_return_percent: returnPercent,
      duration_days: durationDays,
      risk_disclosure: form.risk_disclosure.trim() || null,
    };
  }

  async function savePlan() {
    if (!client) return;
    setSaving(true);
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before managing plans.");
      const payload = validatedPayload();
      if (editingId) {
        const { data, error: updateError } = await client
          .from("investment_plans")
          .update({ ...payload, updated_by: userData.user.id })
          .eq("id", editingId)
          .select("*")
          .single();
        if (updateError) throw updateError;
        setPlans((current) => current.map((plan) => plan.id === editingId ? data as InvestmentPlan : plan));
        toast.success("Investment plan updated.");
      } else {
        const { data, error: insertError } = await client
          .from("investment_plans")
          .insert({
            ...payload,
            is_active: true,
            sort_order: plans.length,
            created_by: userData.user.id,
            updated_by: userData.user.id,
          })
          .select("*")
          .single();
        if (insertError) throw insertError;
        setPlans((current) => [...current, data as InvestmentPlan]);
        toast.success("Investment plan created.");
      }
      setForm(emptyForm);
      setEditingId(null);
    } catch (saveError) {
      console.error("[Admin investment plans] Failed to save plan", saveError);
      toast.error(saveError instanceof Error ? saveError.message : "Could not save investment plan.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(plan: InvestmentPlan) {
    if (!client) return;
    setBusyId(plan.id);
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before managing plans.");
      const { data, error: updateError } = await client
        .from("investment_plans")
        .update({ is_active: !plan.is_active, updated_by: userData.user.id })
        .eq("id", plan.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      setPlans((current) => current.map((item) => item.id === plan.id ? data as InvestmentPlan : item));
      toast.success(`Plan ${plan.is_active ? "paused" : "activated"}.`);
    } catch (updateError) {
      console.error("[Admin investment plans] Failed to change plan status", updateError);
      toast.error(updateError instanceof Error ? updateError.message : "Could not update plan status.");
    } finally {
      setBusyId(null);
    }
  }

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">Investments</p>
        <h1 className="mt-1 text-2xl font-black text-white">Investment Plans</h1>
        <p className="mt-1 text-sm text-slate-400">Configure the plans customers can review and purchase.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}

      <section className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
        <h2 className="font-black text-white">{editingId ? "Edit investment plan" : "Create investment plan"}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="plan-name">Plan name</Label><Input id="plan-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="plan-amount">Investment amount (₦)</Label><Input id="plan-amount" inputMode="decimal" value={form.investment_amount_ngn} onChange={(event) => setForm((current) => ({ ...current, investment_amount_ngn: event.target.value.replace(/[^\d.]/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="plan-return">Projected return (%)</Label><Input id="plan-return" inputMode="decimal" value={form.projected_return_percent} onChange={(event) => setForm((current) => ({ ...current, projected_return_percent: event.target.value.replace(/[^\d.]/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div><Label htmlFor="plan-duration">Duration (days)</Label><Input id="plan-duration" inputMode="numeric" value={form.duration_days} onChange={(event) => setForm((current) => ({ ...current, duration_days: event.target.value.replace(/\D/g, "") }))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div className="sm:col-span-2"><Label htmlFor="plan-description">Description</Label><Textarea id="plan-description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="mt-2 min-h-20 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div className="sm:col-span-2"><Label htmlFor="plan-risk">Risk disclosure</Label><Textarea id="plan-risk" value={form.risk_disclosure} onChange={(event) => setForm((current) => ({ ...current, risk_disclosure: event.target.value }))} className="mt-2 min-h-20 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => void savePlan()} disabled={saving} className="bg-[#14E5A5] font-black text-[#020B1A]">{saving ? "Saving…" : editingId ? <><Save size={15} className="mr-2" />Save changes</> : <><Plus size={15} className="mr-2" />Create plan</>}</Button>
          {editingId && <Button variant="outline" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel edit</Button>}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-black text-white">Plan catalog</h2>
        {loading ? <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-5 text-sm text-slate-400">Loading plans…</p> : plans.length ? plans.map((plan) => (
          <article key={plan.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-white">{plan.name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${plan.is_active ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-slate-700/40 text-slate-400"}`}>{plan.is_active ? "Active" : "Paused"}</span></div>
              <p className="mt-1 text-sm text-slate-400">{formatNgn(plan.investment_amount_ngn)} · {Number(plan.projected_return_percent)}% projected · {plan.duration_days} days</p>
              {plan.description && <p className="mt-1 text-xs text-slate-500">{plan.description}</p>}
            </div>
            <Button size="sm" variant="outline" onClick={() => editPlan(plan)}><Pencil size={14} className="mr-1.5" />Edit</Button>
            <Button size="sm" variant="outline" onClick={() => void toggleActive(plan)} disabled={busyId === plan.id}>{plan.is_active ? <ToggleLeft size={15} className="mr-1.5" /> : <ToggleRight size={15} className="mr-1.5" />}{plan.is_active ? "Pause" : "Activate"}</Button>
          </article>
        )) : <p className="rounded-2xl border border-dashed border-[#1E4A7A]/60 p-7 text-center text-sm text-slate-400">No investment plans created yet.</p>}
      </section>
    </div>
  );
}
