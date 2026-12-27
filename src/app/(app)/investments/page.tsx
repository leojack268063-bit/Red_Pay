"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, Building2, CircleCheck, Clock3, ShieldCheck, Upload, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { formatNgn, validInvestmentPlan, type InvestmentOrder, type InvestmentPlan } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

type PaymentAccount = { account_name: string; bank_name: string; account_number: string; payment_purpose: string };
const PROOF_BUCKET = "investment-proofs";

function requestTokenFor(userId: string, planId: string) {
  const key = `redpay:investment-order:${userId}:${planId}`;
  let token = window.sessionStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    window.sessionStorage.setItem(key, token);
  }
  return { key, token };
}

function proofObjectPath(userId: string, orderId: string, file: File) {
  const extension = file.name.split(".").pop()?.replace(/[^\w]/g, "").toLowerCase() || "proof";
  return `${userId}/${orderId}/${crypto.randomUUID()}.${extension}`;
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export default function InvestmentsPage() {
  const client = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState("");
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [orders, setOrders] = useState<InvestmentOrder[]>([]);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<InvestmentOrder | null>(null);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [uploadedProofPath, setUploadedProofPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingPlanId, setCreatingPlanId] = useState<string | null>(null);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [signedProofUrl, setSignedProofUrl] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    if (!client) return;
    const [userResult, plansResult, ordersResult] = await Promise.all([
      client.auth.getUser(),
      client.from("investment_plans").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
      client.from("investment_orders").select("*").order("created_at", { ascending: false }),
    ]);

    const loadError = userResult.error ?? plansResult.error ?? ordersResult.error;
    if (loadError) {
      console.error("[Investments] Failed to load account or investment data", loadError);
      setError(loadError.message);
      setLoading(false);
      return;
    }
    if (!userResult.data.user) {
      setError("Sign in again to view your investments.");
      setLoading(false);
      return;
    }

    setUserId(userResult.data.user.id);
    setPlans((plansResult.data ?? []) as InvestmentPlan[]);
    setOrders((ordersResult.data ?? []) as InvestmentOrder[]);
    setError("");

    try {
      const response = await fetch("/api/bank-accounts");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load payment accounts.");
      setAccounts(body.accounts ?? []);
    } catch (accountError) {
      console.error("[Investments] Failed to load payment accounts", accountError);
      setError(accountError instanceof Error ? accountError.message : "Could not load payment accounts.");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function createOrder(plan: InvestmentPlan) {
    if (!client || !userId || !validInvestmentPlan(plan)) {
      toast.error("This investment plan is not currently available.");
      return;
    }

    setCreatingPlanId(plan.id);
    try {
      const { key, token } = requestTokenFor(userId, plan.id);
      const { error: rpcError } = await client.rpc("create_investment_order", {
        p_plan_id: plan.id,
        p_request_token: token,
      });
      if (rpcError) throw rpcError;

      const { data: order, error: orderError } = await client
        .from("investment_orders")
        .select("*")
        .eq("request_token", token)
        .single();
      if (orderError) throw orderError;
      window.sessionStorage.removeItem(key);
      const createdOrder = order as InvestmentOrder;
      setOrders((current) => [createdOrder, ...current.filter((item) => item.id !== createdOrder.id)]);
      setSelectedOrder(createdOrder);
      setReference("");
      setProof(null);
      setUploadedProofPath(null);
      toast.success("Investment order created. Complete the bank transfer to submit your proof.");
    } catch (createError) {
      console.error("[Investments] Failed to create investment order", createError);
      toast.error(createError instanceof Error ? createError.message : "Could not create investment order.");
    } finally {
      setCreatingPlanId(null);
    }
  }

  async function submitPaymentProof() {
    if (!client || !selectedOrder || !userId || !proof || !reference.trim()) {
      toast.error("Choose a proof file and enter the payment reference.");
      return;
    }
    if (!(proof.type.startsWith("image/") || proof.type === "application/pdf")) {
    toast.error("Upload an image or PDF payment proof.");
    return;
    }

    setSubmittingProof(true);
    try {
      let proofPath = uploadedProofPath;
      if (!proofPath) {
        proofPath = proofObjectPath(userId, selectedOrder.id, proof);
        const { data: signedUpload, error: signedUploadError } = await client.storage
          .from(PROOF_BUCKET)
          .createSignedUploadUrl(proofPath);
        if (signedUploadError) throw signedUploadError;
        const { error: uploadError } = await client.storage
          .from(PROOF_BUCKET)
          .uploadToSignedUrl(proofPath, signedUpload.token, proof, {
            contentType: proof.type || "application/octet-stream",
            upsert: false,
          });
        if (uploadError) throw uploadError;
        setUploadedProofPath(proofPath);
      }

      const { error: submitError } = await client.rpc("submit_investment_payment_proof", {
        p_order_id: selectedOrder.id,
        p_proof_path: proofPath,
        p_payment_reference: reference.trim(),
      });
      if (submitError) throw submitError;

      setSelectedOrder(null);
      setReference("");
      setProof(null);
      setUploadedProofPath(null);
      toast.success("Payment proof submitted for admin review.");
      await loadData();
    } catch (submitError) {
      console.error("[Investments] Failed to submit investment payment proof", submitError);
      toast.error(submitError instanceof Error ? submitError.message : "Could not submit payment proof.");
    } finally {
      setSubmittingProof(false);
    }
  }

  async function openProof(order: InvestmentOrder) {
    if (!client || !order.payment_proof_path) return;
    const { data, error: signedUrlError } = await client.storage
      .from(PROOF_BUCKET)
      .createSignedUrl(order.payment_proof_path, 60);
    if (signedUrlError) {
      console.error("[Investments] Failed to create private proof link", signedUrlError);
      toast.error(signedUrlError.message);
      return;
    }
    setSignedProofUrl(data.signedUrl);
  }

  const availablePlans = plans.filter(validInvestmentPlan);
  const pendingOrders = orders.filter((order) => order.status === "awaiting_payment");

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Grow with RedPay</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Investment plans</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Review each plan’s amount, projected return, and duration. Payment is confirmed by an administrator before an order becomes active.</p>
      </header>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-sm leading-6 text-amber-100/80">
        <ShieldCheck size={19} className="mt-0.5 shrink-0 text-amber-300" />
        <p>Projected returns are estimates, not guarantees. Read the plan’s risk disclosure carefully and only invest what you can afford to risk.</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}

      <section>
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-black text-white">Available plans</h2><span className="text-xs text-slate-400">{availablePlans.length} active</span></div>
        {loading ? <p className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-6 text-sm text-slate-400">Loading investment plans…</p> : availablePlans.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {availablePlans.map((plan) => {
              const principal = Number(plan.investment_amount_ngn);
              const projectedReturn = principal * Number(plan.projected_return_percent) / 100;
              return (
                <article key={plan.id} className="flex flex-col rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5 shadow-lg shadow-black/10">
                  <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-wider text-[#14E5A5]">Fixed plan</p><h3 className="mt-2 text-lg font-black text-white">{plan.name}</h3></div><span className="rounded-xl bg-[#14E5A5]/10 px-3 py-2 text-sm font-black text-[#14E5A5]">{Number(plan.projected_return_percent)}%</span></div>
                  {plan.description && <p className="mt-3 text-sm leading-5 text-slate-400">{plan.description}</p>}
                  <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#1E4A7A]/40 bg-[#020B1A]/60 p-3">
                    <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Amount</dt><dd className="mt-1 text-sm font-black text-white">{formatNgn(principal)}</dd></div>
                    <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Duration</dt><dd className="mt-1 text-sm font-black text-white">{plan.duration_days} days</dd></div>
                    <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Est. return</dt><dd className="mt-1 text-sm font-black text-[#14E5A5]">{formatNgn(projectedReturn)}</dd></div>
                    <div><dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Est. total</dt><dd className="mt-1 text-sm font-black text-white">{formatNgn(principal + projectedReturn)}</dd></div>
                  </dl>
                  {plan.risk_disclosure && <p className="mt-4 text-xs leading-5 text-slate-500">{plan.risk_disclosure}</p>}
                  <Button onClick={() => void createOrder(plan)} disabled={creatingPlanId !== null} className="mt-5 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]">{creatingPlanId === plan.id ? "Creating order…" : "Choose this plan"}</Button>
                </article>
              );
            })}
          </div>
        ) : !error ? <div className="rounded-2xl border border-dashed border-[#1E4A7A]/60 px-5 py-9 text-center text-sm text-slate-400">No active investment plans are available right now.</div> : null}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black text-white">Your investment history</h2><span className="text-xs text-slate-400">{orders.length} {orders.length === 1 ? "order" : "orders"}</span></div>
        {pendingOrders.length > 0 && <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-sm text-amber-100/80"><Clock3 size={15} className="mr-2 inline" />You have {pendingOrders.length} order{pendingOrders.length === 1 ? "" : "s"} awaiting payment proof.</p>}
        {!loading && orders.length === 0 && <p className="rounded-2xl border border-dashed border-[#1E4A7A]/60 px-5 py-8 text-center text-sm text-slate-400">Your investment orders will appear here.</p>}
        {orders.map((order) => (
          <article key={order.id} className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="font-black text-white">{order.plan_name}</h3><p className="mt-1 text-xs text-slate-500">Created {new Date(order.created_at).toLocaleString()}</p></div>
              <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${order.status === "active" ? "bg-[#14E5A5]/10 text-[#14E5A5]" : order.status === "rejected" || order.status === "cancelled" ? "bg-red-400/10 text-red-300" : "bg-amber-400/10 text-amber-200"}`}>{statusLabel(order.status)}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><p className="text-[10px] font-bold uppercase text-slate-500">Principal</p><p className="mt-1 text-sm font-black text-white">{formatNgn(order.principal_ngn)}</p></div>
              <div><p className="text-[10px] font-bold uppercase text-slate-500">Projected return</p><p className="mt-1 text-sm font-black text-[#14E5A5]">{formatNgn(order.projected_return_ngn)}</p></div>
              <div><p className="text-[10px] font-bold uppercase text-slate-500">Duration</p><p className="mt-1 text-sm font-black text-white">{order.duration_days} days</p></div>
              <div><p className="text-[10px] font-bold uppercase text-slate-500">Matures</p><p className="mt-1 text-sm font-black text-white">{order.matures_at ? new Date(order.matures_at).toLocaleDateString() : "After approval"}</p></div>
            </div>
            {order.status === "awaiting_payment" && (
              <Button size="sm" onClick={() => { setSelectedOrder(order); setReference(""); setProof(null); setUploadedProofPath(null); }} className="mt-4 bg-[#14E5A5] font-black text-[#020B1A]"><Upload size={14} className="mr-2" />Submit payment proof</Button>
            )}
            {order.status === "payment_submitted" && order.payment_proof_path && <Button size="sm" variant="outline" onClick={() => void openProof(order)} className="mt-4"><ArrowDownToLine size={14} className="mr-2" />View submitted proof</Button>}
            {order.status === "active" && order.starts_at && <p className="mt-4 flex items-center gap-2 text-xs text-[#14E5A5]"><CircleCheck size={15} />Active since {new Date(order.starts_at).toLocaleDateString()}</p>}
            {order.admin_note && <p className="mt-4 rounded-xl border border-[#1E4A7A]/40 bg-[#020B1A]/60 p-3 text-xs leading-5 text-slate-300"><strong className="text-white">Admin note:</strong> {order.admin_note}</p>}
          </article>
        ))}
      </section>

      <Dialog open={selectedOrder !== null} onOpenChange={(open) => { if (!open && !submittingProof) setSelectedOrder(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-[#1E4A7A] bg-[#04142E] text-white sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Submit investment payment proof</DialogTitle>
            <DialogDescription className="text-slate-400">Transfer the exact principal amount to an official RedPay account and submit your reference and proof.</DialogDescription>
          </DialogHeader>
          {selectedOrder && <div className="space-y-4">
            <div className="rounded-xl border border-[#1E4A7A]/50 bg-[#020B1A]/60 p-4">
              <p className="font-black text-white">{selectedOrder.plan_name}</p>
              <p className="mt-1 text-sm text-[#14E5A5]">Amount to pay: {formatNgn(selectedOrder.principal_ngn)}</p>
            </div>
            {accounts.length ? <div className="space-y-3 rounded-xl border border-[#1E4A7A]/50 bg-[#020B1A]/60 p-4">{accounts.map((account) => <div key={account.account_number}><p className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-400"><Building2 size={14} />{account.bank_name}</p><p className="mt-1 font-black text-white">{account.account_name}</p><p className="text-sm text-slate-300">{account.account_number}</p>{account.payment_purpose && <p className="mt-1 text-xs text-slate-500">{account.payment_purpose}</p>}</div>)}</div> : <p className="rounded-xl bg-amber-400/10 p-3 text-sm text-amber-200">Official payment accounts are not configured. Please try again later.</p>}
            <div><Label htmlFor="investment-reference">Payment reference</Label><Input id="investment-reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank transfer reference" className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
            <div><Label htmlFor="investment-proof">Payment screenshot or PDF</Label><Input id="investment-proof" type="file" accept="image/*,.pdf" onChange={(event) => { setProof(event.target.files?.[0] ?? null); setUploadedProofPath(null); }} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white file:text-slate-300" />{proof && <p className="mt-1 text-xs text-slate-500">{proof.name}</p>}</div>
            <p className="flex items-start gap-2 text-xs leading-5 text-slate-500"><WalletCards size={14} className="mt-0.5 shrink-0" />Proofs are stored privately and are only accessible to you and authorized administrators.</p>
            <Button onClick={() => void submitPaymentProof()} disabled={submittingProof || !accounts.length} className="w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]">{submittingProof ? "Submitting…" : "Submit for verification"}</Button>
          </div>}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(signedProofUrl)} onOpenChange={(open) => { if (!open) setSignedProofUrl(""); }}>
        <DialogContent className="border-[#1E4A7A] bg-[#04142E] text-white sm:max-w-lg">
          <DialogHeader><DialogTitle>Private payment proof</DialogTitle><DialogDescription className="text-slate-400">This temporary link expires after one minute.</DialogDescription></DialogHeader>
          {signedProofUrl && <a href={signedProofUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#14E5A5] px-4 py-3 text-sm font-black text-[#020B1A]"><ArrowDownToLine size={16} />Open proof in a new tab</a>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
