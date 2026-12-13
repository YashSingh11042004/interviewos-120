import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";

export function generateStaticParams() {
  return NAV.filter((n) => !n.built).map((n) => ({ section: n.href.slice(1) }));
}

export default async function Planned({ params }: PageProps<"/[section]">) {
  const { section } = await params;
  const item = NAV.find((n) => n.href === `/${section}`);
  if (!item || item.built) notFound();
  return (
    <div className="rounded-xl border border-dashed border-line p-8">
      <p className="font-mono text-xs text-warn">NOT BUILT YET</p>
      <h1 className="mt-2 text-xl font-semibold">{item.label}</h1>
      <p className="mt-2 max-w-prose text-sm text-muted">
        This module is planned for a later build stage and has no functionality yet. Nothing here is mocked or fake data.
      </p>
    </div>
  );
}
