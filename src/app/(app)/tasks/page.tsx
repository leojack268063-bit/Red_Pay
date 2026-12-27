"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, CalendarCheck, Check, Clock3, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Task = { id: string; title: string; description: string | null; reward_amount: number };
type Submission = { id: string; task_id: string; status: string; reward_credited: boolean; completion_date: string; created_at: string };

const money = (value: number) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`;

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState("");
  const [today, setToday] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/tasks");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load tasks");
      setTasks(body.tasks ?? []);
      setSubmissions(body.submissions ?? []);
      setError("");
    } catch (loadError) {
      console.error("[Tasks] Failed to load Supabase task data", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load tasks");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/tasks").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load tasks");
      if (!active) return;
      setTasks(body.tasks ?? []);
      setSubmissions(body.submissions ?? []);
      setToday(new Date().toISOString().slice(0, 10));
      setError("");
    }).catch((loadError: unknown) => {
      console.error("[Tasks] Failed to load Supabase task data", loadError);
      if (active) setError(loadError instanceof Error ? loadError.message : "Could not load tasks");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const todaySubmissions = useMemo(() => submissions.filter((submission) => submission.completion_date === today), [submissions, today]);
  const completedReward = todaySubmissions
    .filter((submission) => submission.status === "approved" && submission.reward_credited)
    .reduce((total, submission) => total + Number(tasks.find((task) => task.id === submission.task_id)?.reward_amount ?? 0), 0);
  const progress = tasks.length ? Math.min(100, (todaySubmissions.length / tasks.length) * 100) : 0;

  async function submitTask(taskId: string) {
    setSubmitting(taskId);
    try {
      const response = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not submit task");
      toast.success("Task submitted for review. Rewards are credited after approval.");
      await load();
    } catch (submitError) {
      console.error("[Tasks] Failed to submit task to Supabase", submitError);
      toast.error(submitError instanceof Error ? submitError.message : "Could not submit task");
    } finally {
      setSubmitting("");
    }
  }

  return <div className="space-y-6">
    <section><p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Daily rewards</p><h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Your tasks, your progress</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Active tasks and review status are loaded from your RedPay account.</p></section>
    {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}
    <section className="grid gap-4 md:grid-cols-[1.4fr_0.6fr]">
      <div className="rounded-3xl border border-[#1E4A7A]/70 bg-gradient-to-br from-[#102954] to-[#0B1E3F] p-5 text-white sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Approved rewards today</p><p className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{money(completedReward)}</p><p className="mt-1 text-sm text-slate-400">Only verified task submissions are included.</p></div><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#14E5A5]/10 text-[#14E5A5]"><Trophy size={22} /></span></div><div className="mt-6"><div className="flex items-center justify-between text-xs font-bold"><span className="text-slate-300">Today&apos;s submissions</span><span className="text-[#14E5A5]">{todaySubmissions.length} of {tasks.length}</span></div><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#14E5A5] to-[#2563EB]" style={{ width: `${progress}%` }} /></div></div></div>
      <div className="flex items-center gap-4 rounded-3xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#2563EB]/15 text-[#60A5FA]"><CalendarCheck size={21} /></span><div><p className="text-sm font-black text-white">Rewards are reviewed</p><p className="mt-1 text-xs leading-5 text-slate-400">Task submissions stay pending until an administrator verifies them.</p></div></div>
    </section>
    <section><div className="mb-3 flex items-end justify-between gap-3"><div><h2 className="text-lg font-black text-white">Available tasks</h2><p className="mt-1 text-xs text-slate-400">Each task can be submitted once per day.</p></div><Badge variant="outline" className="border-[#1E4A7A] bg-[#0B1E3F] text-slate-300">{tasks.length} active</Badge></div>
      {loading ? <p className="py-8 text-center text-sm text-slate-400">Loading tasks…</p> : tasks.length ? <div className="grid gap-3">{tasks.map((task) => {
        const submission = todaySubmissions.find((item) => item.task_id === task.id);
        const status = submission?.status;
        return <article key={task.id} className="flex items-center gap-3 rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4 sm:gap-4 sm:p-5"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${status === "approved" ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-[#2563EB]/15 text-[#60A5FA]"}`}>{status === "approved" ? <Check size={20} /> : status === "pending" ? <Clock3 size={20} /> : <BadgeCheck size={20} />}</span><div className="min-w-0 flex-1"><h3 className="text-sm font-black text-white">{task.title}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{task.description || "Complete the activity and send it for review."}</p><Badge variant="outline" className="mt-2 border-[#14E5A5]/20 bg-[#14E5A5]/10 text-[#5df0c0]">+{money(task.reward_amount)}</Badge></div><Button onClick={() => void submitTask(task.id)} disabled={Boolean(status) || submitting === task.id} size="sm" className="shrink-0 bg-[#14E5A5] text-[#020B1A] hover:bg-[#2ff0b6]">{status === "approved" ? "Approved" : status === "pending" ? "Under review" : submitting === task.id ? "Submitting…" : "Submit task"}</Button></article>;
      })}</div> : !error && <p className="rounded-xl border border-[#1E4A7A]/60 bg-[#0B1E3F] p-8 text-center text-sm text-slate-400">There are no active tasks right now.</p>}
    </section>
  </div>;
}
