"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

type PaymentAccount = { account_name: string; bank_name: string; account_number: string; payment_purpose: string };
type Product = { id: string; name: string; price: number | null; validity: string | null; uses: number; description: string | null };
type UserKey = { id: string; code: string; status: string; valid_until: string | null; created_at: string; uses_total: number; uses_remaining: number };
type Payment = { id: string; category: string; amount: number; payment_reference: string; status: string; metadata: { catalogItemName?: string } | null; created_at: string };

export default function KeysPage() {
  const [selected, setSelected] = useState<Product | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [userKeys, setUserKeys] = useState<UserKey[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const selectedProduct = selected;

  useEffect(() => {
    fetch("/api/catalog").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load key products");
      if (body.errors?.products) throw new Error(body.errors.products);
      setProducts(body.products ?? []);
    }).catch((error: unknown) => {
      console.error("[Keys] Failed to load Supabase catalog", error);
      setCatalogError(error instanceof Error ? error.message : "Could not load key products");
    });
    fetch("/api/me/keys").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load your keys");
      setUserKeys(body.keys ?? []);
    }).catch((error: unknown) => {
      console.error("[Keys] Failed to load assigned Supabase keys", error);
      toast.error(error instanceof Error ? error.message : "Could not load your keys");
    });
    fetch("/api/me/payments").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load payment status");
      setPayments((body.payments ?? []).filter((payment: Payment) => payment.category === "access-key"));
    }).catch((error: unknown) => {
      console.error("[Keys] Failed to load Supabase payment status", error);
      toast.error(error instanceof Error ? error.message : "Could not load payment status");
    });
    async function loadAccounts() {
      try {
        const response = await fetch("/api/bank-accounts");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load payment accounts");
        setAccounts(body.accounts ?? []);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not load payment accounts");
      }
    }
    void loadAccounts();
  }, []);

  function chooseProduct(product: Product) {
    setReference("");
    setFile(null);
    setSubmitted(false);
    setSelected(product);
  }

  async function copyKey(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Key copied to clipboard");
    } catch (error) {
      console.error("[Keys] Clipboard copy failed", error);
      toast.error("Clipboard access is unavailable");
    }
  }

  async function submitProof() {
    if (!selectedProduct || selectedProduct.price === null || !file || !reference.trim()) {
      toast.error("Enter a payment reference and upload a screenshot.");
      return;
    }
    const form = new FormData();
    form.set("category", "access-key");
    form.set("amount", String(selectedProduct.price));
    form.set("catalogItemId", selectedProduct.id);
    form.set("catalogItemName", selectedProduct.name);
    form.set("catalogItemValidity", selectedProduct.validity ?? "");
    form.set("paymentReference", reference.trim());
    form.set("proof", file);
    setSubmitting(true);
    try {
      const response = await fetch("/api/payments/create", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) {
        toast.error(body.error ?? "Could not submit payment proof");
        return;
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
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Access products</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Choose a Digital Key</h1>
        <p className="mt-2 text-sm text-slate-400">Compare key access and validity, then submit payment details for verification.</p>
      </section>

      {catalogError && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{catalogError}</p>}
      {submitted && <div className="rounded-xl border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-4 py-3 text-sm font-bold text-[#5df0c0]">Payment proof submitted for verification.</div>}

      <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5">
        <h2 className="font-black text-white">Your assigned keys</h2>
        {userKeys.length ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {userKeys.map((key) => (
              <article key={key.id} className="rounded-xl border border-[#1E4A7A]/60 bg-[#07172f] p-4">
                <p className="text-xs font-bold uppercase text-slate-400">Key code</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="break-all font-mono text-lg font-black tracking-wider text-[#14E5A5]">{key.code}</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyKey(key.code)}
                    className="shrink-0 border-[#1E4A7A] text-white hover:bg-white/10"
                  >
                    <Copy size={15} />
                    Copy key
                  </Button>
                </div>
                <p className="mt-2 text-xs capitalize text-slate-400">
                  {key.status} · {key.valid_until ? `Valid until ${new Date(key.valid_until).toLocaleDateString()}` : "No expiry date"} · {key.uses_remaining} of {key.uses_total} uses remaining
                </p>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-400">Approved keys will appear here.</p>
        )}
      </section>
      {payments.length > 0 && <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5"><h2 className="font-black text-white">Key payment status</h2><div className="mt-3 divide-y divide-[#1E4A7A]/50">{payments.map((payment)=><article key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-bold text-white">{payment.metadata?.catalogItemName??"Key payment"}</p><p className="text-xs text-slate-400">{payment.payment_reference} · {new Date(payment.created_at).toLocaleDateString()}</p></div><div className="text-right"><p className="text-sm font-black text-white">₦{Number(payment.amount).toLocaleString("en-NG")}</p><p className="text-xs capitalize text-slate-400">{payment.status}</p></div></article>)}</div></section>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <Card key={product.id} className="rounded-2xl border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 transition hover:-translate-y-0.5 hover:border-[#14E5A5]/40">
            <CardContent className="p-0">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><KeyRound size={20} /></div>
              <h2 className="mt-4 font-black text-white">{product.name}</h2>
              <p className="mt-2 text-2xl font-black text-white">{product.price !== null ? `₦${Number(product.price).toLocaleString("en-NG")}` : "Price not configured"}</p>
              <p className="mt-1 text-xs text-slate-400">Valid for {product.validity || "Not specified"}</p>
              {product.description && <p className="mt-2 text-xs text-slate-400">{product.description}</p>}
              <Button disabled={product.price === null} onClick={() => chooseProduct(product)} className="mt-5 h-11 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]">
                Select key
              </Button>
            </CardContent>
          </Card>
        ))}
        {!products.length && !catalogError && <p className="col-span-full rounded-xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-8 text-center text-sm text-slate-400">Loading available keys…</p>}
        {!products.length && catalogError && <p className="col-span-full rounded-xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-8 text-center text-sm text-slate-400">Key products are unavailable. Please try again later.</p>}
      </section>

      <Dialog open={Boolean(selectedProduct)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border border-[#1E4A7A] bg-[#0B1E3F] p-0 text-white sm:max-w-xl">
          {selectedProduct && (
            <>
              <div className="border-b border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 pr-14 sm:p-6">
                <DialogHeader>
                  <DialogTitle className="text-xl font-black text-white">Submit payment proof</DialogTitle>
                  <DialogDescription className="mt-1 text-slate-400">Review your selected key and provide the transfer details below.</DialogDescription>
                </DialogHeader>
                <button onClick={() => setSelected(null)} aria-label="Close payment dialog" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-xl border border-[#1E4A7A] text-slate-300 transition hover:bg-white/5 hover:text-white">
                  <X size={18} />
                </button>
                <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-[#1E4A7A]/70 bg-[#07172f]/70 p-3 sm:p-4">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Key type</p><p className="mt-1 text-xs font-black text-white sm:text-sm">{selectedProduct.name}</p></div>
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Amount</p><p className="mt-1 text-xs font-black text-[#14E5A5] sm:text-sm">{selectedProduct.price !== null ? `₦${Number(selectedProduct.price).toLocaleString("en-NG")}` : "Not configured"}</p></div>
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Validity</p><p className="mt-1 text-xs font-black text-white sm:text-sm">{selectedProduct.validity || "Not specified"}</p></div>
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
                    <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-200">Official key payment accounts have not been configured yet.</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="payment-reference" className="text-xs font-bold text-slate-300">Payment reference</Label>
                    <Input id="payment-reference" className="mt-2 border-[#1E4A7A] bg-[#07172f] text-white" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank transfer reference" />
                  </div>
                  <div>
                    <Label htmlFor="payment-proof" className="text-xs font-bold text-slate-300">Payment screenshot</Label>
                    <label htmlFor="payment-proof" className="mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#1E4A7A] bg-[#07172f] px-3 py-2 text-center text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/50">
                      <Upload size={17} className="shrink-0 text-[#14E5A5]" />
                      <span className="max-w-[180px] truncate">{file?.name ?? "Choose image or PDF"}</span>
                      <input id="payment-proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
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
