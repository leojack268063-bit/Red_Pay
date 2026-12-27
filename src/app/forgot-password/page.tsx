"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createClient();
    if (supabase) await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setSent(true);
  }
  return <main className="grid min-h-screen place-items-center bg-[#f4f7f6] px-4"><form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"><h1 className="text-2xl font-black text-[#132238]">Reset password</h1>{sent ? <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">If this email exists, reset instructions have been sent.</p> : <><p className="mt-1 text-sm text-slate-500">Enter your account email.</p><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" placeholder="Email address" /><button className="mt-4 w-full rounded-xl bg-[#132238] py-3 text-sm font-black text-white">Send reset link</button></>}</form></main>;
}
