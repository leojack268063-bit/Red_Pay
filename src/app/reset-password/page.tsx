"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password,setPassword]=useState("");
  const [done,setDone]=useState(false);
  const [error,setError]=useState("");
  async function submit(event: React.FormEvent){
    event.preventDefault();
    const supabase=createClient();
    if(!supabase){setError("Supabase is not configured.");return;}
    const {error}=await supabase.auth.updateUser({password});
    if(error)setError(error.message);else setDone(true);
  }
  return <main className="grid min-h-screen place-items-center bg-[#f4f7f6] px-4"><form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"><h1 className="text-2xl font-black text-[#132238]">Set new password</h1>{done?<p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">Password updated</p>:<><input required minLength={8} type="password" value={password} onChange={(e)=>setPassword(e.target.value)} className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" placeholder="New password"/>{error&&<p className="mt-3 text-sm font-bold text-red-600">{error}</p>}<button className="mt-4 w-full rounded-xl bg-[#132238] py-3 text-sm font-black text-white">Update password</button></>}</form></main>;
}
