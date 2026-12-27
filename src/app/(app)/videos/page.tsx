"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Play, Search, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { RedPayVideo } from "@/lib/redpay-feature-types";

export default function VideosPage() {
  const client = useMemo(() => createClient(), []);
  const [videos, setVideos] = useState<RedPayVideo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadVideos = useCallback(async () => {
    if (!client) return;
    const { data, error: loadError } = await client
      .from("redpay_videos")
      .select("*")
      .eq("is_published", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (loadError) {
      console.error("[Video library] Failed to load published videos", loadError);
      setError(loadError.message);
      setLoading(false);
      return;
    }

    const loadedVideos = (data ?? []) as RedPayVideo[];
    setVideos(loadedVideos);
    setSelectedId((current) =>
      current && loadedVideos.some((video) => video.id === current)
        ? current
        : loadedVideos[0]?.id ?? null,
    );
    setError("");
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(loadVideos);
  }, [loadVideos]);

  const matchingVideos = videos.filter((video) => {
    const query = search.trim().toLowerCase();
    return !query || `${video.title} ${video.description ?? ""}`.toLowerCase().includes(query);
  });
  const selectedVideo = matchingVideos.find((video) => video.id === selectedId) ?? matchingVideos[0] ?? null;
  const videoUrl = selectedVideo
    ? client?.storage.from("redpay-videos").getPublicUrl(selectedVideo.video_path).data.publicUrl
    : null;

  if (!client) return <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">Supabase is not configured for this application.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">Learn with RedPay</p>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Video Library</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Watch the latest platform guides, announcements, and helpful walkthroughs.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-200">{error}</p>}

      {selectedVideo && videoUrl && (
        <section className="overflow-hidden rounded-3xl border border-[#1E4A7A]/50 bg-[#04142E]/80 shadow-xl shadow-black/20">
          <div className="aspect-video bg-black">
            <video key={selectedVideo.id} controls playsInline preload="metadata" className="h-full w-full" src={videoUrl}>
              Your browser does not support video playback.
            </video>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-black uppercase tracking-wider text-[#14E5A5]">Now playing</p>
            <h2 className="mt-2 text-xl font-black text-white">{selectedVideo.title}</h2>
            {selectedVideo.description && <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-slate-400">{selectedVideo.description}</p>}
          </div>
        </section>
      )}

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-lg font-black text-white">Browse videos</h2><p className="mt-1 text-sm text-slate-400">{videos.length} published {videos.length === 1 ? "video" : "videos"}</p></div>
          <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-[#1E4A7A]/60 bg-[#04142E]/80 px-3 text-slate-400 sm:w-64">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search videos</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search videos" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
          </label>
        </div>

        {loading ? (
          <p className="rounded-2xl border border-[#1E4A7A]/50 bg-[#04142E]/70 p-6 text-sm text-slate-400">Loading videos…</p>
        ) : matchingVideos.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {matchingVideos.map((video) => {
              const active = selectedVideo?.id === video.id;
              return (
                <button key={video.id} type="button" onClick={() => setSelectedId(video.id)} aria-pressed={active} className={`group overflow-hidden rounded-2xl border text-left transition ${active ? "border-[#14E5A5]/60 bg-[#14E5A5]/[0.07]" : "border-[#1E4A7A]/50 bg-[#04142E]/70 hover:border-[#14E5A5]/35"}`}>
                  <div className="flex aspect-video items-center justify-center bg-gradient-to-br from-[#0B1E3F] to-[#020B1A] text-[#14E5A5]">
                    {video.thumbnail_path ? (
                      <div aria-hidden="true" className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url("${client?.storage.from("redpay-videos").getPublicUrl(video.thumbnail_path).data.publicUrl}")` }} />
                    ) : (
                      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#14E5A5]/20 bg-[#14E5A5]/10 transition group-hover:scale-105"><Play size={24} fill="currentColor" /></span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="line-clamp-2 font-black text-white">{video.title}</h3>
                    <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-400">{video.description || "Watch this RedPay video."}</p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#1E4A7A]/60 bg-[#04142E]/50 px-5 py-10 text-center">
            <Video size={28} className="mx-auto text-slate-500" />
            <p className="mt-3 font-bold text-white">{search.trim() ? "No videos match your search." : "No videos are available yet."}</p>
            <p className="mt-1 text-sm text-slate-400">{search.trim() ? "Try another title or keyword." : "Check back soon for new guides and updates."}</p>
          </div>
        )}
      </section>
    </div>
  );
}
