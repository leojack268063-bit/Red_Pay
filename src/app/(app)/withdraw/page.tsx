"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, KeyRound, ShieldAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

type FeeAccount = { account_name:string; bank_name:string; account_number:string; payment_purpose:string };
type Withdrawal = { id:string; reference:string|null; requested_amount:number|string; fee:number|string; net_payout:number|string|null; status:string; created_at:string };
type WithdrawalRequest = { id: string; reference?: string | null };

export default function WithdrawPage() {
  const [step, setStep] = useState(1);
  const [key, setKey] = useState("");
  const [keyStatus, setKeyStatus] = useState("");
  const [keyValid, setKeyValid] = useState(false);
  const [premium, setPremium] = useState(false);
  const [membershipName, setMembershipName] = useState("");
  const [membershipError, setMembershipError] = useState("");
  const [feePercent, setFeePercent] = useState<number | null>(null);
  const [minimumWithdrawal, setMinimumWithdrawal] = useState<number | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [feeAccounts, setFeeAccounts] = useState<FeeAccount[]>([]);
  const [feeAccountsLoading, setFeeAccountsLoading] = useState(true);
  const [feeAccountsError, setFeeAccountsError] = useState("");
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [feeFile, setFeeFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingKey, setCheckingKey] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [pendingProofRequest, setPendingProofRequest] = useState<WithdrawalRequest | null>(null);
  const [proofUploadError, setProofUploadError] = useState("");
  const [creationUnknown, setCreationUnknown] = useState(false);
  const [requestToken, setRequestToken] = useState<string | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const numericAmount = Number(amount) || 0;
  const fee = feePercent === null
    ? null
    : Math.round((numericAmount * feePercent / 100 + Number.EPSILON) * 100) / 100;

  useEffect(() => {
    const controller = new AbortController();
    const requestOptions = { cache: "no-store" as const, signal: controller.signal };

    fetch("/api/me/membership", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load membership");
      const plan=body.membership?.plan;
      const name=String(Array.isArray(plan)?plan[0]?.plan_name:plan?.plan_name??"");
      setMembershipName(name);
      setPremium(Boolean(body.membership)&&name.toLowerCase()!=="starter"&&name.toLowerCase()!=="basic");
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase membership",error);
      setMembershipError(error instanceof Error?error.message:"Could not load membership status");
      toast.error(error instanceof Error?error.message:"Could not load membership status");
    }).finally(()=>{if(!controller.signal.aborted)setMembershipLoading(false);});

    fetch("/api/catalog", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load withdrawal settings");
      if(body.errors?.settings)throw new Error(body.errors.settings);
      const settings=body.settings??{};
      const loadedFeePercent=Number(settings.withdrawalFeePercent);
      const loadedMinimumWithdrawal=Number(settings.minimumWithdrawal);
      if(!Number.isFinite(loadedFeePercent)||loadedFeePercent<0||loadedFeePercent>100||
        !Number.isFinite(loadedMinimumWithdrawal)||loadedMinimumWithdrawal<=0){
        throw new Error("Valid withdrawal fee and minimum amount are not configured.");
      }
      setFeePercent(loadedFeePercent);
      setMinimumWithdrawal(loadedMinimumWithdrawal);
      setSettingsError("");
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase settings",error);
      setSettingsError(error instanceof Error?error.message:"Could not load withdrawal settings");
    }).finally(()=>{if(!controller.signal.aborted)setSettingsLoading(false);});

    fetch("/api/bank-accounts", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load fee accounts");
      return body;
    }).then((body)=>{
      setFeeAccounts((body.accounts ?? []).filter((account:FeeAccount)=>account.payment_purpose?.toLowerCase().includes("withdrawal")));
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase bank accounts",error);
      setFeeAccountsError(error instanceof Error?error.message:"Could not load fee accounts");
      toast.error(error instanceof Error?error.message:"Could not load fee accounts");
    }).finally(()=>{if(!controller.signal.aborted)setFeeAccountsLoading(false);});

    fetch("/api/me/withdrawals", requestOptions).then(async(response)=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not load withdrawal history");
      setWithdrawals(body.withdrawals??[]);
    }).catch((error:unknown)=>{
      if(controller.signal.aborted)return;
      console.error("[Withdraw] Failed to load Supabase withdrawal history",error);
      setHistoryError(error instanceof Error?error.message:"Could not load withdrawal history");
      toast.error(error instanceof Error?error.message:"Could not load withdrawal history");
    }).finally(()=>{if(!controller.signal.aborted)setHistoryLoading(false);});

    return () => controller.abort();
  }, []);

  async function validateKey() {
    setKeyStatus("");
    setCheckingKey(true);
    setKeyValid(false);
    try {
      const response=await fetch("/api/withdrawals/validate-key",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({code:key}),
      });
      const body=await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to verify key.");
      setKeyStatus(body.message ?? "Key verification completed.");
      setKeyValid(Boolean(body.valid));
    } catch (error) {
      const message=error instanceof Error?error.message:"Unable to verify key.";
      setKeyStatus(message);
      toast.error(message);
    } finally {
      setCheckingKey(false);
    }
  }

  async function uploadFeeProof(withdrawalId: string, file: File) {
    const form=new FormData();
    form.set("withdrawalId",withdrawalId);
    form.set("proof",file);
    const response=await fetch("/api/withdrawals/fee-proof",{method:"POST",body:form});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error??"Fee proof could not be uploaded");
  }

  async function refreshHistory() {
    const response=await fetch("/api/me/withdrawals",{cache:"no-store"});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error??"Could not refresh withdrawal history");
    setWithdrawals(body.withdrawals??[]);
    setHistoryError("");
  }

  async function submitWithdrawal() {
    if (settingsLoading || settingsError || minimumWithdrawal === null) {
      toast.error(settingsError || "Withdrawal settings are still loading.");
      return;
    }
    if (pendingProofRequest || creationUnknown) {
      toast.error(
        pendingProofRequest
          ? "Upload the fee receipt for your existing request before creating another."
          : "Your request may already have been created. Contact support before trying again.",
      );
      return;
    }
    if (!keyValid) { toast.error("A valid key is required."); return; }
    if (!premium) { toast.error("Premium membership approval is required."); return; }
    if (!bankName || !accountName || !/^\d{10}$/.test(accountNumber) || numericAmount < minimumWithdrawal || !feeFile) {
      toast.error("Complete valid bank and withdrawal details.");
      return;
    }
    setSubmitting(true);
    try {
      const currentRequestToken = requestToken ?? crypto.randomUUID();
      setRequestToken(currentRequestToken);
      const response=await fetch("/api/withdrawals/submit",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          code:key,
          amount:numericAmount,
          bankName,
          accountName,
          accountNumber,
          requestToken:currentRequestToken,
        }),
      });
      const body=await response.json();
      if (!response.ok) {
        setRequestToken(null);
        throw new Error(body.error ?? "Withdrawal could not be submitted.");
      }
      if(typeof body.withdrawal?.id!=="string") {
        setCreationUnknown(true);
        throw new Error("The withdrawal was created but no request ID was returned. Do not resubmit; contact support.");
      }
      setRequestToken(null);

      const createdRequest: WithdrawalRequest={
        id:body.withdrawal.id,
        reference:typeof body.withdrawal.payout_reference==="string"
          ? body.withdrawal.payout_reference
          : typeof body.withdrawal.reference==="string"
            ? body.withdrawal.reference
            : null,
      };
      setPendingProofRequest(createdRequest);
      setProofUploadError("");

      try {
        await uploadFeeProof(createdRequest.id,feeFile);
      } catch (error) {
        const message=error instanceof Error?error.message:"Fee proof could not be uploaded";
        setProofUploadError(message);
        toast.error(`Request ${createdRequest.reference ?? createdRequest.id} was created, but its fee proof failed. Retry the upload below; do not submit another request.`);
        return;
      }

      setPendingProofRequest(null);
      setSubmitted(true);
      toast.success("Withdrawal request and fee proof submitted.");
      try {
        await refreshHistory();
      } catch (error) {
        console.error("[Withdraw] Failed to refresh Supabase withdrawal history",error);
      }
    } catch (error) {
      const message=error instanceof Error?error.message:"Withdrawal could not be submitted.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function retryFeeProof() {
    if (!pendingProofRequest || !feeFile || uploadingProof) return;
    setUploadingProof(true);
    setProofUploadError("");
    try {
      await uploadFeeProof(pendingProofRequest.id,feeFile);
      setPendingProofRequest(null);
      setSubmitted(true);
      toast.success("Fee proof uploaded. Your withdrawal request is under review.");
      try {
        await refreshHistory();
      } catch (error) {
        console.error("[Withdraw] Failed to refresh Supabase withdrawal history",error);
      }
    } catch (error) {
      const message=error instanceof Error?error.message:"Fee proof could not be uploaded";
      setProofUploadError(message);
      toast.error(message);
    } finally {
      setUploadingProof(false);
    }
  }

  return (
    <div className="space-y-5">
      <section>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#ea1831]">Withdrawal</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Withdraw earnings</h1>
      </section>

      {settingsError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
          Withdrawal settings could not be loaded: {settingsError} The request form is disabled until valid settings are available.
        </p>
      )}

      <section className="rounded-2xl border border-slate-100 bg-white p-5">
        <h2 className="font-black text-[#132238]">Your withdrawal requests</h2>
        {historyLoading ? (
          <p className="mt-2 text-sm text-slate-400">Loading your request history…</p>
        ) : historyError ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{historyError}</p>
        ) : withdrawals.length ? (
          <div className="mt-3 divide-y">
            {withdrawals.map((withdrawal) => (
              <article key={withdrawal.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-sm font-bold text-[#132238]">
                    {withdrawal.reference || "Withdrawal request"} · payout ₦{Number(withdrawal.net_payout ?? withdrawal.requested_amount).toLocaleString("en-NG")}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Separate fee ₦{Number(withdrawal.fee).toLocaleString("en-NG")} · {new Date(withdrawal.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize text-slate-600">
                  {withdrawal.status}
                </span>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-400">Submitted withdrawal requests and their latest admin status will show here.</p>
        )}
      </section>

      {pendingProofRequest && !submitted && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-black text-amber-900">Withdrawal created — fee proof still needed</h2>
          <p className="mt-2 text-sm text-amber-800">
            Request {pendingProofRequest.reference ?? pendingProofRequest.id} is saved. Upload its receipt here; do not submit another withdrawal.
          </p>
          {proofUploadError && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{proofUploadError}</p>}
          <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400 bg-white px-4 py-5 text-sm font-bold text-slate-600">
            <Upload size={18} />
            {feeFile?.name ?? "Choose fee payment screenshot"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(event) => setFeeFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <Button
            disabled={!feeFile || uploadingProof}
            onClick={retryFeeProof}
            className="mt-4 w-full bg-[#132238] text-white"
          >
            {uploadingProof ? "Uploading receipt…" : "Retry fee proof upload"}
          </Button>
        </section>
      )}

      {creationUnknown && !pendingProofRequest && !submitted && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
          The server did not return a withdrawal request ID. To avoid a duplicate charge or request, this form is locked. Please contact support with your account details.
        </p>
      )}

      {submitted ? (
        <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-600 text-white">
            <Check size={26} />
          </div>
          <h2 className="mt-4 text-xl font-black text-[#132238]">Under review</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Your withdrawal request and fee proof have been submitted. Eligible payments are normally processed within 1–2 business days.
          </p>
          <Button
            onClick={() => {
              setSubmitted(false);
              setStep(1);
              setKeyValid(false);
              setKey("");
              setFeeFile(null);
              setAmount("");
              setBankName("");
              setAccountName("");
              setAccountNumber("");
              setRequestToken(null);
              setCreationUnknown(false);
              setProofUploadError("");
            }}
            className="mt-5 bg-[#132238] text-white"
          >
            New withdrawal
          </Button>
        </section>
      ) : (
        <>
          <div className="flex gap-2" aria-label={`Step ${step} of 4`}>
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className={`h-1.5 flex-1 rounded-full ${item <= step ? "bg-[#ea1831]" : "bg-slate-200"}`} />
            ))}
          </div>

          {step === 1 && (
            <section className="rounded-2xl border border-slate-100 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-red-50 text-[#ea1831]">
                  <KeyRound size={19} />
                </div>
                <h2 className="font-black text-[#132238]">Enter your withdrawal key</h2>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Buy and verify a key from the Keys page. The key is unique to your account and cannot be used by another user.
              </p>
              <Button asChild className="mt-4 w-full bg-gradient-to-r from-[#2563EB] to-[#6366F1] text-white">
                <Link href="/keys">Don&apos;t have a key? Buy one</Link>
              </Button>
              <Label className="mt-4 block">Unique 16-character key</Label>
              <Input
                value={key}
                onChange={(event) => {
                  setKey(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16));
                  setKeyValid(false);
                  setKeyStatus("");
                }}
                className="mt-2 uppercase"
                placeholder="16 character key"
              />
              <Button disabled={checkingKey || key.length !== 16} onClick={validateKey} variant="outline" className="mt-3 w-full">
                {checkingKey ? "Verifying…" : "Verify key"}
              </Button>
              {keyStatus && (
                <p className={`mt-3 rounded-xl px-4 py-3 text-sm font-bold ${keyValid ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                  {keyStatus}
                </p>
              )}
              <Button disabled={!keyValid} onClick={() => setStep(2)} className="mt-4 w-full bg-[#132238] text-white">
                Continue
              </Button>
            </section>
          )}

          {step === 2 && (
            <section className="rounded-2xl border border-slate-100 bg-white p-5">
              <h2 className="font-black text-[#132238]">Membership verification</h2>
              {membershipLoading ? (
                <p className="mt-4 text-sm text-slate-500">Checking your membership…</p>
              ) : membershipError ? (
                <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
                  Membership status could not be verified: {membershipError}
                </p>
              ) : premium ? (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-black text-emerald-700">{membershipName} membership verified</p>
                  <p className="mt-1 text-xs text-emerald-700">Your account is eligible to continue.</p>
                </div>
              ) : (
                <div className="mt-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <ShieldAlert className="shrink-0 text-amber-600" size={20} />
                  <div>
                    <p className="text-sm font-black text-amber-800">Upgrade required</p>
                    <p className="mt-1 text-xs text-slate-600">
                      An active, admin-approved membership is required before withdrawals can be processed.
                    </p>
                    <Button asChild size="sm" className="mt-3 bg-[#132238] text-white">
                      <Link href="/upgrade">Upgrade account</Link>
                    </Button>
                  </div>
                </div>
              )}
              <Button disabled={membershipLoading || Boolean(membershipError) || !premium} onClick={() => setStep(3)} className="mt-5 w-full bg-[#132238] text-white">
                Continue to bank details
              </Button>
            </section>
          )}

          {step === 3 && (
            <section className="rounded-2xl border border-slate-100 bg-white p-5">
              <h2 className="font-black text-[#132238]">Bank details</h2>
              <p className="mt-1 text-xs text-slate-500">Enter the bank account that will receive the approved payout.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Account holder name</Label>
                  <Input value={accountName} onChange={(event) => setAccountName(event.target.value)} className="mt-2" />
                </div>
                <div>
                  <Label>Bank name</Label>
                  <Select value={bankName} onValueChange={setBankName}>
                    <SelectTrigger className="mt-2"><SelectValue placeholder="Select bank" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Access Bank">Access Bank</SelectItem>
                      <SelectItem value="GTBank">GTBank</SelectItem>
                      <SelectItem value="Zenith Bank">Zenith Bank</SelectItem>
                      <SelectItem value="United Bank for Africa">United Bank for Africa</SelectItem>
                      <SelectItem value="First Bank">First Bank</SelectItem>
                      <SelectItem value="Opay">Opay</SelectItem>
                      <SelectItem value="Moniepoint">Moniepoint</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label>10-digit account number</Label>
                  <Input
                    value={accountNumber}
                    onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
                    inputMode="numeric"
                    className="mt-2"
                  />
                </div>
              </div>
              <Button
                disabled={!bankName || !accountName.trim() || accountNumber.length !== 10}
                onClick={() => setStep(4)}
                className="mt-5 w-full bg-[#132238] text-white"
              >
                Continue
              </Button>
            </section>
          )}

          {step === 4 && (
            <section className="rounded-2xl border border-slate-100 bg-white p-5">
              <h2 className="font-black text-[#132238]">Withdrawal fee payment</h2>
              <Label className="mt-4 block">
                Amount to withdraw
                {minimumWithdrawal !== null && ` (minimum ₦${minimumWithdrawal.toLocaleString("en-NG")})`}
              </Label>
              <Input
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                className="mt-2 text-lg font-bold"
                placeholder="Enter amount"
              />
              {fee === null || minimumWithdrawal === null || settingsError ? (
                <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  Fee and payout estimates will appear when valid withdrawal settings are available.
                </p>
              ) : (
                <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span>Withdrawal amount</span>
                    <b>₦{numericAmount.toLocaleString("en-NG")}</b>
                  </div>
                  <div className="flex justify-between text-amber-700">
                    <span>Separate {feePercent}% fee to pay</span>
                    <b>₦{fee.toLocaleString("en-NG")}</b>
                  </div>
                  <div className="flex justify-between border-t pt-2">
                    <span>Withdrawal payout</span>
                    <b className="text-emerald-600">₦{numericAmount.toLocaleString("en-NG")}</b>
                  </div>
                  <div className="flex justify-between border-t pt-2 font-black text-[#132238]">
                    <span>Total funds needed</span>
                    <b>₦{(numericAmount + fee).toLocaleString("en-NG")}</b>
                  </div>
                  <p className="border-t pt-2 text-xs text-slate-500">
                    The payout amount is reserved from your earned balance. Pay the fee separately to the account below.
                  </p>
                </div>
              )}
              {feeAccountsLoading ? (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Loading official fee payment accounts…</p>
              ) : feeAccountsError ? (
                <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  Fee payment accounts could not be loaded: {feeAccountsError}
                </p>
              ) : feeAccounts.length ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  {feeAccounts.map((account) => (
                    <div key={account.account_number}>
                      <p className="text-xs font-bold text-amber-700">Send the fee from {bankName} to:</p>
                      <p className="mt-1 font-black text-[#132238]">{account.bank_name} · {account.account_number}</p>
                      <p className="text-sm">{account.account_name}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                  The administrator has not configured a withdrawal-fee account yet.
                </p>
              )}
              <Label className="mt-4 block">Upload fee payment screenshot</Label>
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-6 text-sm font-bold text-slate-500">
                <Upload size={18} />
                {feeFile?.name ?? "Choose screenshot"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(event) => setFeeFile(event.target.files?.[0] ?? null)}
                />
              </label>
              <Button
                disabled={
                  settingsLoading ||
                  settingsError !== "" ||
                  minimumWithdrawal === null ||
                  numericAmount < minimumWithdrawal ||
                  feeAccountsLoading ||
                  Boolean(feeAccountsError) ||
                  !feeFile ||
                  feeAccounts.length === 0 ||
                  submitting ||
                  Boolean(pendingProofRequest) ||
                  creationUnknown
                }
                onClick={submitWithdrawal}
                className="mt-5 w-full bg-[#ea1831] text-white"
              >
                {submitting ? "Submitting…" : "Submit withdrawal for review"}
              </Button>
            </section>
          )}
        </>
      )}
    </div>
  );
}
