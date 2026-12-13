"use client";
import { useMemo, useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { embedUrl, parseYouTubeId, watchUrl } from "@/lib/videos/parse";
import { OFFICIAL_RESOURCES, TOPICS, type Video, type VideoStatus } from "@/lib/videos/types";

const INIT: Video[] = [];
const STATUS: { v: VideoStatus; label: string }[] = [
  { v: "not-started", label: "Not started" },
  { v: "in-progress", label: "In progress" },
  { v: "completed", label: "Completed" },
];
const inp = "w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm";

export default function Videos() {
  const [videos, setVideos] = useLocal<Video[]>("videos", INIT);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("python");
  const [duration, setDuration] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [ft, setFt] = useState("all");
  const [onlyBm, setOnlyBm] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const id = parseYouTubeId(url);
    if (!id) return setErr("Could not find a YouTube video ID in that URL.");
    if (!title.trim()) return setErr("Please enter a title.");
    if (videos.some((v) => v.id === id)) return setErr("That video is already in your library.");
    setVideos((p) => [...p, { id, title: title.trim(), topic, duration: duration.trim(), reason: reason.trim(), status: "not-started", notes: "", bookmarked: false }]);
    setUrl(""); setTitle(""); setDuration(""); setReason(""); setErr("");
  };
  const patch = (id: string, c: Partial<Video>) => setVideos((p) => p.map((v) => (v.id === id ? { ...v, ...c } : v)));
  const remove = (id: string) => { setVideos((p) => p.filter((v) => v.id !== id)); if (playing === id) setPlaying(null); };

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return videos.filter((v) =>
      (ft === "all" || v.topic === ft) && (!onlyBm || v.bookmarked) &&
      (!n || `${v.title} ${v.reason} ${v.notes} ${v.topic}`.toLowerCase().includes(n)));
  }, [videos, q, ft, onlyBm]);

  const groups = [...new Set(OFFICIAL_RESOURCES.map((r) => r.group))];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Video Library</h1>
      <p className="text-sm text-muted">No videos are preloaded. Paste any YouTube URL you trust and add your own title, topic and reason.</p>

      <Card>
        <H>Add video</H>
        <form onSubmit={add} className="grid gap-2 md:grid-cols-2">
          <label className="text-xs text-muted md:col-span-2">YouTube URL
            <input className={inp} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." /></label>
          <label className="text-xs text-muted">Title
            <input className={inp} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="text-xs text-muted">Topic
            <select className={inp} value={topic} onChange={(e) => setTopic(e.target.value)}>
              {TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="text-xs text-muted">Duration (e.g. 45 min)
            <input className={inp} value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
          <label className="text-xs text-muted">Why watch it
            <input className={inp} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <div className="flex items-center gap-3 md:col-span-2">
            <Btn type="submit" variant="primary">Add video</Btn>
            {err && <span role="alert" className="text-xs text-red-400">{err}</span>}
          </div>
        </form>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search videos" className={inp + " max-w-xs"} placeholder="Search videos..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Filter by topic" className={inp + " max-w-[10rem]"} value={ft} onChange={(e) => setFt(e.target.value)}>
          <option value="all">All topics</option>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
        <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" checked={onlyBm} onChange={(e) => setOnlyBm(e.target.checked)} /> Bookmarked only</label>
        <span className="text-xs text-muted">{shown.length} of {videos.length}</span>
      </div>

      {videos.length === 0 && <Card className="text-sm text-muted">Your library is empty. Add a video above.</Card>}
      <div className="space-y-3">
        {shown.map((v) => (
          <Card key={v.id} className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-medium">{v.title}</div>
                <div className="text-xs text-muted">{v.topic}{v.duration && ` · ${v.duration}`}{v.reason && ` · ${v.reason}`}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label={`Status for ${v.title}`} className={inp + " w-auto"} value={v.status} onChange={(e) => patch(v.id, { status: e.target.value as VideoStatus })}>
                  {STATUS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}</select>
                <Btn onClick={() => patch(v.id, { bookmarked: !v.bookmarked })} aria-pressed={v.bookmarked}>{v.bookmarked ? "Bookmarked" : "Bookmark"}</Btn>
                <Btn onClick={() => setPlaying(playing === v.id ? null : v.id)}>{playing === v.id ? "Hide player" : "Play"}</Btn>
                <a className="text-[13px] text-accent underline" href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
                <Btn variant="ghost" onClick={() => remove(v.id)}>Remove</Btn>
              </div>
            </div>
            {playing === v.id && (
              <div className="aspect-video w-full max-w-2xl">
                <iframe className="h-full w-full rounded-md border border-line" src={embedUrl(v.id)} title={v.title}
                  allow="accelerometer; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
              </div>
            )}
            <textarea aria-label={`Notes for ${v.title}`} className={inp} rows={2} placeholder="Notes..." value={v.notes} onChange={(e) => patch(v.id, { notes: e.target.value })} />
          </Card>
        ))}
      </div>

      <section>
        <H>Official docs &amp; courses</H>
        <div className="grid gap-2 md:grid-cols-2">
          {groups.map((g) => (
            <Card key={g}>
              <div className="mb-1 text-xs text-muted">{g}</div>
              <ul className="space-y-1 text-sm">
                {OFFICIAL_RESOURCES.filter((r) => r.group === g).map((r) => (
                  <li key={r.url}><a className="text-accent underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
