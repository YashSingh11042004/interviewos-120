"use client";
import Link from "next/link";
import { useDue } from "./useDue";

export function RemindersBanner() {
  const { due } = useDue();
  if (!due.length) return null;
  return (
    <section aria-label="Reminders" className="border-b border-line bg-panel2 px-5 py-2 text-sm md:px-8">
      <ul className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-1">
        {due.map((d) => (<li key={d.id}><Link href={d.href} className="underline-offset-2 hover:underline">{d.text}</Link></li>))}
      </ul>
    </section>
  );
}
