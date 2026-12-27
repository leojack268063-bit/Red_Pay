"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, Check, CircleDollarSign, Clock3, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { formatNgn, type InvestmentOrder } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

type CustomerProfile = { id: string; full_name: string; username: string | null };
type ActionMode = "approve" | "reject" | "settle" | null;
const PROOF_BUCKET = "investment-proofs";

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export default function AdminInvestmentOrdersPage() {
  const client = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState<InvestmentOrder[]>([]);
  const [profiles, setProfiles] = useState<Record<string, CustomerProfile>>({});
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileWarning, setProfileWarning] = useState("");
  const [activeOrder, setActiveOrder] = useState<InvestmentOrder | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>(null);
  const [note, setNote] = useState("");
  const [actualReturn, setActualReturn] = useState("");
  const [creditWallet, setCreditWallet] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [signedProofUrl, setSignedProofUrl] = useState("");

  const loadOrders = useCallback(async () => {
    if (!client) return;
    const { data, error: loadError } = await client
      .from("investment_orders")
      .select("*")
      .order("created_at", { ascending: false });
    if (loadError) {
      console.error("[Admin investment orders] Failed to load orders", loadError);
      setError(loadError.message);
      setLoading(false);
      return;
    }

    const loadedOrders = (data ?? []) as InvestmentOrder[];
    setOrders(loadedOrders);
    setError("");

    const userIds = [...new Set(loadedOrders.map((order) => order.user_id))];
    if (!userIds.length) {
      setProfiles({});
      setProfileWarning("");
      setLoading(false);
      return;
    }
    const { data: profileData, error: profileError } = await client
      .from("profiles")
      .select("id,full_name,username")
      .in("id", userIds);
    if (profileError) {
      console.error("[Admin investment orders] Failed to load customer profiles", profileError);
      setProfileWarning("Customer profile details could not be loaded; user IDs are shown instead.");
    } else {
      setProfiles(Object.fromEntries((profileData ?? []).map((profile) => [profile.id, profile as CustomerProfile])));
      setProfileWarning("");
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadOrders);
  }, [loadOrders]);

  function openAction(order: InvestmentOrder, mode: Exclude<ActionMode, null>) {
    setActiveOrder(order);
    setActionMode(mode);
    setNote("");
    setActualReturn(order.actual_return_ngn == null ? "" : String(order.actual_return_ngn));
    setCreditWallet(true);
  }

  async function submitAction() {
    if (!client || !activeOrder || !actionMode) return;
    if (actionMode === "settle") {
      const returnAmount = Number(actualReturn);
      if (!Number.isFinite(returnAmount) || returnAmount < 0) {
        toast.error("Enter a valid non-negative actual return amount.");
        return;
      }
    }

    setProcessingId(activeOrder.id);
    try {
      if (actionMode === "approve" || actionMode === "reject") {
        const { error: rpcError } = await client.rpc("admin_review_investment_order", {
          p_order_id: activeOrder.id,
          p_approve: actionMode === "approve",
          p_note: note.trim() || null,
        });
        if (rpcError) throw rpcError;
        toast.success(actionMode === "approve" ? "Investment payment approved." : "Investment payment rejected.");
      } else {
        const { error: rpcError } = await client.rpc("admin_settle_investment_order", {
          p_order_id: activeOrder.id,
          p_actual_return_ngn: Number(actualReturn),
          p_credit_wallet: creditWallet,
          p_note: note.trim() || null,
        });
        if (rpcError) throw rpcError;
        toast.success("Investment order settlement saved.");
      }

      setActiveOrder(null);
      setActionMode(null);
      await loadOrders();
    } catch (actionError) {
      console.error("[Admin investment orders] Failed to review or settle order", actionError);
      toast.error(actionError instanceof Error ? actionError.message : "Could not update investment order.");
    } finally {
      setProcessingId(null);
    }
  }

  async function openProof(order: InvestmentOrder) {
    if (!client || !order.payment_proof_path) return;
    const { data, error: signedUrlError } = await client.storage
      .from(PROOF_BUCKET)
      .createSignedUrl(order.payment_proof_path, 300);
    if (signedUrlError) {
      console.error("[Admin investment orders] Failed to create private proof link", signedUrlError);
      toast.error(signedUrlError.message);
      return;
    }
    setSignedProofUrl(data.signedUrl);
  }

  const displayedOrders = filter === "all" ? orders : orders.filter((order) => order.status === filter);
  const pendingCount = orders.filter((order) => order.status === "payment_submitted").length;
  const activeCount = orders.filter((order) => order.status === "active").length;

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">Investments</p>
        <h1 className="mt-1 text-2xl font-black text-white">Investment Orders</h1>
        <p className="mt-1 text-sm text-slate-400">Review private payment proofs and settle active orders.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">All orders</p><p className="mt-2 text-2xl font-black text-white">{orders.length}</p></div>
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4"><p className="text-xs font-bold uppercase tracking-wider text-amber-200/60">Awaiting review</p><p className="mt-2 text-2xl font-black text-amber-200">{pendingCount}</p></div>
        <div className="rounded-2xl border border-[#14E5A5]/20 bg-[#14E5A5]/[0.05] p-4"><p className="text-xs font-bold uppercase tracking-wider text-[#14E5A5]/60">Active orders</p><p className="mt-2 text-2xl font-black text-[#14E5A5]">{activeCount}</p></div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
      {profileWarning && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-xs text-amber-100/80">{profileWarning}</p>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-white">Order queue</h2>
          <label className="flex items-center gap-2 text-sm text-slate-400">Filter
            <select value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-lg border border-[#1E4A7A]/60 bg-[#04142E] px-3 py-2 text-sm text-white">
              <option value="all">All statuses</option>
              <option value="awaiting_payment">Awaiting payment</option>
              <option value="payment_submitted">Awaiting review</option>
              <option value="active">Active</option>
              <option value="rejected">Rejected</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        </div>
        {loading ? <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-5 text-sm text-slate-400">Loading investment orders…</p> : displayedOrders.length ? displayedOrders.map((order) => {
          const profile = profiles[order.user_id];
          const isProcessing = processingId === order.id;
          return (
            <article key={order.id} className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-black text-white">{order.plan_name}</h3>
                  <p className="mt-1 text-sm text-slate-300">{profile?.full_name ?? "Customer"}{profile?.username ? ` · @${profile.username}` : ""}</p>
                  <p className="mt-1 break-all text-[10px] text-slate-500">{order.user_id}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${order.status === "active" ? "bg-[#14E5A5]/10 text-[#14E5A5]" : order.status === "rejected" || order.status === "cancelled" ? "bg-red-400/10 text-red-300" : order.status === "payment_submitted" ? "bg-amber-400/10 text-amber-200" : "bg-slate-700/40 text-slate-300"}`}>{statusLabel(order.status)}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Principal</p><p className="mt-1 text-sm font-black text-white">{formatNgn(order.principal_ngn)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Projected return</p><p className="mt-1 text-sm font-black text-[#14E5A5]">{formatNgn(order.projected_return_ngn)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Payment reference</p><p className="mt-1 break-all text-sm font-bold text-white">{order.payment_reference || "—"}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Submitted</p><p className="mt-1 text-sm font-bold text-white">{new Date(order.created_at).toLocaleString()}</p></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {order.payment_proof_path && <Button size="sm" variant="outline" onClick={() => void openProof(order)}><ArrowDownToLine size={14} className="mr-1.5" />View private proof</Button>}
                {order.status === "payment_submitted" && <>
                  <Button size="sm" onClick={() => openAction(order, "approve")} disabled={isProcessing} className="bg-[#14E5A5] font-black text-[#020B1A]"><Check size={14} className="mr-1.5" />Approve &amp; activate</Button>
                  <Button size="sm" variant="destructive" onClick={() => openAction(order, "reject")} disabled={isProcessing}><X size={14} className="mr-1.5" />Reject</Button>
                </>}
                {order.status === "active" && <Button size="sm" onClick={() => openAction(order, "settle")} disabled={isProcessing} className="bg-[#2563EB] font-black text-white"><CircleDollarSign size={14} className="mr-1.5" />Settle order</Button>}
              </div>
              {(order.starts_at || order.matures_at || order.settled_at) && <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span><Clock3 size={13} className="mr-1 inline" />{order.starts_at ? `Started ${new Date(order.starts_at).toLocaleDateString()}` : "Not started"}</span>{order.matures_at && <span>Matures {new Date(order.matures_at).toLocaleDateString()}</span>}{order.settled_at && <span>Settled {new Date(order.settled_at).toLocaleDateString()} · actual return {formatNgn(order.actual_return_ngn)}</span>}</p>}
              {order.admin_note && <p className="mt-3 rounded-xl border border-[#1E4A7A]/40 bg-[#020B1A]/60 p-3 text-xs leading-5 text-slate-300"><strong className="text-white">Admin note:</strong> {order.admin_note}</p>}
            </article>
          );
        }) : <p className="rounded-2xl border border-dashed border-[#1E4A7A]/60 p-8 text-center text-sm text-slate-400">No {filter === "all" ? "" : `${statusLabel(filter)} `}orders found.</p>}
      </section>

      <Dialog open={actionMode !== null} onOpenChange={(open) => { if (!open && !processingId) { setActionMode(null); setActiveOrder(null); } }}>
        <DialogContent className="border-[#1E4A7A] bg-[#04142E] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{actionMode === "approve" ? "Approve payment" : actionMode === "reject" ? "Reject payment" : "Settle investment"}</DialogTitle>
            <DialogDescription className="text-slate-400">{activeOrder?.plan_name}{activeOrder ? ` · ${formatNgn(activeOrder.principal_ngn)}` : ""}</DialogDescription>
          </DialogHeader>
          {actionMode && activeOrder && <div className="space-y-4">
            {actionMode === "settle" ? <>
              <div><Label htmlFor="actual-return">Actual return (₦)</Label><Input id="actual-return" inputMode="decimal" value={actualReturn} onChange={(event) => setActualReturn(event.target.value.replace(/[^\d.]/g, ""))} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#1E4A7A]/50 bg-[#020B1A]/60 p-3 text-sm text-slate-300"><input type="checkbox" checked={creditWallet} onChange={(event) => setCreditWallet(event.target.checked)} className="mt-0.5 size-4 accent-[#14E5A5]" /><span><strong className="text-white">Credit customer wallet</strong><span className="mt-1 block text-xs text-slate-500">Let the settlement RPC credit the actual return to the customer’s wallet.</span></span></label>
            </> : <p className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-sm leading-5 text-amber-100/80"><ShieldCheck size={17} className="mt-0.5 shrink-0" />{actionMode === "approve" ? "Approval activates this investment order after the payment has been verified." : "Rejection records the review decision and note for the customer."}</p>}
            <div><Label htmlFor="order-note">{actionMode === "settle" ? "Settlement note" : "Review note"}</Label><Textarea id="order-note" value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 min-h-20 border-[#1E4A7A]/60 bg-[#020B1A] text-white" placeholder="Optional note for the customer" /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setActionMode(null); setActiveOrder(null); }} disabled={processingId !== null}>Cancel</Button><Button onClick={() => void submitAction()} disabled={processingId !== null} className={actionMode === "reject" ? "bg-red-600 text-white" : "bg-[#14E5A5] font-black text-[#020B1A]"}>{processingId ? "Saving…" : actionMode === "approve" ? "Approve payment" : actionMode === "reject" ? "Reject payment" : "Settle order"}</Button></div>
          </div>}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(signedProofUrl)} onOpenChange={(open) => { if (!open) setSignedProofUrl(""); }}>
        <DialogContent className="border-[#1E4A7A] bg-[#04142E] text-white sm:max-w-lg">
          <DialogHeader><DialogTitle>Private payment proof</DialogTitle><DialogDescription className="text-slate-400">This temporary link expires after five minutes.</DialogDescription></DialogHeader>
          {signedProofUrl && <a href={signedProofUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#14E5A5] px-4 py-3 text-sm font-black text-[#020B1A]"><ArrowDownToLine size={16} />Open receipt in a new tab</a>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
