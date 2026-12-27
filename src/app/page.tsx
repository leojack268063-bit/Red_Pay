import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BadgeCheck, Gift, ShieldCheck, WalletCards } from "lucide-react";
import moneyImage from "@/images/money1.png";

const highlights = [
  { icon: Gift, title: "Earn through tasks", detail: "Take on daily activities and track your rewards in one place." },
  { icon: WalletCards, title: "A wallet that’s clear", detail: "See your balance, activity, and eligible earnings at a glance." },
  { icon: ShieldCheck, title: "Stay in control", detail: "Review your account activity and get help whenever you need it." },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#020b1a] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_5%,rgba(37,99,235,0.28),transparent_38rem)]" />
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <header className="flex items-center justify-between border-b border-white/10 py-5">
          <Link href="/" className="flex items-center gap-3" aria-label="RedPay home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A]">R</span>
            <span>
              <span className="block text-lg font-black tracking-tight">REDPAY</span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">Rewards wallet</span>
            </span>
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-300 transition hover:text-white">Login</Link>
            {/* <Link href="/register" className="rounded-xl bg-[#14E5A5] px-4 py-2.5 text-sm font-black text-[#020B1A] transition hover:bg-[#2ff0b6]">Create account</Link> */}
          </nav>
        </header>

        <section className="grid min-h-[620px] items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#14E5A5]/25 bg-[#14E5A5]/10 px-3 py-1.5 text-xs font-bold text-[#5df0c0]">
              <BadgeCheck size={15} /> Your rewards, in one place
            </div>
            <h1 className="mt-6 text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
              Make every small win <span className="text-[#14E5A5]">count.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              Welcome to RedPay. Keep up with daily tasks, follow your rewards, and manage your wallet from a clear, easy-to-use dashboard.
            </p>
          </div>

          <div className="relative -mt-30 mx-auto h-[430px] w-full max-w-lg sm:h-[520px]">
            <div aria-hidden="true" className="absolute inset-8 rounded-full bg-[#2563EB]/15 blur-3xl overflow-hidden" />
            <Image
              src={moneyImage}
              alt="A person using a phone while holding cash"
              priority
              className="absolute bottom-0 -right-20 z-0 h-[96%] w-auto max-w-[96%] object-contain object-bottom opacity-90 mix-blend-lighten [mask-image:linear-gradient(to_bottom,black_82%,transparent_100%)]"
            />
            
            <div className="absolute inset-x-0 bottom-0 z-10 rounded-2xl bg-gradient-to-t from-[#020B1A]/95 via-[#020B1A]/80 to-transparent px-4 pb-4 pt-16 sm:px-5 sm:pb-5">
              <div className="flex flex-wrap gap-3">
                <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-[#14E5A5] px-5 py-3.5 text-sm font-black text-[#020B1A] transition hover:bg-[#2ff0b6]">
                  Get started <ArrowRight size={17} />
                </Link>
               <div className="absolut left-0 top-30 z-10 w-[min(17rem,78%)] rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/85 p-4 shadow-xl shadow-black/30 backdrop-blur-md sm:left-2 sm:top-8 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><WalletCards size={20} /></span>
                <div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Your RedPay overview</p><p className="mt-1 text-sm font-black text-white">Tasks · Wallet · Activity</p></div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#1E4A7A]/60 pt-3">
                <span className="text-xs text-slate-400">Your dashboard, all in one place</span>
                <Gift size={17} className="shrink-0 text-[#14E5A5]" />
              </div>
            </div>
              </div>
              <p className="mt-3 text-xs text-slate-300">Create an account to access your personal RedPay dashboard.</p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 border-t border-white/10 py-10 md:grid-cols-3">
          {highlights.map(({ icon: Icon, title, detail }) => (
            <article key={title} className="rounded-2xl border border-[#1E4A7A]/60 bg-[#0B1E3F]/60 p-5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]"><Icon size={20} /></span>
              <h2 className="mt-4 font-black">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">{detail}</p>
            </article>
          ))}
        </section>
        <footer className="flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-slate-500 sm:flex-row">
          <span>RedPay</span>
          <span>Sign in or create an account to continue to your dashboard.</span>
        </footer>
      </div>
    </main>
  );
}
