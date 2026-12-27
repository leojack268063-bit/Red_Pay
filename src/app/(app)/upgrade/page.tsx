"use client";

import { useEffect, useState } from "react";
import { Check, Crown, ShieldCheck, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Link from "next/link";

type PaymentAccount = { account_name: string; bank_name: string; account_number: string; payment_purpose: string };
type Plan = { id: string; plan_code: string; plan_name: string; description: string; price_ngn: number; duration_days: number; benefits: string[]; is_active: boolean; sort_order: number };
type Payment = { id: string; plan_id: string; amount_ngn: number; payment_reference: string; status: string; admin_note: string | null; created_at: string; plan: { plan_name: string; plan_code: string } | null };
type CurrentMembership = {
  plan_id: string;
  plan_name: string;
  price_ngn: number;
  duration_days: number;
  amount_paid_ngn: number | null;
  starts_at: string | null;
  activated_at: string | null;
  expires_at: string | null;
  plan: Plan | null;
};

export default function UpgradePage() {
  const [selected, setSelected] = useState<Plan | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [currentMembership, setCurrentMembership] = useState<CurrentMembership | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [membershipError, setMembershipError] = useState("");
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsError, setPaymentsError] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const selectedPlan = selected;

  useEffect(() => {
    let cancelled = false;

    fetch("/api/catalog").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? body.error ?? "Could not load membership plans");
      if (!cancelled) setPlans(body.plans ?? []);
    }).catch((error: unknown) => {
      console.error("[Upgrade] Failed to load Supabase plan catalog", error);
      if (!cancelled) setCatalogError(error instanceof Error ? error.message : "Could not load membership plans");
    });

    async function loadMembership() {
      try {
        const response = await fetch("/api/me/membership");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load current membership");
        const plan = Array.isArray(body.membership?.plan) ? body.membership.plan[0] : body.membership?.plan;
        if (body.membership) {
          const currentPlan: Plan | null = plan ? {
            id: plan.id,
            plan_code: plan.plan_code,
            plan_name: plan.plan_name,
            description: plan.description ?? "",
            price_ngn: Number(plan.price_ngn ?? 0),
            duration_days: Number(plan.duration_days ?? 0),
            benefits: Array.isArray(plan.benefits) ? plan.benefits : [],
            is_active: false,
            sort_order: -1,
          } : null;
          if (!cancelled) {
            setCurrentMembership({
              plan_id: body.membership.plan_id,
              plan_name: plan?.plan_name ?? "Current membership",
              price_ngn: Number(plan?.price_ngn ?? 0),
              duration_days: Number(plan?.duration_days ?? 0),
              amount_paid_ngn: body.membership.amount_paid_ngn == null ? null : Number(body.membership.amount_paid_ngn),
              starts_at: body.membership.starts_at ?? null,
              activated_at: body.membership.activated_at ?? null,
              expires_at: body.membership.expires_at ?? null,
              plan: currentPlan,
            });
            setMembershipError("");
          }
        } else if (!cancelled) {
          setCurrentMembership(null);
          setMembershipError("");
        }
      } catch (error: unknown) {
        console.error("[Upgrade] Failed to load Supabase membership status", error);
        if (!cancelled) setMembershipError(error instanceof Error ? error.message : "Could not load current membership");
      } finally {
        if (!cancelled) setMembershipLoading(false);
      }
    }

    async function loadPayments() {
      try {
        const response = await fetch("/api/me/payments");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load payment status");
        if (!cancelled) {
          setPayments(body.payments ?? []);
          setPaymentsError("");
        }
      } catch (error: unknown) {
        console.error("[Upgrade] Failed to load Supabase payment status", error);
        if (!cancelled) setPaymentsError(error instanceof Error ? error.message : "Could not load payment status");
      } finally {
        if (!cancelled) setPaymentsLoading(false);
      }
    }

    const refreshStatus = () => {
      void loadMembership();
      void loadPayments();
    };
    refreshStatus();
    window.addEventListener("focus", refreshStatus);
    const refreshInterval = window.setInterval(refreshStatus, 30000);

    async function loadAccounts() {
      try {
        const response = await fetch("/api/bank-accounts");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load payment accounts");
        if (!cancelled) setAccounts(body.accounts ?? []);
      } catch (error) {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load payment accounts");
      }
    }
    void loadAccounts();

    return () => {
      cancelled = true;
      window.removeEventListener("focus", refreshStatus);
      window.clearInterval(refreshInterval);
    };
  }, []);

  const displayedPlans = currentMembership?.plan && !plans.some((plan) => plan.id === currentMembership.plan_id)
    ? [currentMembership.plan, ...plans]
    : plans;

  function choosePlan(plan: Plan) {
    setReference("");
    setFile(null);
    setSubmitted(false);
    setSelected(plan);
  }

  async function submitProof() {
    if (!selectedPlan || !file || !reference.trim()) {
      toast.error("Enter a payment reference and upload a screenshot.");
      return;
    }
    const form = new FormData();
    form.set("category", "membership-upgrade");
    form.set("amount", String(selectedPlan.price_ngn));
    form.set("catalogItemId", selectedPlan.id);
    form.set("catalogItemName", selectedPlan.plan_name);
    form.set("paymentReference", reference.trim());
    form.set("proof", file);
    setSubmitting(true);
    try {
      const response = await fetch("/api/payments/create", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) {
        toast.error(body.detail ?? body.error ?? "Could not submit payment proof");
        return;
      }
      if (body.submission) {
        const payment: Payment = {
          id: body.submission.id,
          plan_id: body.submission.plan_id,
          amount_ngn: Number(body.submission.amount_ngn),
          payment_reference: body.submission.payment_reference,
          status: body.submission.status,
          admin_note: "",
          created_at: body.submission.created_at,
          plan: { plan_name: selectedPlan.plan_name, plan_code: selectedPlan.plan_code },
        };
        setPayments((current) => [payment, ...current.filter((item) => item.id !== payment.id)]);
        setPaymentsError("");
        setPaymentsLoading(false);
      }
      setSubmitted(true);
      setSelected(null);
      toast.success("Payment proof submitted for admin review");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit payment proof");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Membership</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Choose your membership plan</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Compare plan features, price, and duration before making a choice.</p>
      </section>

      <div className="flex items-start gap-3 rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/10 p-4 text-sm text-slate-300">
        <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[#60A5FA]" />
        <p>Membership is separate from wallet earnings. Buying a plan does not guarantee a payout or release existing balances.</p>
      </div>

      {submitted && (
        <div role="status" className="rounded-2xl border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-4 py-3 text-sm font-bold text-[#5df0c0]">
          Payment proof submitted for verification.
        </div>
      )}
      {catalogError && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{catalogError}</p>}
      {membershipError && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Could not verify your active membership. Refresh this page before choosing a plan.</p>}
      {paymentsError && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Could not verify submitted membership payments. Refresh this page before choosing a plan.</p>}
      {currentMembership && <div className="rounded-2xl border border-[#14E5A5]/25 bg-[#14E5A5]/10 p-4 text-sm text-[#c8fff0]"><span className="font-black">Active plan:</span> {currentMembership.plan_name} · {currentMembership.duration_days} days · {currentMembership.amount_paid_ngn === null ? "Payment amount unavailable" : `₦${currentMembership.amount_paid_ngn.toLocaleString("en-NG")} paid`}{currentMembership.expires_at ? ` · expires ${new Date(currentMembership.expires_at).toLocaleDateString("en-NG")}` : ""}</div>}

      <section className="grid gap-4 md:grid-cols-2">
        {displayedPlans.map((plan) => {
          const isPopular = plan.plan_name === "Gold";
          const isActivePlan = plan.id === currentMembership?.plan_id;
          const planPayments = payments.filter((payment) => payment.plan_id === plan.id);
          const hasPendingPayment = planPayments.some((payment) => ["pending", "under_review", "under-review"].includes(payment.status.toLowerCase()));
          const isRejected = !hasPendingPayment && planPayments[0]?.status.toLowerCase() === "rejected";
          return (
            <Card key={plan.id} className={`relative rounded-3xl border bg-[#0B1E3F]/90 p-5 shadow-sm transition sm:p-6 ${isActivePlan ? "border-[#14E5A5]/50" : isPopular ? "border-[#FBBF24]/45 hover:-translate-y-0.5" : "border-[#1E4A7A]/70 hover:-translate-y-0.5"}`}>
              <CardContent className="p-0">
                {isActivePlan
                  ? <Badge className="absolute right-4 top-4 border border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]">ACTIVE PLAN</Badge>
                  : hasPendingPayment
                    ? <Badge className="absolute right-4 top-4 border border-amber-400/20 bg-amber-400/10 text-amber-300">UNDER REVIEW</Badge>
                    : isRejected
                      ? <Badge className="absolute right-4 top-4 border border-red-400/20 bg-red-400/10 text-red-300">REJECTED</Badge>
                      : isPopular && <Badge className="absolute right-4 top-4 border border-[#FBBF24]/20 bg-[#F59E0B]/10 text-[#FBBF24]">POPULAR</Badge>}
                <div className={`grid h-11 w-11 place-items-center rounded-xl ${isPopular ? "bg-[#F59E0B]/10 text-[#FBBF24]" : "bg-[#2563EB]/15 text-[#60A5FA]"}`}><Crown size={21} /></div>
                <h2 className="mt-4 text-xl font-black text-white">{plan.plan_name}</h2>
                <p className="mt-2 text-3xl font-black text-white">{plan.price_ngn > 0 ? `₦${Number(plan.price_ngn).toLocaleString("en-NG")}` : "Price not configured"}</p>
                <p className="mt-1 text-xs font-bold text-slate-400">{plan.duration_days} days</p>
                {plan.description && <p className="mt-2 text-sm leading-5 text-slate-400">{plan.description}</p>}
                <div className="my-5 border-t border-[#1E4A7A]/60" />
                <ul className="space-y-3">
                  {(Array.isArray(plan.benefits) ? plan.benefits : []).map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2.5 text-sm text-slate-300">
                      <Check size={17} className="mt-0.5 shrink-0 text-[#14E5A5]" />{benefit}
                    </li>
                  ))}
                </ul>
                <Button disabled={isActivePlan || hasPendingPayment || membershipLoading || paymentsLoading || Boolean(membershipError) || Boolean(paymentsError) || plan.price_ngn <= 0} onClick={() => choosePlan(plan)} className={`mt-6 h-11 w-full font-black disabled:opacity-50 ${isActivePlan || hasPendingPayment ? "bg-[#1E4A7A] text-white hover:bg-[#1E4A7A]" : "bg-[#14E5A5] text-[#020B1A] hover:bg-[#2ff0b6]"}`}>
                  {isActivePlan ? "Active Plan" : hasPendingPayment ? "Submitted" : membershipLoading || paymentsLoading ? "Checking membership…" : membershipError || paymentsError ? "Status unavailable" : plan.price_ngn > 0 ? `Choose ${plan.plan_name}` : "Contact support to configure price"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
        {!displayedPlans.length && !catalogError && <p className="col-span-full rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-8 text-center text-sm text-slate-400">Loading membership plans…</p>}
        {!displayedPlans.length && catalogError && <p className="col-span-full rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-8 text-center text-sm text-slate-400">Membership plans are unavailable. Please try again later.</p>}
      </section>

      {payments.length > 0 && <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5"><h2 className="font-black text-white">Upgrade payment status</h2><div className="mt-3 divide-y divide-[#1E4A7A]/50">{payments.map((payment)=><article key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-bold text-white">{payment.plan?.plan_name??"Membership payment"}</p><p className="text-xs text-slate-400">{payment.payment_reference} · {new Date(payment.created_at).toLocaleDateString()}</p>{payment.admin_note && <p className="mt-1 text-xs text-amber-300">{payment.admin_note}</p>}</div><div className="text-right"><p className="text-sm font-black text-white">₦{Number(payment.amount_ngn).toLocaleString("en-NG")}</p><p className="text-xs capitalize text-slate-400">{payment.status.replaceAll("_", " ")}</p></div></article>)}</div></section>}

      <p className="text-xs text-slate-400">Questions? <Link className="font-bold text-[#14E5A5] underline underline-offset-4 hover:text-[#5df0c0]" href="/support">Contact support</Link> before purchasing.</p>

      <Dialog open={Boolean(selectedPlan)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border border-[#1E4A7A] bg-[#0B1E3F] p-0 text-white sm:max-w-xl">
          {selectedPlan && (
            <>
              <div className="border-b border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 pr-14 sm:p-6">
                <DialogHeader>
                  <DialogTitle className="text-xl font-black text-white">Submit upgrade payment</DialogTitle>
                  <DialogDescription className="mt-1 text-slate-400">Review your selected plan and provide your transfer details for verification.</DialogDescription>
                </DialogHeader>
                <button onClick={() => setSelected(null)} aria-label="Close upgrade dialog" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-xl border border-[#1E4A7A] text-slate-300 transition hover:bg-white/5 hover:text-white">
                  <X size={18} />
                </button>
                <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-[#1E4A7A]/70 bg-[#07172f]/70 p-3 sm:p-4">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Plan</p><p className="mt-1 text-xs font-black text-white sm:text-sm">{selectedPlan.plan_name}</p></div>
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Amount</p><p className="mt-1 text-xs font-black text-[#14E5A5] sm:text-sm">₦{Number(selectedPlan.price_ngn).toLocaleString("en-NG")}</p></div>
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Duration</p><p className="mt-1 text-xs font-black text-white sm:text-sm">{selectedPlan.duration_days} days</p></div>
                </div>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h3 className="text-sm font-black text-white">Transfer to an official account</h3>
                  {accounts.length ? (
                    <div className="mt-3 space-y-3">
                      {accounts.map((account) => (
                        <div key={account.account_number} className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172f] p-4 text-sm">
                          <p className="font-black text-white">{account.bank_name}</p>
                          <p className="mt-1 text-slate-300">{account.account_name} <span className="text-slate-500">·</span> {account.account_number}</p>
                          <p className="mt-1 text-xs text-slate-500">{account.payment_purpose}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-200">Official membership payment accounts have not been configured yet.</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="upgrade-payment-reference" className="text-xs font-bold text-slate-300">Payment reference</Label>
                    <Input id="upgrade-payment-reference" className="mt-2 border-[#1E4A7A] bg-[#07172f] text-white" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank transfer reference" />
                  </div>
                  <div>
                    <Label htmlFor="upgrade-payment-proof" className="text-xs font-bold text-slate-300">Payment screenshot</Label>
                    <label htmlFor="upgrade-payment-proof" className="mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#1E4A7A] bg-[#07172f] px-3 py-2 text-center text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/50">
                      <Upload size={17} className="shrink-0 text-[#14E5A5]" />
                      <span className="max-w-[180px] truncate">{file?.name ?? "Choose image or PDF"}</span>
                      <input id="upgrade-payment-proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                    </label>
                  </div>
                </div>
                <Button onClick={submitProof} disabled={submitting} className="h-11 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6] disabled:opacity-60">
                  {submitting ? "Submitting…" : "Submit for verification"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
