"use client";

import { useEffect, useState } from "react";
import { CreditCard, Gift, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

type Notification = { id: string; title: string; body: string | null; type: string | null; read_at: string | null; created_at: string };
const iconForType = (type: string | null) => {
  if (type === "payment" || type === "withdrawal") return CreditCard;
  if (type === "task" || type === "membership") return Gift;
  return ShieldCheck;
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/me/notifications").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load notifications");
      setNotifications(body.notifications ?? []);
      setError("");
    }).catch((loadError: unknown) => {
      console.error("[Notifications] Failed to load Supabase notifications", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load notifications");
    });
  }, []);

  async function markRead() {
    const response = await fetch("/api/me/notifications", { method: "PATCH" });
    const body = await response.json();
    if (!response.ok) {
      console.error("[Notifications] Failed to update Supabase notifications", body.error);
      toast.error(body.error ?? "Could not mark notifications as read");
      return;
    }
    setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
  }

  return <div className="space-y-5"><section className="flex items-end justify-between"><div><p className="text-xs font-black uppercase tracking-[0.18em] text-[#ea1831]">Inbox</p><h1 className="mt-1 text-2xl font-black text-[#132238]">Notifications</h1></div><button onClick={()=>void markRead()} disabled={!notifications.some((item)=>!item.read_at)} className="text-xs font-black text-[#ea1831] disabled:text-slate-400">Mark all read</button></section>
    {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
    <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white">{notifications.length?notifications.map((item)=>{const Icon=iconForType(item.type);return <article key={item.id} className={`flex gap-3 border-b border-slate-100 p-4 last:border-0 ${!item.read_at?"bg-red-50/40":""}`}><div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Icon size={18}/></div><div className="min-w-0"><p className="text-sm font-black text-[#132238]">{item.title}</p>{item.body&&<p className="mt-1 text-sm text-slate-600">{item.body}</p>}<p className="mt-1 text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</p></div></article>}) : <p className="p-10 text-center text-sm text-slate-400">{error?"Notifications could not be loaded":"No notifications yet."}</p>}</section>
  </div>;
}
