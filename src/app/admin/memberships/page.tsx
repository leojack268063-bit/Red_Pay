"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CreditCard, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Membership = {
  id: string;
  status: string;
  starts_at: string | null;
  expires_at: string | null;
  created_at: string;
  profiles: { full_name: string; username: string | null } | null;
  membership_plans: { plan_name: string; price_ngn: number } | null;
};

type Plan = {
  id: string;
  plan_code: string;
  plan_name: string;
  description: string;
  price_ngn: number;
  duration_days: number;
  benefits: string[];
  is_active: boolean;
  sort_order: number;
};

type PlanDraft = {
  plan_code: string;
  plan_name: string;
  description: string;
  price_ngn: string;
  duration_days: string;
  benefits: string;
  sort_order: string;
};

const emptyPlan: PlanDraft = {
  plan_code: "",
  plan_name: "",
  description: "",
  price_ngn: "",
  duration_days: "30",
  benefits: "",
  sort_order: "0",
};

const money = (amount: number) => `₦${Number(amount ?? 0).toLocaleString("en-NG")}`;
const date = (value: string | null) => value ? new Date(value).toLocaleDateString() : "—";

export default function AdminMemberships() {
  const [items, setItems] = useState<Membership[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [form, setForm] = useState<PlanDraft>(emptyPlan);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [membershipResponse, planResponse] = await Promise.all([
          fetch("/api/admin/memberships"),
          fetch("/api/admin/membership-plans"),
        ]);
        const [membershipBody, planBody] = await Promise.all([
          membershipResponse.json(),
          planResponse.json(),
        ]);
        if (!membershipResponse.ok) throw new Error(membershipBody.error ?? "Could not load memberships");
        if (!planResponse.ok) throw new Error(planBody.error ?? "Could not load membership plans");
        if (!active) return;
        setItems(membershipBody.memberships ?? []);
        setPlans(planBody.plans ?? []);
        setError("");
      } catch (loadError: unknown) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load membership data");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadData();
    return () => {
      active = false;
    };
  }, []);

  async function savePlan() {
    const payload = {
      plan_code: form.plan_code.trim().toUpperCase(),
      plan_name: form.plan_name.trim(),
      description: form.description.trim(),
      price_ngn: Number(form.price_ngn),
      duration_days: Number(form.duration_days),
      benefits: form.benefits.split("\n").map((benefit) => benefit.trim()).filter(Boolean),
      sort_order: Number(form.sort_order),
    };
    if (!payload.plan_code || !payload.plan_name || !Number.isFinite(payload.price_ngn) ||
      payload.price_ngn < 0 || !Number.isInteger(payload.duration_days) || payload.duration_days < 1 ||
      !Number.isInteger(payload.sort_order)) {
      toast.error("Enter a plan code, name, valid price, duration, and sort order");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/membership-plans", {
        method: editingPlanId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingPlanId ? { id: editingPlanId, ...payload } : payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? body.error ?? "Could not save membership plan");

      if (editingPlanId) {
        setPlans((current) => current.map((plan) => plan.id === editingPlanId ? body.plan : plan));
        toast.success("Membership plan updated");
      } else {
        setPlans((current) => [...current, body.plan].sort((left, right) =>
          left.sort_order - right.sort_order || left.price_ngn - right.price_ngn));
        toast.success("Membership plan created");
      }
      cancelEdit();
    } catch (saveError: unknown) {
      toast.error(saveError instanceof Error ? saveError.message : "Could not save membership plan");
    } finally {
      setSaving(false);
    }
  }

  function editPlan(plan: Plan) {
    setEditingPlanId(plan.id);
    setForm({
      plan_code: plan.plan_code,
      plan_name: plan.plan_name,
      description: plan.description ?? "",
      price_ngn: String(plan.price_ngn),
      duration_days: String(plan.duration_days),
      benefits: Array.isArray(plan.benefits) ? plan.benefits.join("\n") : "",
      sort_order: String(plan.sort_order),
    });
    document.getElementById("membership-plan-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditingPlanId(null);
    setForm(emptyPlan);
  }

  async function togglePlan(plan: Plan) {
    try {
      const response = await fetch("/api/admin/membership-plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: plan.id, is_active: !plan.is_active }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? body.error ?? "Could not update plan");
      setPlans((current) => current.map((item) => item.id === plan.id ? body.plan : item));
      toast.success(`Plan ${body.plan.is_active ? "activated" : "deactivated"}`);
    } catch (updateError: unknown) {
      toast.error(updateError instanceof Error ? updateError.message : "Could not update plan");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Plans</p>
          <h1 className="mt-1 text-2xl font-black text-[#132238]">Membership Management</h1>
          <p className="mt-1 text-sm text-slate-500">Manage plan definitions and view activated memberships.</p>
        </div>
        <Button asChild className="bg-[#ea1831] text-white hover:bg-[#cf1028]">
          <Link href="/admin/payments">
            <CreditCard size={16} className="mr-2" />
            Review membership payments
            <ArrowRight size={16} className="ml-2" />
          </Link>
        </Button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}

      <section id="membership-plan-form" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-black text-[#132238]">{editingPlanId ? "Edit membership plan" : "Create membership plan"}</h2>
          {editingPlanId && <Button variant="ghost" size="icon" onClick={cancelEdit} aria-label="Cancel editing"><X size={17} /></Button>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="plan-code">Plan code</Label>
            <Input id="plan-code" className="mt-2" value={form.plan_code} onChange={(event) => setForm({ ...form, plan_code: event.target.value.toUpperCase() })} placeholder="GOLD" />
          </div>
          <div>
            <Label htmlFor="plan-name">Plan name</Label>
            <Input id="plan-name" className="mt-2" value={form.plan_name} onChange={(event) => setForm({ ...form, plan_name: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="plan-price">Price (₦)</Label>
            <Input id="plan-price" className="mt-2" type="number" min="0" step="0.01" value={form.price_ngn} onChange={(event) => setForm({ ...form, price_ngn: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="plan-duration">Duration (days)</Label>
            <Input id="plan-duration" className="mt-2" type="number" min="1" step="1" value={form.duration_days} onChange={(event) => setForm({ ...form, duration_days: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="plan-sort-order">Display order</Label>
            <Input id="plan-sort-order" className="mt-2" type="number" step="1" value={form.sort_order} onChange={(event) => setForm({ ...form, sort_order: event.target.value })} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Label htmlFor="plan-description">Description</Label>
            <Input id="plan-description" className="mt-2" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Label htmlFor="plan-benefits">Benefits (one per line)</Label>
            <textarea id="plan-benefits" className="mt-2 min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.benefits} onChange={(event) => setForm({ ...form, benefits: event.target.value })} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => void savePlan()} disabled={saving} className="bg-[#ea1831] text-white">
            <Plus size={16} className="mr-2" />{saving ? "Saving…" : editingPlanId ? "Save changes" : "Create plan"}
          </Button>
          {editingPlanId && <Button variant="outline" onClick={cancelEdit}>Cancel</Button>}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-black text-[#132238]">Plan catalog</h2>
        {plans.map((plan) => (
          <article key={plan.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-black text-[#132238]">{plan.plan_name}</p>
                <Badge variant="outline">{plan.plan_code}</Badge>
                <Badge className={plan.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}>{plan.is_active ? "Active" : "Inactive"}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">{money(plan.price_ngn)} · {plan.duration_days} days · order {plan.sort_order}</p>
              {plan.description && <p className="mt-1 text-sm text-slate-500">{plan.description}</p>}
            </div>
            <Button size="sm" variant="outline" onClick={() => editPlan(plan)}><Pencil size={14} className="mr-1.5" />Edit</Button>
            <Button size="sm" variant="outline" onClick={() => void togglePlan(plan)}>{plan.is_active ? "Deactivate" : "Activate"}</Button>
          </article>
        ))}
        {!loading && plans.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No membership plans have been configured.</p>}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-black text-[#132238]">User memberships</h2>
          <p className="mt-1 text-sm text-slate-500">Memberships activate only after an administrator approves their payment.</p>
        </div>
        <Table>
          <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Plan</TableHead><TableHead>Status</TableHead><TableHead>Start</TableHead><TableHead>Expires</TableHead></TableRow></TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <p className="font-bold text-[#132238]">{item.profiles?.full_name ?? "User"}</p>
                  {item.profiles?.username && <p className="text-xs text-slate-400">@{item.profiles.username}</p>}
                </TableCell>
                <TableCell>{item.membership_plans?.plan_name ?? "Plan"} · {money(Number(item.membership_plans?.price_ngn ?? 0))}</TableCell>
                <TableCell><Badge variant="outline">{item.status}</Badge></TableCell>
                <TableCell>{date(item.starts_at)}</TableCell>
                <TableCell>{date(item.expires_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!loading && items.length === 0 && <div className="py-12 text-center text-sm text-slate-400">No memberships have been activated yet.</div>}
      </section>
    </div>
  );
}
