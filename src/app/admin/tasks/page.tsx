"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

type Task = {
  id: string;
  title: string;
  description: string | null;
  reward_amount: number;
  icon: string;
  task_type: string;
  is_active: boolean;
  daily_limit: number;
  created_at?: string;
  updated_at?: string;
};
type Submission = { id: string; task_id: string; user_id: string; reward: number; created_at: string; profile: { full_name: string; username: string } | null };

export default function AdminTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [form, setForm] = useState({ title: "", description: "", reward: "" });
  const [error, setError] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/admin/tasks");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load tasks");
      setTasks(body.tasks ?? []);
      setSubmissions(body.submissions ?? []);
      setError("");
    } catch (loadError) {
      console.error("[Admin tasks] Failed to load Supabase data", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load tasks");
    }
  }
  useEffect(() => {
    fetch("/api/admin/tasks").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load tasks");
      setTasks(body.tasks ?? []);
      setSubmissions(body.submissions ?? []);
      setError("");
    }).catch((loadError: unknown) => {
      console.error("[Admin tasks] Failed to load Supabase data", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load tasks");
    });
  }, []);

  async function createTask() {
    const response = await fetch("/api/admin/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const body = await response.json();
    if (!response.ok) { toast.error(body.error ?? "Could not create task"); return; }
    setForm({ title: "", description: "", reward: "" });
    toast.success("Task saved to Supabase");
    await load();
  }

  async function updateTask(task: Task, changes: Partial<Task>) {
    const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, ...changes }) });
    const body = await response.json();
    if (!response.ok) { toast.error(body.error ?? "Could not update task"); return; }
    setTasks((items) => items.map((item) => item.id === task.id ? body.task : item));
  }

  async function reviewSubmission(id: string, decision: "approved" | "rejected") {
    const response = await fetch("/api/admin/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ completionId: id, decision }) });
    const body = await response.json();
    if (!response.ok) { toast.error(body.error ?? "Could not review submission"); return; }
    toast.success(`Task submission ${decision}`);
    await load();
  }

  return <div className="space-y-5">
    <div><p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Rewards</p><h1 className="mt-1 text-2xl font-black text-[#132238]">Daily Tasks</h1><p className="mt-1 text-sm text-slate-500">Task definitions and submissions are stored in Supabase.</p></div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-black text-[#132238]">Create task</h2><div className="mt-4 grid gap-3 sm:grid-cols-3"><div><Label>Title</Label><Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-2" /></div><div><Label>Description</Label><Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-2" /></div><div><Label>Reward (₦)</Label><Input inputMode="decimal" value={form.reward} onChange={(event) => setForm({ ...form, reward: event.target.value.replace(/[^\d.]/g, "") })} className="mt-2" /></div></div><Button onClick={createTask} disabled={!form.title.trim() || !form.reward} className="mt-4 bg-[#ea1831] text-white"><Plus size={16} className="mr-2" />Save task</Button></section>
    <section className="space-y-2"><h2 className="font-black text-[#132238]">Task catalog</h2>{tasks.map((task) => <article key={task.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"><div className="min-w-0 flex-1"><p className="font-black text-[#132238]">{task.title}</p><p className="mt-1 text-xs text-slate-500">{task.description || "No description"} · ₦{Number(task.reward_amount).toLocaleString("en-NG")}</p></div><Switch checked={task.is_active} onCheckedChange={(isActive) => void updateTask(task, { is_active: isActive })} /><span className={`text-xs font-bold ${task.is_active ? "text-emerald-600" : "text-slate-400"}`}>{task.is_active ? "Active" : "Inactive"}</span></article>)}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-black text-[#132238]">Awaiting review <span className="ml-1 text-sm text-slate-400">({submissions.length})</span></h2>{submissions.length ? <div className="mt-3 divide-y">{submissions.map((submission) => { const task = tasks.find((item) => item.id === submission.task_id); return <article key={submission.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="font-bold text-[#132238]">{task?.title ?? "Task"} · {submission.profile?.full_name ?? "User"}</p><p className="mt-1 text-xs text-slate-500">@{submission.profile?.username ?? "unknown"} · ₦{Number(submission.reward).toLocaleString("en-NG")} · {new Date(submission.created_at).toLocaleString()}</p></div><Button size="sm" onClick={() => void reviewSubmission(submission.id, "approved")} className="bg-emerald-600 text-white">Approve & credit</Button><Button size="sm" variant="outline" onClick={() => void reviewSubmission(submission.id, "rejected")} className="text-red-600">Reject</Button></article>; })}</div> : <p className="mt-3 text-sm text-slate-400">No pending task submissions.</p>}</section>
  </div>;
}
