"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Headset,
  Mail,
  MessageCircle,
  Send,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type ChatMessage = {
  id: string;
  role: "bot" | "user";
  senderRole: "ai" | "human" | "user";
  text: string;
  createdAt: string;
};

type Conversation = {
  status: string;
  needs_human: boolean;
};

function toChatMessages(
  messages: Array<{
    id: string;
    role: string;
    sender_role: string;
    body: string;
    created_at: string;
  }>,
): ChatMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role === "assistant" ? "bot" : "user",
    senderRole:
      message.sender_role === "human"
        ? "human"
        : message.role === "assistant"
          ? "ai"
          : "user",
    text: message.body,
    createdAt: message.created_at,
  }));
}

function allowedContactLink(value: string, hosts: string[]) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      hosts.includes(url.hostname.toLowerCase())
      ? value
      : "";
  } catch {
    return "";
  }
}

export default function SupportPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesUserId, setMessagesUserId] = useState<string | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const hasLoadedMessagesRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);
  const loadRequestRef = useRef(0);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [supportEmail, setSupportEmail] = useState("support@redpay.app");
  const [whatsappLink, setWhatsappLink] = useState("");
  const [telegramLink, setTelegramLink] = useState("");
  const [humanStatus, setHumanStatus] = useState<
    "none" | "waiting" | "responding"
  >("none");
  const humanRequested = humanStatus !== "none";
  const visibleMessages =
    sessionUserId && messagesUserId === sessionUserId ? messages : [];
  const latestMessageId = visibleMessages.at(-1)?.id;

  const loadMessages = useCallback(async (quiet = false) => {
    const requestId = ++loadRequestRef.current;
    if (!quiet) setLoadingMessages(true);
    try {
      const response = await fetch("/api/support/messages", {
        cache: "no-store",
      });
      const body = await response.json();
      if (requestId !== loadRequestRef.current) return;
      if (!response.ok)
        throw new Error(body.error ?? "Could not load support history");

      if (typeof body.userId !== "string") {
        throw new Error("Support response did not identify its account");
      }

      if (activeUserIdRef.current !== body.userId) {
        return;
      }
      setMessagesUserId(body.userId);
      setMessages(toChatMessages(body.messages ?? []));
      const conversation = body.conversation as Conversation | null;
      setHumanStatus(
        !conversation?.needs_human ||
          conversation.status === "resolved" ||
          conversation.status === "closed"
          ? "none"
          : conversation.status === "human-responding"
            ? "responding"
            : "waiting",
      );
      setError("");
    } catch (loadError) {
      if (requestId !== loadRequestRef.current) return;
      console.error("[Support] Failed to load Supabase messages", loadError);
      if (!quiet) {
        setMessagesUserId(null);
        setMessages([]);
        setHumanStatus("none");
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load support history",
        );
      }
    } finally {
      if (requestId === loadRequestRef.current && !quiet)
        setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (activeUserIdRef.current === nextUserId) return;

      activeUserIdRef.current = nextUserId;
      setSessionUserId(nextUserId);
      loadRequestRef.current += 1;
      hasLoadedMessagesRef.current = false;
      setMessagesUserId(null);
      setMessages([]);
      setHumanStatus("none");
      setError("");
      setLoadingMessages(nextUserId !== null);
      setInput("");
      setSending(false);

      if (nextUserId) {
        window.setTimeout(() => void loadMessages(), 0);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadMessages]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || loadingMessages) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: hasLoadedMessagesRef.current ? "smooth" : "auto",
    });
    hasLoadedMessagesRef.current = true;
  }, [latestMessageId, loadingMessages]);

  useEffect(() => {
    let active = true;

    async function loadContacts() {
      try {
        const response = await fetch("/api/catalog");
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error ?? "Could not load support settings");
        if (body.errors?.settings) throw new Error(body.errors.settings);
        if (!active) return;
        if (typeof body.settings?.supportEmail === "string")
          setSupportEmail(body.settings.supportEmail);
        if (typeof body.settings?.supportWhatsappLink === "string") {
          setWhatsappLink(
            allowedContactLink(body.settings.supportWhatsappLink, [
              "wa.me",
              "api.whatsapp.com",
            ]),
          );
        }
        if (typeof body.settings?.supportTelegramLink === "string") {
          setTelegramLink(
            allowedContactLink(body.settings.supportTelegramLink, [
              "t.me",
              "telegram.me",
            ]),
          );
        }
      } catch (loadError) {
        console.error(
          "[Support] Failed to load Supabase contact settings",
          loadError,
        );
      }
    }

    void loadContacts();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void loadMessages(true);
    };
    const initialLoad = window.setTimeout(() => void loadMessages(), 0);
    const interval = window.setInterval(refresh, 5_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadMessages]);

  async function send(override?: string) {
    const text = (override ?? input).trim();
    if (!text || sending) return;

    setSending(true);
    try {
      const response = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error ?? "Support is unavailable right now");
      if (
        typeof body.userId !== "string" ||
        body.userId !== activeUserIdRef.current
      ) {
        return;
      }

      const now = new Date().toISOString();
      setMessages((current) => {
        const nextMessages: ChatMessage[] = [
          ...current,
          {
            id: `local-user-${Date.now()}`,
            role: "user",
            senderRole: "user",
            text,
            createdAt: now,
          },
        ];

        if (!body.humanMode && typeof body.reply === "string") {
          nextMessages.push({
            id: `local-reply-${Date.now()}`,
            role: "bot",
            senderRole: "ai",
            text: body.reply,
            createdAt: new Date().toISOString(),
          });
        }

        return nextMessages;
      });
      setMessagesUserId(body.userId);

      if (body.humanMode) {
        setHumanStatus("responding");
      } else if (body.escalation) {
        setHumanStatus("waiting");
      }
      setInput("");
      setError("");
      void loadMessages(true);
    } catch (sendError) {
      console.error("[Support] Failed to send Supabase message", sendError);
      setError(
        sendError instanceof Error
          ? sendError.message
          : "Support is unavailable right now",
      );
    } finally {
      setSending(false);
    }
  }

  const statusText =
    humanStatus === "responding"
      ? "Human agent handling your conversation"
      : humanStatus === "waiting"
        ? "Waiting for a human support agent"
        : "AI assistant available";
  const statusColor =
    humanStatus === "responding"
      ? "text-[#14E5A5]"
      : humanStatus === "waiting"
        ? "text-amber-300"
        : "text-slate-400";

  return (
    <div className="space-y-6">
      <section>
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
            Support centre
          </p>
          <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">
            We&apos;re here to help
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Ask a question or connect with our support team. Your conversation
            stays here so you can follow up anytime.
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200"
        >
          <p className="font-bold">{error}</p>
          <Button
            onClick={() => void loadMessages()}
            variant="outline"
            size="sm"
            className="border-red-300/20 bg-transparent text-red-100 hover:bg-red-400/10"
          >
            Try again
          </Button>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-3">
        <a
          href={`mailto:${supportEmail}`}
          className="group flex min-w-0 items-center gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 transition hover:border-[#14E5A5]/40 hover:bg-[#0D2448]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
            <Mail size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black text-white">
              Email support
            </span>
            <span className="mt-1 block truncate text-xs text-slate-400">
              {supportEmail}
            </span>
          </span>
          <ArrowUpRight
            size={16}
            className="shrink-0 text-slate-500 transition group-hover:text-[#14E5A5]"
          />
        </a>
        <a
          href={whatsappLink || undefined}
          target={whatsappLink ? "_blank" : undefined}
          rel={whatsappLink ? "noopener noreferrer" : undefined}
          aria-disabled={!whatsappLink}
          tabIndex={whatsappLink ? 0 : -1}
          className={`group flex min-w-0 items-center gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 transition ${whatsappLink ? "hover:border-emerald-400/40 hover:bg-[#0D2448]" : "cursor-not-allowed opacity-60"}`}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
            <MessageCircle size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black text-white">
              WhatsApp
            </span>
            <span className="mt-1 block truncate text-xs text-slate-400">
              {whatsappLink ? "Chat with support" : "Not configured"}
            </span>
          </span>
          {whatsappLink && (
            <ArrowUpRight
              size={16}
              className="shrink-0 text-slate-500 transition group-hover:text-emerald-300"
            />
          )}
        </a>
        <a
          href={telegramLink || undefined}
          target={telegramLink ? "_blank" : undefined}
          rel={telegramLink ? "noopener noreferrer" : undefined}
          aria-disabled={!telegramLink}
          tabIndex={telegramLink ? 0 : -1}
          className={`group flex min-w-0 items-center gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 transition ${telegramLink ? "hover:border-sky-400/40 hover:bg-[#0D2448]" : "cursor-not-allowed opacity-60"}`}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-400/10 text-sky-300">
            <Send size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black text-white">
              Telegram
            </span>
            <span className="mt-1 block truncate text-xs text-slate-400">
              {telegramLink ? "Chat with support" : "Not configured"}
            </span>
          </span>
          {telegramLink && (
            <ArrowUpRight
              size={16}
              className="shrink-0 text-slate-500 transition group-hover:text-sky-300"
            />
          )}
        </a>
      </section>

      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 shadow-xl shadow-black/10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E4A7A]/50 px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#2563EB]/15 text-[#60A5FA]">
                <Bot size={21} />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-black text-white">
                  RedPay Support
                </h2>
                <p
                  className={`mt-1 flex items-center gap-1.5 text-xs font-bold ${statusColor}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${humanStatus === "waiting" ? "bg-amber-300" : "bg-[#14E5A5]"}`}
                  />
                  {statusText}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E4A7A]/60 bg-[#07172F] px-3 py-1.5 text-[10px] font-bold text-slate-400">
              <Sparkles size={12} className="text-[#14E5A5]" /> Private
              conversation
            </span>
          </div>

          <div
            ref={messagesContainerRef}
            aria-live="polite"
            className="flex h-[min(56vh,520px)] min-h-[340px] flex-col gap-4 overflow-y-auto p-4 sm:p-5"
          >
            {loadingMessages ? (
              <div className="grid flex-1 place-items-center text-sm text-slate-400">
                Loading your conversation…
              </div>
            ) : visibleMessages.length ? (
              visibleMessages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <article
                    className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${message.role === "user" ? "rounded-br-md bg-[#14E5A5] text-[#020B1A]" : "rounded-bl-md border border-[#1E4A7A]/50 bg-[#07172F] text-slate-200"}`}
                  >
                    <p
                      className={`mb-1.5 text-[10px] font-black uppercase tracking-[0.12em] ${message.role === "user" ? "text-[#075c43]" : message.senderRole === "human" ? "text-[#14E5A5]" : "text-[#60A5FA]"}`}
                    >
                      {message.role === "user"
                        ? "You"
                        : message.senderRole === "human"
                          ? "Human support"
                          : "RedPay assistant"}
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-6">
                      {message.text}
                    </p>
                    <time
                      className={`mt-2 block text-right text-[10px] ${message.role === "user" ? "text-[#075c43]/70" : "text-slate-500"}`}
                    >
                      {new Date(message.createdAt).toLocaleTimeString("en-NG", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </time>
                  </article>
                </div>
              ))
            ) : (
              <div className="grid flex-1 place-items-center py-8 text-center">
                <div className="max-w-sm">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-[#14E5A5]/15 bg-[#14E5A5]/10 text-[#14E5A5]">
                    <MessageCircle size={24} />
                  </span>
                  <h3 className="mt-4 text-base font-black text-white">
                    Start a conversation
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    Ask us about payments, memberships, withdrawals, tasks, or
                    anything else in your account.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {["Payment help", "Membership help", "Withdrawal help"].map(
                      (prompt) => (
                        <button
                          key={prompt}
                          onClick={() =>
                            void send(`I need ${prompt.toLowerCase()}`)
                          }
                          disabled={sending}
                          className="rounded-full border border-[#1E4A7A] bg-[#0B1E3F] px-3 py-2 text-xs font-bold text-slate-300 transition hover:border-[#14E5A5]/40 hover:text-white disabled:opacity-50"
                        >
                          {prompt}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <form
            className="border-t border-[#1E4A7A]/50 bg-[#07172F]/70 p-3 sm:p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <label className="sr-only" htmlFor="support-message">
              Your message
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="support-message"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Write a message…"
                disabled={sending}
                className="h-11 min-w-0 border-[#1E4A7A] bg-[#020B1A] text-white placeholder:text-slate-500 focus-visible:ring-[#14E5A5]/40"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send message"
                disabled={sending || !input.trim()}
                className="h-11 w-11 shrink-0 rounded-xl bg-[#14E5A5] text-[#020B1A] hover:bg-[#2ff0b6] disabled:bg-slate-700 disabled:text-slate-400"
              >
                <Send size={17} />
              </Button>
            </div>
            <p className="mt-2 px-1 text-[10px] text-slate-500">
              Press Enter to send. Replies will appear in this conversation.
            </p>
          </form>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
              Conversation status
            </p>
            <div className="mt-4 flex items-start gap-3">
              <span
                className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${humanStatus === "responding" ? "bg-[#14E5A5]/10 text-[#14E5A5]" : humanStatus === "waiting" ? "bg-amber-400/10 text-amber-300" : "bg-[#2563EB]/15 text-[#60A5FA]"}`}
              >
                {humanRequested ? <UserRound size={18} /> : <Bot size={18} />}
              </span>
              <div>
                <p className={`text-sm font-black ${statusColor}`}>
                  {statusText}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-400">
                  {humanStatus === "responding"
                    ? "An agent has joined. Their reply will be posted here."
                    : humanStatus === "waiting"
                      ? "Your request is in the queue. Keep this chat open or return later."
                      : "The assistant can help with common account and payment questions."}
                </p>
              </div>
            </div>
          </section>
        </aside>
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5 shadow-xl shadow-black/10 sm:p-6">
        <div className="flex flex-col items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#14E5A5]">
            <Headset size={25} />
          </span>

          <h2 className="mt-4 text-lg font-black text-white">
            Need to speak with a real person?
          </h2>

          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-400">
            Our support team is available to help with issues that need personal
            attention. Request a human agent and we&apos;ll connect you through
            this chat.
          </p>

          {humanStatus === "none" ? (
            <Button
              onClick={() =>
                void send("I would like to speak to a human support agent.")
              }
              disabled={sending}
              className="mt-5 h-12 w-full max-w-sm rounded-xl bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6] disabled:opacity-50"
            >
              <Headset size={18} />
              {sending ? "Sending request..." : "Talk to a person"}
            </Button>
          ) : (
            <div className="mt-5 w-full max-w-lg rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4">
              <div className="flex items-center justify-center gap-2 text-amber-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300" />
                <p className="text-sm font-black">
                  {humanStatus === "responding"
                    ? "You're connected to human support"
                    : "Your request has been received"}
                </p>
              </div>

              <p className="mt-2 text-sm leading-6 text-slate-300">
                {humanStatus === "responding"
                  ? "A support agent is responding to you. Continue the conversation in the chat above."
                  : "Please wait a little while. We're notifying an administrator and connecting you with a human support agent. You can leave this page and return later."}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
