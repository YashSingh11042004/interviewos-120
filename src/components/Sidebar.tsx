"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";

export function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Primary" className="flex h-full w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line bg-panel p-3 max-md:hidden">
      <div className="mb-3 px-2 py-1 text-sm font-semibold tracking-tight">
        InterviewOS <span className="font-mono text-muted">120</span>
      </div>
      {NAV.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between rounded-md px-2 py-1.5 text-[13px] transition-colors ${active ? "bg-panel2 text-fg" : "text-muted hover:bg-panel2 hover:text-fg"}`}
          >
            {n.label}
            {!n.built && <span className="font-mono text-[10px] text-muted/70">soon</span>}
          </Link>
        );
      })}
    </nav>
  );
}
