"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, LoaderCircle, Pencil, Save, Trash2, Upload, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { uploadWithProgress } from "@/lib/upload-with-progress";
import type { RedPayVideo } from "@/lib/redpay-feature-types";
import { toast } from "sonner";

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const VIDEO_BUCKET = "redpay-videos";

function videoObjectPath(file: File) {
  const safeName = file.name.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  return `videos/${crypto.randomUUID()}-${safeName || "video"}`;
}

export default function AdminVideosPage() {
  const client = useMemo(() => createClient(), []);
  const [videos, setVideos] = useState<RedPayVideo[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [published, setPublished] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const loadVideos = useCallback(async () => {
    if (!client) return;
    const { data, error: loadError } = await client
      .from("redpay_videos")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (loadError) {
      console.error("[Admin videos] Failed to load video catalog", loadError);
      setError(loadError.message);
    } else {
      setVideos((data ?? []) as RedPayVideo[]);
      setError("");
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadVideos);
  }, [loadVideos]);

  function validateVideo(selectedFile: File) {
    if (!selectedFile.type.startsWith("video/")) {
      toast.error("Choose a video file.");
      return false;
    }
    if (selectedFile.size > MAX_VIDEO_BYTES) {
      toast.error("Video files must be 500 MB or smaller.");
      return false;
    }
    return true;
  }

  async function removeIfUnreferenced(path: string) {
    if (!client) throw new Error("Supabase is not configured.");
    const { data: references, error: referenceError } = await client
      .from("redpay_videos")
      .select("id")
      .eq("video_path", path)
      .limit(1);
    if (referenceError) throw referenceError;
    if (references?.length) return false;

    const { error: removeError } = await client.storage.from(VIDEO_BUCKET).remove([path]);
    if (removeError) throw removeError;
    return true;
  }

  async function removeUnlinkedUpload(path: string, context: string) {
    if (!client) return;
    try {
      const { error: cleanupError } = await client.storage.from(VIDEO_BUCKET).remove([path]);
      if (cleanupError) console.error(`[Admin videos] ${context}`, cleanupError);
    } catch (cleanupError) {
      console.error(`[Admin videos] ${context}`, cleanupError);
    }
  }

  async function createVideo() {
    if (!client || !title.trim() || !file) {
      toast.error("Enter a title and select a video file.");
      return;
    }
    if (!validateVideo(file)) return;

    setProgress(0);
    let uploadedPath: string | null = null;
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before uploading a video.");

      uploadedPath = videoObjectPath(file);
      await uploadWithProgress(client, VIDEO_BUCKET, uploadedPath, file, setProgress);

      const { data, error: insertError } = await client
        .from("redpay_videos")
        .insert({
          title: title.trim(),
          description: description.trim() || null,
          video_path: uploadedPath,
          is_published: published,
          sort_order: videos.length,
          created_by: userData.user.id,
          updated_by: userData.user.id,
        })
        .select("*")
        .single();

      if (insertError) throw insertError;

      setVideos((current) => [data as RedPayVideo, ...current]);
      uploadedPath = null;
      setTitle("");
      setDescription("");
      setFile(null);
      setPublished(false);
      toast.success("Video uploaded.");
    } catch (uploadError) {
      if (uploadedPath) await removeUnlinkedUpload(uploadedPath, "Failed to clean up an unlinked upload");
      console.error("[Admin videos] Failed to upload video", uploadError);
      toast.error(uploadError instanceof Error ? uploadError.message : "Could not upload video.");
    } finally {
      setProgress(null);
    }
  }

  async function saveVideo(video: RedPayVideo) {
    if (!client || !editTitle.trim()) {
      toast.error("Video title cannot be empty.");
      return;
    }

    setBusyId(video.id);
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before editing videos.");
      const { data, error: updateError } = await client
        .from("redpay_videos")
        .update({
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          updated_by: userData.user.id,
        })
        .eq("id", video.id)
        .select("*")
        .single();
      if (updateError) throw updateError;

      setVideos((current) => current.map((item) => item.id === video.id ? data as RedPayVideo : item));
      setEditingId(null);
      toast.success("Video details updated.");
    } catch (saveError) {
      console.error("[Admin videos] Failed to update video details", saveError);
      toast.error(saveError instanceof Error ? saveError.message : "Could not update video.");
    } finally {
      setBusyId(null);
    }
  }

  async function togglePublished(video: RedPayVideo) {
    if (!client) return;
    setBusyId(video.id);
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before editing videos.");
      const { data, error: updateError } = await client
        .from("redpay_videos")
        .update({ is_published: !video.is_published, updated_by: userData.user.id })
        .eq("id", video.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      setVideos((current) => current.map((item) => item.id === video.id ? data as RedPayVideo : item));
    } catch (updateError) {
      console.error("[Admin videos] Failed to update publish status", updateError);
      toast.error(updateError instanceof Error ? updateError.message : "Could not update publish status.");
    } finally {
      setBusyId(null);
    }
  }

  async function replaceVideo(video: RedPayVideo, replacement: File | undefined) {
    if (!client || !replacement) return;
    if (!validateVideo(replacement)) return;

    setBusyId(video.id);
    setProgress(0);
    let uploadedPath: string | null = null;
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in again before replacing videos.");

      uploadedPath = videoObjectPath(replacement);
      await uploadWithProgress(client, VIDEO_BUCKET, uploadedPath, replacement, setProgress);
      const { data, error: updateError } = await client
        .from("redpay_videos")
        .update({ video_path: uploadedPath, updated_by: userData.user.id })
        .eq("id", video.id)
        .select("*")
        .single();
      if (updateError) throw updateError;

      setVideos((current) => current.map((item) => item.id === video.id ? data as RedPayVideo : item));
      try {
        const removed = await removeIfUnreferenced(video.video_path);
        if (!removed) toast.message("The previous video file is still used by another video and was kept.");
      } catch (cleanupError) {
        console.error("[Admin videos] Failed to clean up the replaced video file", cleanupError);
        toast.error("The video was replaced, but the previous file could not be removed.");
      }
      toast.success("Video file replaced.");
    } catch (replaceError) {
      if (uploadedPath) {
        await removeUnlinkedUpload(uploadedPath, "Failed to clean up the replacement upload");
      }
      console.error("[Admin videos] Failed to replace video file", replaceError);
      toast.error(replaceError instanceof Error ? replaceError.message : "Could not replace video.");
    } finally {
      setProgress(null);
      setBusyId(null);
    }
  }

  async function deleteVideo(video: RedPayVideo) {
    if (!client || !window.confirm(`Delete “${video.title}” from the library?`)) return;
    setBusyId(video.id);
    try {
      const { error: deleteError } = await client.from("redpay_videos").delete().eq("id", video.id);
      if (deleteError) throw deleteError;
      setVideos((current) => current.filter((item) => item.id !== video.id));
      try {
        const removed = await removeIfUnreferenced(video.video_path);
        if (!removed) toast.message("The video file is still referenced elsewhere and was kept.");
      } catch (cleanupError) {
        console.error("[Admin videos] Failed to clean up the deleted video file", cleanupError);
        toast.error("The video entry was deleted, but its storage file could not be removed.");
      }
      toast.success("Video removed from the library.");
    } catch (deleteError) {
      console.error("[Admin videos] Failed to delete video", deleteError);
      toast.error(deleteError instanceof Error ? deleteError.message : "Could not delete video.");
    } finally {
      setBusyId(null);
    }
  }

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#14E5A5]">Content</p>
        <h1 className="mt-1 text-2xl font-black text-white">Video Library</h1>
        <p className="mt-1 text-sm text-slate-400">Upload videos up to 500 MB, then publish or replace them for members.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}

      <section className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-5">
        <h2 className="font-black text-white">Add a video</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="video-title">Title</Label><Input id="video-title" value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
          <div>
            <Label htmlFor="video-file">Video file (up to 500 MB)</Label>
            <Input id="video-file" type="file" accept="video/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 border-[#1E4A7A]/60 bg-[#020B1A] text-white file:text-slate-300" />
          </div>
          <div className="sm:col-span-2"><Label htmlFor="video-description">Description</Label><Textarea id="video-description" value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 min-h-24 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
        </div>
        <label className="mt-4 flex w-fit cursor-pointer items-center gap-2 text-sm font-bold text-slate-300">
          <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="size-4 accent-[#14E5A5]" />
          Publish immediately
        </label>
        {progress !== null && <div className="mt-4" role="status" aria-live="polite"><div className="mb-1 flex justify-between text-xs text-slate-400"><span>Uploading video…</span><span>{progress}%</span></div><progress className="h-2 w-full accent-[#14E5A5]" value={progress} max="100" /></div>}
        <Button onClick={() => void createVideo()} disabled={!title.trim() || !file || progress !== null || busyId !== null} className="mt-4 bg-[#14E5A5] font-black text-[#020B1A] hover:bg-[#2ff0b6]"><Upload size={16} className="mr-2" />Upload video</Button>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black text-white">Video catalog</h2><span className="text-xs text-slate-400">{videos.length} {videos.length === 1 ? "video" : "videos"}</span></div>
        {loading ? <p className="rounded-xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-5 text-sm text-slate-400">Loading videos…</p> : videos.length ? videos.map((video) => {
          const videoUrl = client?.storage.from(VIDEO_BUCKET).getPublicUrl(video.video_path).data.publicUrl;
          const isBusy = busyId === video.id;
          const actionsDisabled = busyId !== null || progress !== null;
          const isEditing = editingId === video.id;
          return (
            <article key={video.id} className="grid gap-4 rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/80 p-4 sm:grid-cols-[200px_minmax(0,1fr)]">
              <div className="aspect-video overflow-hidden rounded-xl bg-black">
                {videoUrl && <video controls preload="metadata" className="h-full w-full" src={videoUrl} />}
              </div>
              <div className="min-w-0">
                {isEditing ? (
                  <div className="space-y-3">
                    <div><Label htmlFor={`title-${video.id}`}>Title</Label><Input id={`title-${video.id}`} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="mt-1 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
                    <div><Label htmlFor={`description-${video.id}`}>Description</Label><Textarea id={`description-${video.id}`} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} className="mt-1 min-h-20 border-[#1E4A7A]/60 bg-[#020B1A] text-white" /></div>
                    <div className="flex gap-2"><Button onClick={() => void saveVideo(video)} disabled={actionsDisabled} className="bg-[#14E5A5] text-[#020B1A]"><Save size={14} className="mr-2" />Save</Button><Button variant="outline" onClick={() => setEditingId(null)} disabled={actionsDisabled}>Cancel</Button></div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0"><h3 className="font-black text-white">{video.title}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-400">{video.description || "No description"}</p></div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${video.is_published ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-slate-700/40 text-slate-400"}`}>{video.is_published ? "Published" : "Draft"}</span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => void togglePublished(video)} disabled={actionsDisabled}>{video.is_published ? <EyeOff size={14} className="mr-1.5" /> : <Eye size={14} className="mr-1.5" />}{video.is_published ? "Unpublish" : "Publish"}</Button>
                      <Button size="sm" variant="outline" onClick={() => { setEditingId(video.id); setEditTitle(video.title); setEditDescription(video.description ?? ""); }} disabled={actionsDisabled}><Pencil size={14} className="mr-1.5" />Edit</Button>
                      <label className={`inline-flex h-7 cursor-pointer items-center rounded-lg border border-border px-2.5 text-xs font-medium text-slate-300 transition hover:bg-muted ${actionsDisabled ? "pointer-events-none opacity-50" : ""}`}>
                        <Upload size={14} className="mr-1.5" />Replace file
                        <input type="file" accept="video/*" className="sr-only" aria-label={`Replace video file for ${video.title}`} onChange={(event) => { void replaceVideo(video, event.target.files?.[0]); event.currentTarget.value = ""; }} />
                      </label>
                      <Button size="sm" variant="destructive" onClick={() => void deleteVideo(video)} disabled={actionsDisabled}><Trash2 size={14} className="mr-1.5" />Delete</Button>
                    </div>
                    {isBusy && progress !== null && <div className="mt-3 flex items-center gap-2 text-xs text-slate-400"><LoaderCircle size={14} className="animate-spin" /> Uploading replacement: {progress}%</div>}
                  </>
                )}
              </div>
            </article>
          );
        }) : <div className="rounded-2xl border border-dashed border-[#1E4A7A]/60 px-5 py-8 text-center"><Video size={26} className="mx-auto text-slate-500" /><p className="mt-2 text-sm font-bold text-white">No videos yet</p></div>}
      </section>
    </div>
  );
}
