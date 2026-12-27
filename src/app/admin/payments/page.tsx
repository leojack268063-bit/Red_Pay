"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Submission = {
  id: string;
  user_id: string;
  plan_id: string;
  amount_ngn: number;
  payment_method: string;
  payment_reference: string;
  receipt_path: string | null;
  receipt_signed_url: string | null;
  status: string;
  payment_type: "membership" | "access-key";
  admin_note: string;
  created_at: string;
  plan: { plan_name: string; plan_code: string } | null;
  profile: { full_name: string; username: string | null } | null;
};

const money = (amount: number) => `₦${Number(amount ?? 0).toLocaleString("en-NG")}`;

export default function AdminPayments() {
  const [items, setItems] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPayments() {
      try {
        const response = await fetch("/api/admin/payments", { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load payment submissions");
        setItems(body.submissions ?? []);
        setError("");
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load payment submissions");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadPayments();
    return () => controller.abort();
  }, []);

  async function decide(id: string, paymentType: Submission["payment_type"], decision: "approved" | "rejected") {
    const requestKey = `${paymentType}:${id}`;
    setProcessingId(requestKey);
    try {
      const response = await fetch("/api/admin/payments/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: id, paymentType, decision }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail ?? body.error ?? "Could not update payment");
      setItems((current) => current.map((item) =>
        item.id === id && item.payment_type === paymentType ? { ...item, status: decision } : item,
      ));
      toast.success(
        decision === "rejected"
          ? "Payment rejected"
          : paymentType === "access-key"
            ? "Key payment approved and key generated"
            : "Payment approved and membership activated",
      );
    } catch (decisionError: unknown) {
      toast.error(decisionError instanceof Error ? decisionError.message : "Could not update payment");
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Verification</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Membership &amp; Access Key Payments</h1>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Plan / key</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Receipt</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const reviewable = item.status === "under_review" || item.status === "pending";
              const requestKey = `${item.payment_type}:${item.id}`;
              return (
                <TableRow key={requestKey}>
                  <TableCell>
                    <p className="font-bold text-[#132238]">{item.profile?.full_name ?? "User"}</p>
                    <p className="text-xs text-slate-400">{item.profile?.username ? `@${item.profile.username} · ` : ""}{item.user_id}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-bold text-[#132238]">{item.plan?.plan_name ?? (item.payment_type === "access-key" ? "Access key" : "Membership plan")}</p>
                    <p className="text-xs text-slate-400">{item.plan?.plan_code ?? item.plan_id}</p>
                    <Badge className="mt-1" variant="outline">{item.payment_type === "access-key" ? "Access key" : "Membership"}</Badge>
                  </TableCell>
                  <TableCell>
                    <p className="font-bold">{item.payment_reference}</p>
                    <p className="text-xs text-slate-400">{item.payment_method.replaceAll("_", " ")} · {new Date(item.created_at).toLocaleDateString()}</p>
                  </TableCell>
                  <TableCell>{money(item.amount_ngn)}</TableCell>
                  <TableCell>
                    {item.receipt_signed_url
                      ? <a href={item.receipt_signed_url} target="_blank" rel="noreferrer" className="font-bold text-sky-700 underline">View receipt</a>
                      : "Unavailable"}
                  </TableCell>
                  <TableCell><Badge variant="outline">{item.status.replaceAll("_", " ")}</Badge></TableCell>
                  <TableCell className="text-right">
                    {reviewable && (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" onClick={() => void decide(item.id, item.payment_type, "approved")} disabled={processingId === requestKey || !item.receipt_signed_url} className="bg-emerald-600 text-white">
                          {processingId === requestKey ? "Saving…" : "Approve"}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void decide(item.id, item.payment_type, "rejected")} disabled={processingId === requestKey} className="text-red-600">Reject</Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {loading && <div className="py-12 text-center text-sm text-slate-400">Loading payment submissions…</div>}
        {!loading && !error && items.length === 0 && <div className="py-14 text-center text-sm text-slate-400">Payment queue is empty</div>}
      </section>
    </div>
  );
}
