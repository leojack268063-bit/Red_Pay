"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

type FeeProof = {
  id: string;
  status: string;
  created_at: string;
  proof_signed_url: string | null;
};

type Withdrawal = {
  id: string;
  payout_reference: string | null;
  amount_ngn: number | string;
  fee_ngn: number | string;
  net_amount_ngn: number | string;
  status: string;
  profiles?: { full_name?: string | null; username?: string | null } | null;
  bank_account?: {
    account_name: string;
    account_number: string;
    bank_name: string;
  } | null;
  withdrawal_fee_proofs?: FeeProof[];
};

const money = (amount: number | string) =>
  `₦${Number(amount).toLocaleString("en-NG")}`;

async function fetchWithdrawalQueue(): Promise<Withdrawal[]> {
  const response = await fetch("/api/admin/withdrawals", { cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Could not load withdrawals");
  return body.withdrawals ?? [];
}

export default function AdminWithdrawals() {
  const [items, setItems] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setItems(await fetchWithdrawalQueue());
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not load withdrawals";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchWithdrawalQueue()
      .then((withdrawals) => {
        if (active) setItems(withdrawals);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message =
          error instanceof Error ? error.message : "Could not load withdrawals";
        setLoadError(message);
        toast.error(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function update(item: Withdrawal, nextStatus: string) {
    let reason: string | undefined;
    if (nextStatus === "rejected") {
      const enteredReason = window.prompt(
        "Why is this withdrawal being rejected? (Optional)",
      );
      if (enteredReason === null) return;
      reason = enteredReason.trim();
    } else if (
      nextStatus === "paid" &&
      !window.confirm(
        `Confirm ₦${Number(item.net_amount_ngn).toLocaleString("en-NG")} was paid to the listed bank account?`,
      )
    ) {
      return;
    }

    setWorkingId(item.id);
    try {
      const response = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: nextStatus, reason }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not update withdrawal");

      const savedStatus = body.withdrawal?.status ?? nextStatus.replace(/-/g, "_");
      setItems((rows) =>
        rows.map((row) =>
          row.id === item.id ? { ...row, status: savedStatus } : row,
        ),
      );
      toast.success(`Withdrawal marked ${savedStatus.replace(/_/g, " ")}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update withdrawal",
      );
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">
          Financial operations
        </p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Withdrawals</h1>
        <p className="mt-2 text-sm text-slate-500">
          Review each request, verify its separate fee receipt, and update the
          payout status. Rejected requests return their reserved earnings to the
          customer&apos;s wallet.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
        >
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Payout</TableHead>
              <TableHead>Separate fee</TableHead>
              <TableHead>Fee proof</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const status = item.status.toLowerCase().replace(/-/g, "_");
              const proofs = item.withdrawal_fee_proofs ?? [];
              const hasReviewableProof = proofs.some(
                (proof) =>
                  ["pending", "approved"].includes(proof.status) &&
                  Boolean(proof.proof_signed_url),
              );
              const isWorking = workingId === item.id;

              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-black text-[#132238]">
                      {item.profiles?.full_name || "Customer"}
                    </p>
                    {item.profiles?.username && (
                      <p className="text-xs text-slate-500">
                        @{item.profiles.username}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {item.payout_reference ?? item.id}
                  </TableCell>
                  <TableCell>
                    {item.bank_account ? (
                      <div className="min-w-40">
                        <p className="font-bold">{item.bank_account.bank_name}</p>
                        <p className="text-xs text-slate-500">
                          {item.bank_account.account_name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {item.bank_account.account_number}
                        </p>
                      </div>
                    ) : (
                      <span className="text-sm text-red-600">
                        Bank details unavailable
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-black text-emerald-700">
                    {money(item.net_amount_ngn)}
                  </TableCell>
                  <TableCell>
                    <p className="font-bold">{money(item.fee_ngn)}</p>
                    <p className="text-xs text-slate-500">
                      Requested {money(item.amount_ngn)}
                    </p>
                  </TableCell>
                  <TableCell>
                    {proofs.length ? (
                      <div className="space-y-1">
                        {proofs.map((proof) => (
                          <div key={proof.id}>
                            {proof.proof_signed_url ? (
                              <a
                                href={proof.proof_signed_url}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-sky-700 underline"
                              >
                                View receipt
                              </a>
                            ) : (
                              <span className="text-xs text-red-600">
                                Receipt unavailable
                              </span>
                            )}
                            <p className="text-xs capitalize text-slate-500">
                              {proof.status}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-sm text-slate-400">Not submitted</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {status.replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-48 flex-wrap justify-end gap-2">
                      {status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isWorking}
                          onClick={() => void update(item, "under-review")}
                        >
                          Review
                        </Button>
                      )}
                      {["pending", "under_review"].includes(status) && (
                        <Button
                          size="sm"
                          disabled={isWorking}
                          onClick={() => void update(item, "approved")}
                          className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Approve
                        </Button>
                      )}
                      {status === "approved" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isWorking}
                          onClick={() => void update(item, "processing")}
                        >
                          Start processing
                        </Button>
                      )}
                      {["approved", "processing"].includes(status) && (
                        <Button
                          size="sm"
                          disabled={isWorking || !hasReviewableProof}
                          onClick={() => void update(item, "paid")}
                          className="bg-[#132238] text-white"
                        >
                          Mark paid
                        </Button>
                      )}
                      {["pending", "under_review", "approved", "processing"].includes(
                        status,
                      ) && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isWorking}
                          onClick={() => void update(item, "rejected")}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!loading && items.length === 0 && !loadError && (
          <div className="py-14 text-center text-sm text-slate-400">
            No withdrawal requests
          </div>
        )}
        {loading && (
          <div className="py-14 text-center text-sm text-slate-400">
            Loading withdrawal requests…
          </div>
        )}
      </section>
    </div>
  );
}
