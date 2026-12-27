"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Transaction = { id: string; transaction_type: string; amount: number; description: string; reference: string; status: string; created_at: string };
const labelType = (type: string) => type.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const isIncomingType = (type: string) => !/(withdraw|debit|purchase|fee)/i.test(type);

export default function HistoryPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/me/history").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load transaction history");
      setTransactions(body.transactions ?? []);
    }).catch((loadError: unknown) => {
      console.error("[History] Failed to load Supabase transactions", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load transaction history");
    }).finally(() => setLoading(false));
  }, []);

  const types = useMemo(() => ["All", ...new Set(transactions.map((item) => labelType(item.transaction_type)))], [transactions]);
  const filtered = transactions.filter((item) => {
    const type = labelType(item.transaction_type);
    const normalized = query.trim().toLowerCase();
    return (!normalized || [item.description, item.reference, type, item.created_at].some((value) => String(value ?? "").toLowerCase().includes(normalized))) && (filter === "All" || type === filter);
  });

  return <div className="space-y-6">
    <section><p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Wallet</p><h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Transaction history</h1><p className="mt-2 text-sm text-slate-400">Transactions from your Supabase wallet ledger.</p></section>
    {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
    <section className="flex flex-col gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:flex-row"><label className="relative min-w-0 flex-1"><span className="sr-only">Search transactions</span><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 w-full rounded-xl border border-[#1E4A7A] bg-[#07172f] py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#14E5A5]/60" placeholder="Search description, reference, or type" /></label><label className="sm:w-52"><span className="sr-only">Filter by transaction type</span><select value={filter} onChange={(event) => setFilter(event.target.value)} className="h-11 w-full rounded-xl border border-[#1E4A7A] bg-[#07172f] px-3 text-sm text-white outline-none">{types.map((type) => <option key={type}>{type}</option>)}</select></label></section>
    <section className="overflow-hidden rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90"><div className="flex items-center justify-between border-b border-[#1E4A7A]/50 px-4 py-4 sm:px-5"><div><h2 className="text-sm font-black text-white">Wallet activity</h2><p className="mt-1 text-xs text-slate-400">{filtered.length} {filtered.length === 1 ? "transaction" : "transactions"}</p></div><Badge variant="outline" className="border-[#1E4A7A] bg-[#07172f] text-slate-400">Live</Badge></div>
      {loading ? <p className="px-5 py-12 text-center text-sm text-slate-400">Loading transactions…</p> : filtered.length ? <div className="divide-y divide-[#1E4A7A]/50">{filtered.map((item) => { const incoming = isIncomingType(item.transaction_type); const Icon = incoming ? ArrowDownLeft : ArrowUpRight; return <article key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:flex-nowrap sm:gap-4 sm:px-5"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${incoming ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-[#F59E0B]/10 text-[#FBBF24]"}`}><Icon size={18} /></span><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-black text-white">{item.description}</h3><p className="mt-1 truncate text-xs text-slate-500">{item.reference} · {new Date(item.created_at).toLocaleString()}</p></div><Badge variant="outline" className="order-3 border-[#1E4A7A] bg-[#07172f] text-slate-300 sm:order-none">{labelType(item.transaction_type)}</Badge><div className="ml-auto text-right"><p className={`text-sm font-black ${incoming ? "text-[#5df0c0]" : "text-amber-300"}`}>{incoming ? "+" : "−"}₦{Number(item.amount).toLocaleString("en-NG")}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{item.status}</p></div></article>; })}</div> : <div className="px-5 py-14 text-center"><Search size={22} className="mx-auto text-slate-500" /><p className="mt-3 text-sm font-bold text-slate-300">{error ? "Transactions could not be loaded" : "No transactions found"}</p><p className="mt-1 text-xs text-slate-500">{error ? "Try again later or contact support." : "Wallet transactions will appear here when recorded."}</p></div>}
    </section>
  </div>;
}
