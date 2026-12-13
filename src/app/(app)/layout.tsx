import { Suspense } from "react";
import { Sidebar } from "@/components/Sidebar";
import { ClientOnly } from "@/components/ClientOnly";
import { Shortcuts } from "@/components/Shortcuts";
import { ReminderRunner } from "@/components/ReminderRunner";
import { RemindersBanner } from "@/components/RemindersBanner";
import { MobileNav } from "@/components/MobileNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh">
      <Suspense fallback={null}><Sidebar /></Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav />
        <ClientOnly><RemindersBanner /><ReminderRunner /></ClientOnly>
        <Shortcuts />
        <main className="flex-1 overflow-y-auto p-5 md:p-8">
          <div className="mx-auto max-w-5xl"><ClientOnly>{children}</ClientOnly></div>
        </main>
      </div>
    </div>
  );
}
