"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CircleDollarSign, Clock3, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Profile = {
  id: string;
  full_name: string;
  username: string;
  phone: string | null;
  location: string | null;
  account_status: string;
  is_verified?: boolean;
  referral_code?: string | null;
  created_at: string;
};

type Wallet = {
  promotional_balance: number;
  earned_balance: number;
  pending_balance: number;
  updated_at: string;
} | null;

type Transaction = {
  id: string;
  type: string;
  amount: number;
  balance_type: string;
  description: string;
  reference: string;
  status: string;
  created_at: string;
};

type Membership = {
  id: string;
  status: string;
  starts_at: string | null;
  expires_at: string | null;
  created_at: string;
  membership_plans: { plan_name: string } | null;
  plan_id: string;
};

type Withdrawal = {
  id: string;
  reference: string;
  requested_amount: number;
  fee: number;
  net_payout: number;
  status: string;
  bank_name: string;
  account_name: string;
  created_at: string;
};

type Payment = {
  id: string;
  category: string;
  amount: number;
  payment_reference: string;
  status: string;
  created_at: string;
};

type UserDetails = {
  user: Profile;
  wallet: Wallet;
  transactions: Transaction[];
  memberships: Membership[];
  withdrawals: Withdrawal[];
  payments: Payment[];
  warnings: string[];
};

const money = (amount: number) => `₦${Number(amount ?? 0).toLocaleString("en-NG")}`;
const date = (value: string | null) => value ? new Date(value).toLocaleString() : "—";

export default function AdminUserDetails() {
  const { id } = useParams<{ id: string }>();
  const [details, setDetails] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUser() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load user details");
        setNow(Date.now());
        setDetails(body);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load user details");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadUser();
    return () => controller.abort();
  }, [id]);

  if (loading) {
    return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading user profile…</p>;
  }

  if (error || !details) {
    return (
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <p role="alert" className="text-sm font-bold text-red-600">{error || "User not found"}</p>
        <Button asChild variant="outline"><Link href="/admin/users">Back to users</Link></Button>
      </section>
    );
  }

  const { user, wallet, transactions, memberships, withdrawals, payments } = details;
  const currentMembership = now === null ? undefined : memberships.find((item) =>
    item.status === "approved" &&
    (!item.starts_at || new Date(item.starts_at).getTime() <= now) &&
    (!item.expires_at || new Date(item.expires_at).getTime() > now),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/users" className="inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-[#132238]">
            <ArrowLeft size={16} /> All users
          </Link>
          <p className="mt-4 text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">User account</p>
          <h1 className="mt-1 text-2xl font-black text-[#132238]">{user.full_name}</h1>
          <p className="mt-1 text-sm text-slate-500">@{user.username}</p>
        </div>
        <Badge className={user.account_status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}>
          {user.account_status}
        </Badge>
      </div>

      {details.warnings.length > 0 && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Some account activity could not be loaded: {details.warnings.join(" · ")}
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-[#132238]"><UserRound size={20} /></span>
            <div>
              <h2 className="font-black text-[#132238]">Profile details</h2>
              <p className="text-xs text-slate-400">Joined {date(user.created_at)}</p>
            </div>
          </div>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <Detail label="Phone" value={user.phone || "Not provided"} />
            <Detail label="Location" value={user.location || "Not provided"} />
            <Detail label="Membership" value={currentMembership?.membership_plans?.plan_name ?? "Starter"} />
            <Detail label="Verification" value={user.is_verified ? "Verified" : "Not verified"} />
            <Detail label="Referral code" value={user.referral_code || "—"} />
            <Detail label="User ID" value={user.id} />
          </dl>
        </article>

        <article id="wallet" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><CircleDollarSign size={20} /></span>
            <div>
              <h2 className="font-black text-[#132238]">Wallet balances</h2>
              <p className="text-xs text-slate-400">Current balance breakdown</p>
            </div>
          </div>
          {wallet ? (
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <Balance label="Promotional" amount={wallet.promotional_balance} />
              <Balance label="Earned" amount={wallet.earned_balance} />
              <Balance label="Pending" amount={wallet.pending_balance} />
            </dl>
          ) : (
            <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No wallet has been created for this user.</p>
          )}
        </article>
      </section>

      <section id="activity" className="scroll-mt-24 grid gap-5 xl:grid-cols-2">
        <DataSection title="Recent wallet activity" count={transactions.length} empty="No wallet transactions.">
          {transactions.map((item) => (
            <DataRow key={item.id} title={item.description} detail={`${item.type} · ${item.balance_type} · ${item.status}`} amount={money(item.amount)} dateValue={item.created_at} />
          ))}
        </DataSection>
        <DataSection title="Membership history" count={memberships.length} empty="No membership requests.">
          {memberships.map((item) => (
            <DataRow key={item.id} title={item.membership_plans?.plan_name ?? "Membership"} detail={`${item.status}${item.plan_id ? ` · plan ${item.plan_id}` : ""}${item.expires_at ? ` · expires ${date(item.expires_at)}` : ""}`} dateValue={item.created_at} />
          ))}
        </DataSection>
        <DataSection title="Withdrawal requests" count={withdrawals.length} empty="No withdrawal requests.">
          {withdrawals.map((item) => (
            <DataRow key={item.id} title={`${money(item.requested_amount)} · ${item.status}`} detail={`${item.bank_name} · ${item.account_name} · Ref ${item.reference}`} amount={`Net ${money(item.net_payout)}`} dateValue={item.created_at} />
          ))}
        </DataSection>
        <DataSection title="Payment submissions" count={payments.length} empty="No payment submissions.">
          {payments.map((item) => (
            <DataRow key={item.id} title={`${item.category} · ${item.status}`} detail={`Reference ${item.payment_reference}`} amount={money(item.amount)} dateValue={item.created_at} />
          ))}
        </DataSection>
      </section>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs font-bold text-slate-400">{label}</dt><dd className="mt-1 break-all font-bold text-[#132238]">{value}</dd></div>;
}

function Balance({ label, amount }: { label: string; amount: number }) {
  return <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs font-bold text-slate-400">{label}</dt><dd className="mt-1 font-black text-[#132238]">{money(amount)}</dd></div>;
}

function DataSection({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-black text-[#132238]">{title}</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">{count}</span>
      </div>
      <div className="mt-4 divide-y divide-slate-100">
        {count ? children : <p className="py-5 text-sm text-slate-400">{empty}</p>}
      </div>
    </article>
  );
}

function DataRow({
  title,
  detail,
  amount,
  dateValue,
}: {
  title: string;
  detail: string;
  amount?: string;
  dateValue: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="break-words text-sm font-bold text-[#132238]">{title}</p>
        <p className="mt-1 break-words text-xs text-slate-500">{detail}</p>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"><Clock3 size={12} />{date(dateValue)}</p>
      </div>
      {amount && <p className="shrink-0 text-sm font-black text-[#132238]">{amount}</p>}
    </div>
  );
}
