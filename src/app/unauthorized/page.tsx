import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#020B1A] p-6 text-white">
      <div className="max-w-md rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-8 text-center shadow-2xl shadow-black/30">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
          RedPay security
        </p>
        <h1 className="mt-3 text-3xl font-black">Access Denied</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          You do not have permission to access this area of RedPay.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-xl bg-[#14E5A5] px-6 py-3 text-sm font-black text-[#020B1A] transition hover:bg-[#2ff0b6]"
        >
          Return Home
        </Link>
      </div>
    </main>
  );
}
