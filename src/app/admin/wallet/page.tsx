"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type WalletSummary = {
  promotionalBalance: number;
  earnedBalance: number;
  pendingBalance: number;
  transactions: Array<{
    id: string;
    user_id: string;
    transaction_type: string;
    amount: number;
    description: string;
    reference: string;
    status: string;
    created_at: string;
  }>;
};

type PromotionalAccount = {
  id: string;
  full_name: string;
  username: string | null;
  email: string | null;
  promotionalBalance: number;
  earnedBalance: number;
  pendingBalance: number;
};

const money = (value: number) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`;

export default function AdminWallet() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [accounts, setAccounts] = useState<PromotionalAccount[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [balanceInput, setBalanceInput] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadWallet() {
      setError("");
      setLoading(true);
      try {
        const response = await fetch(`/api/admin/wallet?q=${encodeURIComponent(userSearch.trim())}`, {
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load wallet ledger");
        setWallet(body.wallet);
        setAccounts(body.accounts ?? []);
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) {
          console.error("[Admin wallet] Failed to load Supabase data", loadError);
          setError(loadError instanceof Error ? loadError.message : "Could not load wallet ledger");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    const timer = window.setTimeout(() => void loadWallet(), userSearch ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [userSearch]);

  const selectedAccount = accounts.find((account) => account.id === selectedUserId) ?? null;

  function selectAccount(userId: string) {
    setSelectedUserId(userId);
    const account = accounts.find((item) => item.id === userId);
    setBalanceInput(account ? String(account.promotionalBalance) : "");
  }

  async function savePromotionalBalance() {
    if (!selectedAccount) {
      toast.error("Select a user first");
      return;
    }

    const amount = Number(balanceInput);
    if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) / 100 !== amount) {
      toast.error("Enter a valid balance with up to two decimal places");
      return;
    }

    if (!window.confirm(
      `Set ${selectedAccount.full_name}'s promotional balance from ${money(selectedAccount.promotionalBalance)} to ${money(amount)}?`,
    )) return;

    setSaving(true);
    try {
      const response = await fetch("/api/admin/wallet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedAccount.id, promotionalBalance: amount }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not update promotional balance");

      const updatedBalance = Number(body.wallet.promotional_balance);
      const difference = updatedBalance - selectedAccount.promotionalBalance;
      setAccounts((current) =>
        current.map((account) =>
          account.id === selectedAccount.id ? { ...account, promotionalBalance: updatedBalance } : account,
        ),
      );
      setWallet((current) =>
        current ? { ...current, promotionalBalance: current.promotionalBalance + difference } : current,
      );
      setBalanceInput(String(updatedBalance));
      toast.success("Promotional balance updated");
    } catch (saveError: unknown) {
      toast.error(saveError instanceof Error ? saveError.message : "Could not update promotional balance");
    } finally {
      setSaving(false);
    }
  }

  const totals = wallet ? [
    ["Promotional balances", wallet.promotionalBalance],
    ["Earned balances", wallet.earnedBalance],
    ["Pending balances", wallet.pendingBalance],
  ] : [];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Ledger</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Wallet Management</h1>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
      {loading && <p className="text-sm text-slate-500">Loading live wallet data…</p>}

      <section className="grid gap-3 sm:grid-cols-3">
        {totals.map(([title, value]) => (
          <article key={String(title)} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold text-slate-400">{String(title)}</p>
            <p className="mt-2 text-2xl font-black text-[#132238]">{money(Number(value))}</p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">Set a user&apos;s promotional balance</h2>
        <p className="mt-1 text-sm text-slate-500">This replaces the selected user’s current promotional balance.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="wallet-user-search">Find a user</Label>
            <Input
              id="wallet-user-search"
              className="mt-2"
              value={userSearch}
              onChange={(event) => {
                setUserSearch(event.target.value);
                setSelectedUserId("");
                setBalanceInput("");
              }}
              placeholder="Search name, email or username"
            />
            <select
              aria-label="Select user"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#132238]"
              value={selectedUserId}
              onChange={(event) => selectAccount(event.target.value)}
            >
              <option value="">Select a user</option>
              {accounts.length === 0 && <option disabled>No matching users</option>}
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.full_name}{account.username ? ` (@${account.username})` : ""}{account.email ? ` · ${account.email}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="wallet-promotional-balance">Promotional balance (₦)</Label>
            <Input
              id="wallet-promotional-balance"
              className="mt-2"
              type="number"
              min="0"
              max="999999999999.99"
              step="0.01"
              value={balanceInput}
              onChange={(event) => setBalanceInput(event.target.value)}
              placeholder="50000"
            />
            {selectedAccount && (
              <p className="mt-2 text-xs text-slate-500">
                Current balance: {money(selectedAccount.promotionalBalance)}
              </p>
            )}
          </div>
        </div>
        <Button
          onClick={() => void savePromotionalBalance()}
          disabled={saving || loading || !selectedAccount}
          className="mt-4 bg-[#132238] text-white"
        >
          {saving ? "Saving…" : "Save promotional balance"}
        </Button>
        {selectedAccount && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ["Promotional", selectedAccount.promotionalBalance],
              ["Earned", selectedAccount.earnedBalance],
              ["Pending", selectedAccount.pendingBalance],
            ].map(([label, amount]) => (
              <div key={String(label)} className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-400">{String(label)} balance</p>
                <p className="mt-1 font-black text-[#132238]">{money(Number(amount))}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">Transaction ledger</h2>
        {wallet?.transactions.length ? (
          <div className="mt-4 divide-y">
            {wallet.transactions.map((transaction) => (
              <article key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#132238]">{transaction.description}</p>
                  <p className="text-xs text-slate-500">{transaction.reference} · User {transaction.user_id}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(transaction.created_at).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-[#132238]">{money(Number(transaction.amount))}</p>
                  <p className="text-xs capitalize text-slate-500">{transaction.status} · {transaction.transaction_type}</p>
                </div>
              </article>
            ))}
          </div>
        ) : wallet && <p className="mt-3 text-sm text-slate-400">No wallet transactions have been recorded.</p>}
      </section>
    </div>
  );
}
