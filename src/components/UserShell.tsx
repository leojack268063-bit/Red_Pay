"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bell, CircleHelp, Clock3, Gamepad2, Gift, History, KeyRound, LayoutGrid, Menu, Play, TrendingUp, Users, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import image1 from "@/images/image1.png";
import image2 from "@/images/image2.png";
import image3 from "@/images/image3.png";
import image4 from "@/images/image4.png";
import image5 from "@/images/image5.png";
import { Sheet, SheetClose, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";

const nav = [
  { href: "/dashboard", label: "Wallet", icon: LayoutGrid },
  { href: "/tasks", label: "Tasks", icon: Gift },
  { href: "/keys", label: "Buy New", icon: KeyRound },
  { href: "/videos", label: "Videos", icon: Play },
  { href: "/investments", label: "Investments", icon: TrendingUp },
  { href: "/spin", label: "Spin & Win", icon: Gamepad2 },
  { href: "/support", label: "Support", icon: CircleHelp },
  { href: "/history", label: "History", icon: History },
  { href: "/referrals", label: "Referral", icon: Users },
  { href: "/upgrade", label: "Upgrade", icon: ArrowUpRight },
  { href: "/withdraw", label: "Withdraw", icon: WalletCards },
];

export default function UserShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const background =
    pathname === "/keys"
      ? 'radial-gradient(circle at top, rgba(18, 48, 107, 0.76) 0%, rgba(4, 20, 46, 0.84) 45%, rgba(2, 11, 26, 0.9) 100%), url("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSFdxqXooWq2NyP92ejx-jsZI7DI-zTWmGPwW0drCxd2w&s=10") center / cover no-repeat'
      : "radial-gradient(circle at top, #12306B 0%, #04142E 45%, #020B1A 100%)";

  return (
    <div className="isolate min-h-screen pb-24 lg:pb-0 lg:pl-64" style={{ background }}>
      <Image
        src={image1}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed bottom-20 left-[30px] blur-[1px] opacity-20 -z-10 w-40 select-none"
      />
       {/* <Image
        src={image5}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed bottom-20 left-[0px] blur-[1px] opacity-20 -z-10 w-100 select-none"
      /> */}
      <Image
        src={image5}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed top-15 right-[40px] blur-[1px] opacity-20 -z-10 w-40 select-none"
      /> 
      <aside className="fixed left-0 top-0 hidden h-screen w-64 flex-col border-r border-[#1E4A7A]/40 bg-[#04142E]/95 px-5 py-6 lg:flex">
        <Link href="/dashboard" className="mb-8 flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A]">R</div>
          <div>
            <div className="text-xl font-black tracking-tight text-white">REDPAY</div>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">Rewards Wallet</div>
          </div>
        </Link>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {nav.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${active ? "bg-[#14E5A5]/12 text-[#14E5A5]" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>
                <Icon size={19} strokeWidth={active ? 2.5 : 2} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl bg-[#132238] p-4 text-white">
          <Clock3 size={19} className="mb-3 text-[#ffd166]" />
          <p className="text-sm font-bold">Next reward</p>
          <p className="mt-1 text-xs text-slate-300">₦15,000 in 2 hours</p>
          <Link href="/tasks" className="mt-3 block text-xs font-black text-[#ffd166]">VIEW TASKS →</Link>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-[#1E4A7A]/40 bg-[#04142E]/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <Sheet>
            <SheetTrigger asChild>
              <button aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl border border-[#1E4A7A] bg-[#0B1E3F] text-slate-200"><Menu size={21}/></button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[82%] max-w-sm flex-col gap-0 border-r border-[#1E4A7A]/50 bg-[#04142E]/95 px-5 py-6 text-white backdrop-blur-xl">
              <SheetTitle className="mb-8 flex items-center gap-3 pr-10 text-left text-white">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A]">R</span>
                <span>
                  <span className="block text-lg font-black tracking-tight">REDPAY</span>
                  <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">Rewards Wallet</span>
                </span>
              </SheetTitle>
              <p className="mb-3 px-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">Your account</p>
              <nav aria-label="Mobile navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                {nav.map((item)=>{
                  const active=pathname===item.href || (item.href!=="/dashboard" && pathname.startsWith(`${item.href}/`));
                  const Icon=item.icon;
                  return <SheetClose asChild key={item.href}><Link href={item.href} aria-current={active?"page":undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${active?"bg-[#14E5A5]/12 text-[#14E5A5] shadow-[inset_2px_0_0_#14E5A5]":"text-slate-400 hover:bg-white/5 hover:text-white"}`}><Icon size={19} strokeWidth={active?2.5:2}/>{item.label}</Link></SheetClose>;
                })}
              </nav>
              <div className="mt-5 rounded-2xl border border-[#1E4A7A]/50 bg-[#132238] p-4 text-white">
                <Clock3 size={19} className="mb-3 text-[#ffd166]" />
                <p className="text-sm font-bold">Next reward</p>
                <p className="mt-1 text-xs text-slate-300">₦15,000 in 2 hours</p>
                <SheetClose asChild><Link href="/tasks" className="mt-3 block text-xs font-black text-[#ffd166]">VIEW TASKS →</Link></SheetClose>
              </div>
            </SheetContent>
          </Sheet>
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] font-black text-[#020B1A]">R</div>
            <span className="font-black tracking-tight text-white">REDPAY</span>
          </Link>
          <Link href="/notifications" aria-label="Notifications" className="relative grid h-10 w-10 place-items-center rounded-full border border-[#1E4A7A] bg-[#0B1E3F] text-slate-200">
            <Bell size={19} />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-[#ea1831]" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 lg:px-8 lg:py-8">{children}</main>

      <nav className="fixed bottom-0 left-0 z-40 w-full border-t border-[#1E4A7A]/60 bg-[#04142E]/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl justify-between">
          {nav.filter((item) => ["/dashboard", "/tasks", "/support", "/referrals"].includes(item.href)).map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={`flex min-w-16 flex-col items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-bold ${active ? "text-[#14E5A5]" : "text-slate-400"}`}>
                <Icon size={21} strokeWidth={active ? 2.7 : 2} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
