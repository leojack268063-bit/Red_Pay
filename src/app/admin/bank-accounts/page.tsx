
"use client";

import { useEffect, useState } from "react";
import { Building2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type BankAccount = {
  id: string;
  account_name: string;
  bank_name: string;
  account_number: string;
  payment_purpose: string;
  is_active: boolean;
  created_at?: string;
};

type AccountForm = {
  accountName: string;
  bankName: string;
  accountNumber: string;
  paymentPurpose: string;
};

const emptyForm: AccountForm = {
  accountName: "",
  bankName: "",
  accountNumber: "",
  paymentPurpose: "",
};

export default function AdminBankAccountsPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [form, setForm] = useState<AccountForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeCount = accounts.filter(
    (account) => account.is_active
  ).length;

  async function loadAccounts() {
    setLoadError("");

    try {
      const response = await fetch("/api/admin/bank-accounts", {
        cache: "no-store",
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error ?? "Could not load bank accounts"
        );
      }

      setAccounts(body.accounts ?? []);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not load bank accounts";

      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;

    async function fetchAccounts() {
      try {
        const response = await fetch("/api/admin/bank-accounts", {
          cache: "no-store",
        });

        const body = await response.json();

        if (!response.ok) {
          throw new Error(
            body.error ?? "Could not load bank accounts"
          );
        }

        if (mounted) {
          setAccounts(body.accounts ?? []);
          setLoadError("");
        }
      } catch (error) {
        if (mounted) {
          const message =
            error instanceof Error
              ? error.message
              : "Could not load bank accounts";

          setLoadError(message);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void fetchAccounts();

    return () => {
      mounted = false;
    };
  }, []);

  async function addAccount(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const accountName = form.accountName.trim();
    const bankName = form.bankName.trim();
    const accountNumber = form.accountNumber.trim();
    const paymentPurpose = form.paymentPurpose.trim();

    if (
      !accountName ||
      !bankName ||
      !paymentPurpose ||
      !/^\d{10}$/.test(accountNumber)
    ) {
      toast.error(
        "Enter all account details and a valid 10-digit account number."
      );
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/bank-accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountName,
          bankName,
          accountNumber,
          paymentPurpose,
          active: true,
        }),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error ?? "Could not add bank account"
        );
      }

      setAccounts((current) => [
        body.account,
        ...current,
      ]);

      setForm(emptyForm);

      toast.success("Bank account added successfully");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not add bank account"
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateAccount(
    account: BankAccount,
    updates: { active: boolean }
  ) {
    if (updatingId || deletingId) return;

    setUpdatingId(account.id);

    try {
      const response = await fetch("/api/admin/bank-accounts", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: account.id,
          ...updates,
        }),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error ?? "Could not update bank account"
        );
      }

      setAccounts((current) =>
        current.map((item) =>
          item.id === account.id
            ? body.account
            : item
        )
      );

      toast.success(
        `Account ${body.account.is_active ? "enabled" : "disabled"} successfully`
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update bank account"
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function deleteAccount(account: BankAccount) {
    if (updatingId || deletingId) return;

    const confirmed = window.confirm(
      `Delete the ${account.bank_name} account ending in ${account.account_number.slice(-4)}?`
    );

    if (!confirmed) return;

    setDeletingId(account.id);

    try {
      const response = await fetch(
        `/api/admin/bank-accounts?id=${encodeURIComponent(account.id)}`,
        {
          method: "DELETE",
        }
      );

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error ?? "Could not delete bank account"
        );
      }

      setAccounts((current) =>
        current.filter((item) => item.id !== account.id)
      );

      toast.success("Bank account deleted successfully");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete bank account"
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">
          Payments configuration
        </p>

        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">
          Bank Accounts
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
          Manage the official accounts shown to users when they submit
          payment proof.
        </p>
      </div>

      {/* Load Error */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm font-bold text-red-200"
        >
          <p>{loadError}</p>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              void loadAccounts();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">

        {/* Add Account */}
        <section className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
              <Plus size={19} />
            </span>

            <div>
              <h2 className="font-black text-white">
                Add an account
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Use a valid 10-digit account number.
              </p>
            </div>
          </div>

          <form onSubmit={addAccount} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="bank-account-name">
                Account name
              </Label>

              <Input
                id="bank-account-name"
                required
                maxLength={120}
                value={form.accountName}
                onChange={(event) =>
                  setForm({
                    ...form,
                    accountName: event.target.value,
                  })
                }
                className="mt-2"
                autoComplete="off"
                placeholder="Enter account name"
              />
            </div>

            <div>
              <Label htmlFor="bank-name">
                Bank name
              </Label>

              <Input
                id="bank-name"
                required
                maxLength={100}
                value={form.bankName}
                onChange={(event) =>
                  setForm({
                    ...form,
                    bankName: event.target.value,
                  })
                }
                className="mt-2"
                autoComplete="off"
                placeholder="Enter bank name"
              />
            </div>

            <div>
              <Label htmlFor="bank-account-number">
                Account number
              </Label>

              <Input
                id="bank-account-number"
                required
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                value={form.accountNumber}
                onChange={(event) =>
                  setForm({
                    ...form,
                    accountNumber: event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 10),
                  })
                }
                className="mt-2"
                autoComplete="off"
                placeholder="Enter 10-digit account number"
              />

              <p className="mt-1.5 text-xs text-slate-500">
                Must contain exactly 10 digits.
              </p>
            </div>

            <div>
              <Label htmlFor="payment-purpose">
                Payment purpose
              </Label>

              <Input
                id="payment-purpose"
                required
                maxLength={150}
                value={form.paymentPurpose}
                onChange={(event) =>
                  setForm({
                    ...form,
                    paymentPurpose: event.target.value,
                  })
                }
                className="mt-2"
                placeholder="e.g. Key payment"
              />
            </div>

            <Button
              type="submit"
              disabled={saving || loading}
              className="w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"
            >
              {saving ? (
                "Adding account…"
              ) : (
                <>
                  <Plus size={17} className="mr-2" />
                  Add official account
                </>
              )}
            </Button>
          </form>
        </section>

        {/* Configured Accounts */}
        <section className="min-w-0 rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2563EB]/15 text-blue-300">
                <Building2 size={19} />
              </span>

              <div>
                <h2 className="font-black text-white">
                  Configured accounts
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  {activeCount} active · {accounts.length} total
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                void loadAccounts();
              }}
              className="border-[#1E4A7A] bg-transparent text-slate-300 hover:bg-[#0B1E3F]"
            >
              Refresh
            </Button>
          </div>

          <div className="mt-5 space-y-3">
            {loading && (
              <p className="rounded-xl border border-[#1E4A7A]/40 px-4 py-6 text-center text-sm text-slate-400">
                Loading bank accounts…
              </p>
            )}

            {!loading && !loadError && accounts.length === 0 && (
              <p className="rounded-xl border border-dashed border-[#1E4A7A]/60 px-4 py-8 text-center text-sm text-slate-400">
                No bank accounts configured yet.
              </p>
            )}

            {accounts.map((account) => (
              <article
                key={account.id}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-[#1E4A7A]/50 bg-[#0B1E3F]/65 p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.04] text-slate-300">
                  <Building2 size={18} />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-black text-white">
                    {account.bank_name}
                  </p>

                  <p className="mt-1 truncate text-sm text-slate-300">
                    {account.account_name} · {account.account_number}
                  </p>

                  <p className="mt-1 truncate text-xs text-slate-500">
                    {account.payment_purpose}
                  </p>

                  <span
                    className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      account.is_active
                        ? "bg-[#14E5A5]/10 text-[#14E5A5]"
                        : "bg-red-400/10 text-red-300"
                    }`}
                  >
                    {account.is_active ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="flex flex-col items-center gap-1">
                    <Switch
                      checked={account.is_active}
                      disabled={
                        updatingId === account.id ||
                        deletingId === account.id
                      }
                      onCheckedChange={(isActive) =>
                        void updateAccount(account, {
                          active: isActive,
                        })
                      }
                      aria-label={`${
                        account.is_active ? "Disable" : "Enable"
                      } ${account.bank_name} account`}
                    />

                    <span className="text-[9px] text-slate-500">
                      {updatingId === account.id
                        ? "Saving"
                        : account.is_active
                          ? "Enabled"
                          : "Disabled"}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={
                      deletingId === account.id ||
                      updatingId === account.id
                    }
                    onClick={() => void deleteAccount(account)}
                    aria-label={`Delete ${account.bank_name} account`}
                    className="shrink-0 text-slate-400 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40"
                  >
                    {deletingId === account.id ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-red-300" />
                    ) : (
                      <Trash2 size={16} />
                    )}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
