"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, Gift, ShieldCheck } from "lucide-react";
import moneyImage from "@/images/money1.png";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function RegisterPage() {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", username: "", email: "", phone: "", password: "", confirm: "" });
  const referralInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const referralCode = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (referralCode && referralInput.current) referralInput.current.value = referralCode;
  }, []);

  function update(key: keyof typeof values, value: string) { setValues((items) => ({ ...items, [key]: value })); }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (values.password !== values.confirm) { setError("Passwords do not match"); return; }
    if (values.password.length < 8) { setError("Password must be at least 8 characters"); return; }
    setSubmitting(true);
    const supabase = createClient();
    if (!supabase) {
      setSuccess("Demo mode: account validation complete.");
      router.push("/dashboard");
      return;
    }
    try {
      const { error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: { data: { full_name: values.name, username: values.username, phone: values.phone, referral_code: referralInput.current?.value.trim() ?? "" } },
      });
      if (error) {
        setError(error.message);
        setSubmitting(false);
      } else {
        setSuccess("Account created. Check your email if confirmation is enabled.");
        setSubmitting(false);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to create your account. Please try again.");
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
      <div className="relative z-10 mx-auto grid min-h-screen max-w-7xl items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <section className="mx-auto w-full max-w-lg">
          <Link href="/" className="inline-flex items-center gap-3" aria-label="RedPay home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A]">R</span>
            <span><span className="block text-lg font-black tracking-tight">REDPAY</span><span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">Rewards wallet</span></span>
          </Link>
          <div className="mt-8 lg:mt-14">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-3 py-1.5 text-xs font-bold text-[#5df0c0]"><BadgeCheck size={15} /> Start with RedPay</div>
            <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-5xl">Your next step starts here.</h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-400 sm:text-base">Create an account to explore daily tasks, keep up with your rewards, and access your personal dashboard.</p>
            <div className="mt-7 space-y-3">
              <div className="flex items-center gap-3 text-sm font-bold text-slate-200"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><Gift size={18} /></span>Discover daily activities</div>
              <div className="flex items-center gap-3 text-sm font-bold text-slate-200"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#2563EB]/15 text-[#60A5FA]"><ShieldCheck size={18} /></span>Keep your account activity together</div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-2xl rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-6 shadow-2xl shadow-black/25 sm:p-8">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Create account</p>
            <h2 className="mt-2 text-2xl font-black text-white">Join RedPay</h2>
            <p className="mt-2 text-sm text-slate-400">Add your details below to get started.</p>
          </div>
          <form onSubmit={handleSubmit} className="mt-6">
            {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm font-bold text-red-300">{error}</p>}
            {success && <p role="status" className="mb-4 rounded-xl border border-[#14E5A5]/20 bg-[#14E5A5]/10 px-4 py-3 text-sm font-bold text-[#5df0c0]">{success}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="register-name" className="mb-2 block text-xs font-bold text-slate-300">Full name</label><Input id="register-name" required autoComplete="name" value={values.name} onChange={(event) => update("name", event.target.value)} placeholder="Your full name" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div><label htmlFor="register-username" className="mb-2 block text-xs font-bold text-slate-300">Username</label><Input id="register-username" required autoComplete="username" value={values.username} onChange={(event) => update("username", event.target.value)} placeholder="Choose a username" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div><label htmlFor="register-email" className="mb-2 block text-xs font-bold text-slate-300">Email address</label><Input id="register-email" required type="email" autoComplete="email" value={values.email} onChange={(event) => update("email", event.target.value)} placeholder="you@example.com" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div><label htmlFor="register-phone" className="mb-2 block text-xs font-bold text-slate-300">Phone number</label><Input id="register-phone" required type="tel" autoComplete="tel" value={values.phone} onChange={(event) => update("phone", event.target.value)} placeholder="Your phone number" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div><label htmlFor="register-password" className="mb-2 block text-xs font-bold text-slate-300">Password</label><Input id="register-password" required minLength={8} type="password" autoComplete="new-password" value={values.password} onChange={(event) => update("password", event.target.value)} placeholder="At least 8 characters" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div><label htmlFor="register-confirm" className="mb-2 block text-xs font-bold text-slate-300">Confirm password</label><Input id="register-confirm" required minLength={8} type="password" autoComplete="new-password" value={values.confirm} onChange={(event) => update("confirm", event.target.value)} placeholder="Repeat your password" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
              <div className="sm:col-span-2"><label htmlFor="register-referral" className="mb-2 block text-xs font-bold text-slate-300">Referral code <span className="font-normal text-slate-500">(optional)</span></label><Input id="register-referral" ref={referralInput} placeholder="Enter a referral code" className="h-11 border-[#1E4A7A] bg-[#07172f] text-white" /></div>
            </div>
            <Button disabled={submitting} className="mt-6 h-12 w-full bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6] disabled:opacity-60">
              {submitting ? "Creating account…" : <>Create account <ArrowRight size={17} className="ml-2" /></>}
            </Button>
          </form>
          <p className="mt-5 border-t border-[#1E4A7A]/60 pt-5 text-center text-sm text-slate-400">Already have an account? <Link href="/login" className="font-black text-[#14E5A5] hover:text-[#5df0c0]">Sign in</Link></p>
        </section>
      </div>
    </main>
  );
}
