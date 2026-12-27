"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, Gift, ShieldCheck } from "lucide-react";
import moneyImage from "@/images/money1.png";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const requestedPath = new URLSearchParams(window.location.search).get("next");
    const destination = requestedPath && requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.includes("\\")
      ? requestedPath
      : "/dashboard";
    const supabase = createClient();
    if (!supabase) {
      router.push(destination);
      return;
    }
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(error.message);
        setSubmitting(false);
      } else {
        router.push(destination);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#020b1a] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_18%_15%,rgba(37,99,235,0.2),transparent_35rem)]" />
      <Image
        src={moneyImage}
        alt=""
        aria-hidden="true"
        priority
        className="pointer-events-none absolute -right-20 bottom-0 z-0 h-[78vh] max-h-[850px] w-auto max-w-none object-contain object-bottom opacity-35 mix-blend-lighten [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)] sm:right-[4%] sm:h-[88vh]"
      />
      <div className="relative z-10 mx-auto grid min-h-screen max-w-7xl items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_0.85fr] lg:gap-20">
        <section className="mx-auto w-full max-w-xl">
          <Link href="/" className="inline-flex items-center gap-3" aria-label="RedPay home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A]">R</span>
            <span><span className="block text-lg font-black tracking-tight">REDPAY</span><span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">Rewards wallet</span></span>
          </Link>
          <div className="mt-10 lg:mt-16">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-3 py-1.5 text-xs font-bold text-[#5df0c0]"><BadgeCheck size={15} /> Your wallet is waiting</div>
            <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-5xl">Welcome back.</h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-400 sm:text-base">Sign in to pick up where you left off and see your RedPay activity in one place.</p>
            <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="flex items-center gap-3 rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F]/60 p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><Gift size={19} /></span><span><span className="block text-sm font-black">Daily tasks</span><span className="mt-1 block text-xs text-slate-400">Keep track of your progress and rewards.</span></span></div>
              <div className="flex items-center gap-3 rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F]/60 p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#2563EB]/15 text-[#60A5FA]"><ShieldCheck size={19} /></span><span><span className="block text-sm font-black">Your account</span><span className="mt-1 block text-xs text-slate-400">Review wallet activity from your dashboard.</span></span></div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-6 shadow-2xl shadow-black/25 sm:p-8">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Sign in</p>
          <h2 className="mt-2 text-2xl font-black text-white">Access your account</h2>
          <p className="mt-2 text-sm text-slate-400">Enter your email and password to continue.</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm font-bold text-red-300">{error}</p>}
            <div>
              <label htmlFor="login-email" className="mb-2 block text-xs font-bold text-slate-300">Email address</label>
              <Input id="login-email" required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-12 border-[#1E4A7A] bg-[#07172f] text-white" />
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label htmlFor="login-password" className="text-xs font-bold text-slate-300">Password</label>
                <Link href="/forgot-password" className="text-xs font-bold text-[#14E5A5] hover:text-[#5df0c0]">Forgot password?</Link>
              </div>
              <Input id="login-password" required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" className="h-12 border-[#1E4A7A] bg-[#07172f] text-white" />
            </div>
            <Button disabled={submitting} className="mt-2 h-12 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6] disabled:opacity-60">
              {submitting ? "Signing in…" : <>Sign in <ArrowRight size={17} className="ml-2" /></>}
            </Button>
          </form>
          <p className="mt-6 border-t border-[#1E4A7A]/60 pt-5 text-center text-sm text-slate-400">New to RedPay? <Link href="/register" className="font-black text-[#14E5A5] hover:text-[#5df0c0]">Create an account</Link></p>
        </section>
      </div>
    </main>
  );
}
