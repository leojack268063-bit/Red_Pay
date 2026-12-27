"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Ban,
  Building2,
  CreditCard,
  Gamepad2,
  Landmark,
  Menu,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Store,
  TicketCheck,
  Timer,
  TrendingUp,
  Users,
  Video,
  WalletCards,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AdminRole } from "@/lib/auth/admin";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const items = [
  { href: "/admin", label: "Overview", icon: BarChart3 },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/wallet", label: "Wallet", icon: WalletCards },
  { href: "/admin/payments", label: "Payment Verification", icon: CreditCard },
  { href: "/admin/withdrawals", label: "Withdrawals", icon: Landmark },
  { href: "/admin/bank-accounts", label: "Bank Accounts", icon: Building2 },
  { href: "/admin/tasks", label: "Daily Tasks", icon: TicketCheck },
  { href: "/admin/tap-earn", label: "Tap & Earn", icon: Timer },
  { href: "/admin/videos", label: "Videos", icon: Video },
  { href: "/admin/investments/plans", label: "Investment Plans", icon: TrendingUp },
  { href: "/admin/investments/orders", label: "Investment Orders", icon: CreditCard },
  { href: "/admin/games/spin", label: "Spin & Win", icon: Gamepad2 },
  { href: "/admin/memberships", label: "Memberships", icon: ShieldCheck },
  { href: "/admin/products", label: "Access Products", icon: Store },
  { href: "/admin/support", label: "Support Inbox", icon: MessageSquareText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminShell({
  children,
  role,
}: {
  children: ReactNode;
  role: AdminRole;
}) {
  const pathname = usePathname();
  const [pendingSupportCount, setPendingSupportCount] = useState(0);
  const visibleItems = items.filter(
    (item) => role === "owner" || item.href !== "/admin/settings",
  );
  const activeItem = visibleItems.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)),
  );
  const roleLabel = role.replaceAll("_", " ");

  useEffect(() => {
    let active = true;

    async function loadPendingSupport() {
      try {
        const response = await fetch("/api/admin/support?summary=1", {
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok)
          throw new Error(
            body.error ?? "Could not load pending support requests",
          );
        if (active) setPendingSupportCount(body.pendingHumanCount ?? 0);
      } catch (error) {
        console.error(
          "[Admin navigation] Failed to load pending support count",
          error,
        );
      }
    }

    void loadPendingSupport();
    const interval = window.setInterval(
      () => void loadPendingSupport(),
      15_000,
    );
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  function renderNavigation(mobile = false) {
    return (
      <nav aria-label="Admin navigation" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
          const link = (
            <Link
              href={item.href}
              className={`group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${
                active
                  ? "bg-[#14E5A5]/10 text-[#14E5A5] shadow-[inset_2px_0_0_#14E5A5]"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span
                className={`grid h-8 w-8 place-items-center rounded-lg transition ${active ? "bg-[#14E5A5]/10" : "bg-white/[0.03] group-hover:bg-white/[0.06]"}`}
              >
                <Icon size={17} strokeWidth={active ? 2.5 : 2} />
              </span>
              <span className="flex-1">{item.label}</span>
              {item.href === "/admin/support" && pendingSupportCount > 0 && (
                <span
                  aria-label={`${pendingSupportCount} pending human support requests`}
                  className="grid min-h-5 min-w-5 place-items-center rounded-full bg-[#ea1831] px-1.5 text-[10px] font-black leading-none text-white"
                >
                  {pendingSupportCount > 99 ? "99+" : pendingSupportCount}
                </span>
              )}
            </Link>
          );
          return mobile ? (
            <SheetClose asChild key={item.href}>
              {link}
            </SheetClose>
          ) : (
            <div key={item.href}>{link}</div>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="admin-theme min-h-screen bg-[#020B1A] text-white lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[#1E4A7A]/50 bg-[#04142E]/95 px-4 py-6 backdrop-blur-xl lg:flex">
        <Link href="/admin" className="mb-9 flex items-center gap-3 px-2">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-lg font-black text-[#020B1A] shadow-lg shadow-[#14E5A5]/10">
            R
          </span>
          <span>
            <span className="block text-lg font-black tracking-tight text-white">
              REDPAY
            </span>
            <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.24em] text-slate-500">
              Admin workspace
            </span>
          </span>
        </Link>

        <p className="mb-3 px-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">
          Manage platform
        </p>
        {renderNavigation()}

        <div className="mt-auto rounded-2xl border border-[#1E4A7A]/60 bg-gradient-to-br from-[#0B1E3F] to-[#07172F] p-4">
          <div className="flex items-center gap-2 text-[#14E5A5]">
            <ShieldCheck size={17} />
            <p className="text-xs font-black uppercase tracking-wider">
              Protected access
            </p>
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-400">
            Admin actions are verified against your RedPay role.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center gap-2 text-xs font-black text-white transition hover:text-[#14E5A5]"
          >
            Return to account <ArrowUpRight size={14} />
          </Link>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-[#1E4A7A]/50 bg-[#04142E]/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet>
              <SheetTrigger asChild>
                <button
                  aria-label="Open admin menu"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#1E4A7A]/70 bg-[#0B1E3F] text-slate-200 transition hover:border-[#14E5A5]/50 hover:text-[#14E5A5] lg:hidden"
                >
                  <Menu size={19} />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[84%] max-w-xs border-r border-[#1E4A7A]/60 bg-[#04142E] px-4 text-white"
              >
                <SheetTitle className="mb-8 flex items-center gap-3 text-white">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#14E5A5] to-[#2563EB] font-black text-[#020B1A]">
                    R
                  </span>
                  RedPay Admin
                </SheetTitle>
                {renderNavigation(true)}
                <SheetClose asChild>
                  <Link
                    href="/dashboard"
                    className="mt-6 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-400 hover:bg-white/5 hover:text-white"
                  >
                    <Ban size={17} /> Exit admin
                  </Link>
                </SheetClose>
              </SheetContent>
            </Sheet>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                RedPay / Administration
              </p>
              <h1 className="mt-0.5 truncate text-sm font-black text-white sm:text-base">
                {activeItem?.label ?? "Admin workspace"}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-[#14E5A5]/20 bg-[#14E5A5]/[0.07] px-3 py-1.5 text-[10px] font-bold text-[#9df5d9] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#14E5A5]" /> Secure
              workspace
            </span>
            <span className="rounded-full border border-[#1E4A7A]/70 bg-[#0B1E3F] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-300">
              {roleLabel}
            </span>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#14E5A5] to-[#2563EB] text-xs font-black text-[#020B1A]">
              A
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
        {children}
      </main>
    </div>
  );
}
