"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Headset, LoaderCircle, Send, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type Conversation = {
  id: string;
  user_id: string;
  status: string;
  needs_human: boolean;
  updated_at: string;
  profiles?: { full_name?: string | null; username?: string | null } | null;
};

type SupportMessage = {
  id: string;
  body: string;
  sender_role: string;
  role: string;
  created_at: string;
};

function statusLabel(conversation: Conversation) {
  if (conversation.status === "resolved" || conversation.status === "closed") return "Resolved";
  if (conversation.status === "needs-human" && conversation.needs_human) return "Awaiting human support";
  if (conversation.status === "human-responding") return "Human agent responding";
  return "AI handling";
}

function statusClass(conversation: Conversation) {
  if (conversation.status === "resolved" || conversation.status === "closed") {
    return "border-slate-700 bg-slate-800 text-slate-300";
  }
  if (conversation.status === "needs-human" && conversation.needs_human) {
    return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  }
  if (conversation.status === "human-responding") {
    return "border-[#14E5A5]/30 bg-[#14E5A5]/10 text-[#14E5A5]";
  }
  return "border-[#1E4A7A] bg-[#0B1E3F] text-slate-300";
}

export default function AdminSupport() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [message, setMessage] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [resolving, setResolving] = useState(false);

  const loadConversations = useCallback(async (quiet = false) => {
    try {
      const response = await fetch("/api/admin/support", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load conversations");
      const nextConversations: Conversation[] = body.conversations ?? [];
      setConversations(nextConversations);
      setPendingCount(body.pendingHumanCount ?? 0);
      setSelected((current) => current
        ? nextConversations.find((conversation) => conversation.id === current.id) ?? null
        : null);
    } catch (error) {
      console.error("[Admin support] Failed to load Supabase conversations", error);
      if (!quiet) toast.error(error instanceof Error ? error.message : "Could not load conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string, quiet = false) => {
    try {
      const response = await fetch(`/api/admin/support?conversationId=${encodeURIComponent(conversationId)}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load messages");
      setMessages(body.messages ?? []);
    } catch (error) {
      console.error("[Admin support] Failed to load Supabase messages", error);
      if (!quiet) toast.error(error instanceof Error ? error.message : "Could not load messages");
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadConversations(), 0);
    const interval = window.setInterval(() => void loadConversations(true), 10_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadConversations]);

  const selectedId = selected?.id;

  useEffect(() => {
    if (!selectedId) return;

    const initialLoad = window.setTimeout(() => void loadMessages(selectedId), 0);
    const interval = window.setInterval(() => void loadMessages(selectedId, true), 5_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [selectedId, loadMessages]);

  function openConversation(conversation: Conversation) {
    setMessages([]);
    setSelected(conversation);
  }

  async function sendReply() {
    if (!selected || !message.trim() || sending) return;
    setSending(true);
    try {
      const response = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: selected.id, message }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not send reply");
      setMessage("");
      await Promise.all([loadMessages(selected.id, true), loadConversations(true)]);
      if (body.warning) {
        toast.warning(body.warning);
      } else {
        toast.success("Reply sent to the customer");
      }
    } catch (error) {
      console.error("[Admin support] Failed to send Supabase reply", error);
      toast.error(error instanceof Error ? error.message : "Could not send reply");
    } finally {
      setSending(false);
    }
  }

  async function resolveConversation() {
    if (!selected || resolving) return;
    setResolving(true);
    try {
      const response = await fetch("/api/admin/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve", conversationId: selected.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not resolve conversation");
      setSelected(null);
      setMessages([]);
      await loadConversations(true);
      toast.success("Conversation and its messages were deleted");
    } catch (error) {
      console.error("[Admin support] Failed to resolve conversation", error);
      toast.error(error instanceof Error ? error.message : "Could not resolve conversation");
    } finally {
      setResolving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">Customer care</p>
          <h1 className="mt-1 text-2xl font-black text-white">Support Inbox</h1>
          <p className="mt-1 text-sm text-slate-400">Review customer conversations and respond to requests for human support.</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/[0.08] px-3 py-2 text-sm font-bold text-amber-200">
          <Headset size={16} />
          {pendingCount} waiting for a human
        </div>
      </div>

      <section className="grid min-h-[600px] overflow-hidden rounded-2xl border border-[#1E4A7A]/60 bg-[#04142E]/90 shadow-xl shadow-black/10 lg:grid-cols-[280px_minmax(0,1fr)_220px]">
        <aside className="border-b border-[#1E4A7A]/50 p-3 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between px-2 py-1">
            <p className="text-[10px] font-black tracking-[0.16em] text-slate-500">CONVERSATIONS</p>
            {pendingCount > 0 && <Badge className="border-0 bg-[#ea1831] text-white">{pendingCount} NEW</Badge>}
          </div>
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto lg:max-h-[530px]">
            {loading && <p className="px-3 py-5 text-sm text-slate-500">Loading conversations...</p>}
            {!loading && conversations.length === 0 && <p className="px-3 py-5 text-sm text-slate-500">No support conversations yet.</p>}
            {conversations.map((conversation) => (
              <button
                key={conversation.id}
                onClick={() => void openConversation(conversation)}
                className={`w-full rounded-xl p-3 text-left transition ${selected?.id === conversation.id ? "bg-[#0B1E3F] ring-1 ring-[#14E5A5]/30" : "hover:bg-white/[0.04]"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-black text-white">{conversation.profiles?.full_name || "RedPay user"}</p>
                  {conversation.status === "needs-human" && conversation.needs_human && <span aria-label="New human support request" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-400" />}
                </div>
                <p className="mt-1 truncate text-xs text-slate-500">@{conversation.profiles?.username || "unknown"}</p>
                <Badge variant="outline" className={`mt-2 border text-[10px] ${statusClass(conversation)}`}>{statusLabel(conversation)}</Badge>
              </button>
            ))}
          </div>
        </aside>

        <div className="flex min-h-[420px] flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E4A7A]/50 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-white">{selected?.profiles?.full_name || (selected ? "RedPay user" : "Select a conversation")}</p>
              {selected && <p className="mt-0.5 text-xs text-slate-500">@{selected.profiles?.username || "unknown"}</p>}
            </div>
            {selected && (
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={`border ${statusClass(selected)}`}>{statusLabel(selected)}</Badge>
                {selected.status !== "resolved" && selected.status !== "closed" && (
                  <Button onClick={() => void resolveConversation()} variant="outline" size="sm" disabled={resolving} className="border-[#1E4A7A] bg-[#0B1E3F] text-slate-200 hover:bg-[#102950]">
                    {resolving ? <LoaderCircle className="animate-spin" size={15} /> : <Check size={15} />}
                    Resolve
                  </Button>
                )}
              </div>
            )}
          </div>
          <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
            {!selected && <div className="grid h-full min-h-64 place-items-center text-center text-sm text-slate-500"><p>Choose a customer conversation to view the full chat history.</p></div>}
            {selected && messages.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No messages in this conversation.</p>}
            {messages.map((item) => (
              <div key={item.id} className={`flex ${item.sender_role === "human" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${item.sender_role === "human" ? "rounded-br-md bg-[#14E5A5] text-[#020B1A]" : item.sender_role === "user" ? "rounded-bl-md bg-[#0B1E3F] text-slate-100" : "rounded-bl-md bg-white/[0.08] text-slate-200"}`}>
                  <p className={`mb-1 text-[10px] font-black uppercase tracking-wide ${item.sender_role === "human" ? "text-[#075c43]" : "text-slate-400"}`}>
                    {item.sender_role === "human" ? "You · Human support" : item.sender_role === "user" ? "Customer" : "RedPay AI"}
                  </p>
                  <p className="whitespace-pre-wrap">{item.body}</p>
                  <time className={`mt-2 block text-right text-[10px] ${item.sender_role === "human" ? "text-[#075c43]/70" : "text-slate-500"}`}>
                    {new Date(item.created_at).toLocaleString()}
                  </time>
                </div>
              </div>
            ))}
          </div>
          {selected && selected.status !== "resolved" && selected.status !== "closed" && (
            <div className="flex gap-2 border-t border-[#1E4A7A]/50 p-3">
              <Input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Write a reply to the customer..."
                disabled={sending}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void sendReply();
                  }
                }}
                className="border-[#1E4A7A] bg-[#020B1A] text-white placeholder:text-slate-500"
              />
              <Button onClick={() => void sendReply()} disabled={sending || !message.trim()} className="bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]">
                {sending ? <LoaderCircle className="animate-spin" size={17} /> : <Send size={17} />}
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
          )}
        </div>

        <aside className="hidden border-l border-[#1E4A7A]/50 p-4 lg:block">
          <p className="text-[10px] font-black tracking-[0.16em] text-slate-500">CUSTOMER DETAILS</p>
          {selected ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-2">
                <UserRound size={16} className="text-[#14E5A5]" />
                <p className="text-sm font-bold text-white">{selected.profiles?.full_name || "RedPay user"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">Username</p>
                <p className="mt-1 text-sm text-slate-300">@{selected.profiles?.username || "unknown"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">User ID</p>
                <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{selected.user_id}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">Last activity</p>
                <p className="mt-1 text-xs text-slate-300">{new Date(selected.updated_at).toLocaleString()}</p>
              </div>
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">Select a conversation to view customer details.</p>}
        </aside>
      </section>
    </div>
  );
}
