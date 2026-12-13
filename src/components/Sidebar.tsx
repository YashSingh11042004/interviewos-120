"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";

export function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Primary" className="flex h-full w-64 shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-panel/80 p-4 backdrop-blur max-md:hidden">
      <div className="mb-5 flex items-center gap-3 px-2 pt-1">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-accent-grad text-sm font-extrabold text-white shadow-[0_8px_24px_-8px_rgba(139,124,255,.7)]">
          I
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-tight">InterviewOS</div>
          <div className="font-mono text-[11px] tracking-widest text-accent-2">120 DAYS</div>
        </div>
      </div>
      {NAV.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
              active
                ? "bg-accent/15 text-fg ring-1 ring-accent/30"
                : "text-muted hover:bg-panel2 hover:text-fg"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span className={`h-1.5 w-1.5 rounded-full transition-all ${active ? "bg-accent-grad shadow-[0_0_10px_var(--accent)]" : "bg-line group-hover:bg-muted"}`} />
              {n.label}
            </span>
            {!n.built && <span className="rounded-full border border-line px-1.5 font-mono text-[10px] text-muted">soon</span>}
          </Link>
        );
      })}
    </nav>
  );
}
