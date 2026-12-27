"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Profile = { full_name: string; username: string; phone: string | null; location: string | null; membership_level: string | null };
export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>({ full_name: "", username: "", phone: "", location: "", membership_level: "" });
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/me/profile").then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load profile");
      setProfile({ full_name: body.profile?.full_name ?? "", username: body.profile?.username ?? "", phone: body.profile?.phone ?? "", location: body.profile?.location ?? "", membership_level: body.profile?.membership_level ?? "" });
      setEmail(body.email ?? "");
    }).catch((loadError: unknown) => {
      console.error("[Profile] Failed to load Supabase profile", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load profile");
    }).finally(() => setLoading(false));
  }, []);

  async function saveProfile() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/me/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save profile");
      setProfile({ ...profile, ...body.profile });
      toast.success("Profile saved to your account");
    } catch (saveError) {
      console.error("[Profile] Failed to save Supabase profile", saveError);
      const message = saveError instanceof Error ? saveError.message : "Could not save profile";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-5"><section><p className="text-xs font-black uppercase tracking-[0.18em] text-[#ea1831]">Account</p><h1 className="mt-1 text-2xl font-black text-[#132238]">Profile</h1></section>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
    <section className="rounded-3xl border border-slate-100 bg-white p-5"><div className="flex items-center gap-4"><div className="grid h-16 w-16 place-items-center rounded-full bg-[#132238] text-lg font-black text-white">{profile.full_name.split(/\s+/).slice(0,2).map((part)=>part[0]).join("").toUpperCase() || "RP"}</div><div><p className="font-black text-[#132238]">{profile.full_name || (loading ? "Loading profile…" : "Profile")}</p><p className="text-sm text-slate-400">@{profile.username || "—"}</p></div></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div><Label htmlFor="profile-name">Full name</Label><Input id="profile-name" className="mt-2" value={profile.full_name} onChange={(event)=>setProfile({...profile,full_name:event.target.value})} /></div><div><Label htmlFor="profile-username">Username</Label><Input id="profile-username" className="mt-2" value={profile.username} onChange={(event)=>setProfile({...profile,username:event.target.value})} /></div><div><Label htmlFor="profile-email">Email</Label><Input id="profile-email" className="mt-2" value={email} type="email" readOnly aria-describedby="email-note" /><p id="email-note" className="mt-1 text-xs text-slate-400">Email is managed through your authentication settings.</p></div><div><Label htmlFor="profile-phone">Phone</Label><Input id="profile-phone" className="mt-2" value={profile.phone ?? ""} onChange={(event)=>setProfile({...profile,phone:event.target.value})} /></div><div><Label htmlFor="profile-location">Location</Label><Input id="profile-location" className="mt-2" value={profile.location ?? ""} onChange={(event)=>setProfile({...profile,location:event.target.value})} /></div><div><Label>Membership</Label><Input className="mt-2 capitalize" value={profile.membership_level || "—"} readOnly /></div></div><Button disabled={loading||saving} onClick={()=>void saveProfile()} className="mt-5 w-full bg-[#ea1831] text-white">{saving?"Saving…":"Save profile"}</Button></section>
  </div>;
}
