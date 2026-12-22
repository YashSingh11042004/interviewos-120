import { Suspense, type ReactNode } from "react";
import { PortalSessionProvider } from "@/lib/hiring/session";
import { PortalShell } from "@/components/portal/PortalShell";
import { ClientOnly } from "@/components/ClientOnly";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <PortalSessionProvider>
      {/* usePathname() needs a Suspense boundary during prerender, same as the prep app's Sidebar. */}
      <Suspense fallback={null}>
        <PortalShell>
          <ClientOnly>{children}</ClientOnly>
        </PortalShell>
      </Suspense>
    </PortalSessionProvider>
  );
}
