"use client";
import Link from "next/link";
import { NAV } from "@/lib/nav";

export function MobileNav() {
  return (
    <div className="border-b border-line bg-panel p-2 md:hidden">
      <label className="sr-only" htmlFor="m-nav">Navigate</label>
      <select
        id="m-nav"
        className="w-full rounded-md border border-line bg-panel2 p-2 text-sm"
        defaultValue=""
        onChange={(e) => e.target.value && (window.location.href = e.target.value)}
      >
        <option value="" disabled>Menu…</option>
        {NAV.map((n) => <option key={n.href} value={n.href}>{n.label}{n.built ? "" : " (soon)"}</option>)}
      </select>
      <Link href="/today" className="sr-only">Today</Link>
    </div>
  );
}
