"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const GO: Record<string, [string, string]> = {
  o: ["/", "Overview"], t: ["/today", "Today's Mission"], r: ["/roadmap", "Roadmap"], d: ["/dsa", "DSA"],
  i: ["/interview", "Interview Simulator"], j: ["/jobs", "Job Tracker"], v: ["/videos", "Video Library"], a: ["/analytics", "Analytics"],
};

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || !!el.closest?.(".monaco-editor");
}

export function Shortcuts() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armed = useRef(false);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const disarm = () => { armed.current = false; if (pending.current) clearTimeout(pending.current); };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "?") { e.preventDefault(); setOpen(true); return; }
      if (armed.current) {
        const hit = GO[e.key.toLowerCase()];
        disarm();
        if (hit) { e.preventDefault(); router.push(hit[0]); }
        return;
      }
      if (e.key === "g") { armed.current = true; pending.current = setTimeout(disarm, 1500); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); disarm(); };
  }, [router]);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={dlg} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === dlg.current) setOpen(false); }} aria-labelledby="sc-title" className="m-auto rounded-xl border border-line bg-panel p-5 text-sm text-inherit backdrop:bg-black/60">
      <h2 id="sc-title" className="mb-3 text-base font-semibold">Keyboard shortcuts</h2>
      <ul className="space-y-1">
        {Object.entries(GO).map(([k, [, label]]) => (
          <li key={k} className="flex justify-between gap-8"><span>{label}</span><span><kbd className="rounded border border-line px-1.5">g</kbd> then <kbd className="rounded border border-line px-1.5">{k}</kbd></span></li>
        ))}
        <li className="flex justify-between gap-8"><span>This help</span><kbd className="rounded border border-line px-1.5">?</kbd></li>
      </ul>
      <button autoFocus onClick={() => setOpen(false)} className="mt-4 rounded-md border border-line px-3 py-1.5">Close (Esc)</button>
    </dialog>
  );
}
