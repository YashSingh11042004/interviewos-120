"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { TemplateEditor } from "@/components/portal/onboarding/TemplateEditor";
import { listTemplates, type TemplateWithItems } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";

export default function OnboardingTemplatesPage() {
  return (
    <RoleGate allow={["hr"]}>
      <Templates />
    </RoleGate>
  );
}

/** A template id, or "new" for a blank draft. */
type Selection = string;

function Templates() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const [templates, setTemplates] = useState<TemplateWithItems[] | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  /** Bumped after each save or delete so the editor remounts from the reloaded data. */
  const [rev, setRev] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const dirtyRef = useRef(false);
  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    listTemplates(companyId)
      .then((rows) => {
        if (!alive) return;
        setTemplates(rows);
        setSelected((prev) => prev ?? rows[0]?.id ?? "new");
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [companyId]);

  async function reload(): Promise<TemplateWithItems[]> {
    if (!companyId) return [];
    const rows = await listTemplates(companyId);
    setTemplates(rows);
    return rows;
  }

  async function handleSaved(id: string) {
    setError("");
    try {
      await reload();
      dirtyRef.current = false;
      setSelected(id);
      setRev((r) => r + 1);
      setNotice("Template saved.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleDeleted() {
    setError("");
    try {
      const rows = await reload();
      dirtyRef.current = false;
      setSelected(rows[0]?.id ?? "new");
      setRev((r) => r + 1);
      setNotice("Template deleted.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function choose(id: Selection) {
    if (id === selected) return;
    if (dirtyRef.current && !window.confirm("Discard your unsaved changes to this template?")) return;
    dirtyRef.current = false;
    setNotice("");
    setError("");
    setSelected(id);
  }

  if (templates === null || selected === null) {
    return error ? <p role="alert" className="text-sm text-bad">{error}</p> : <p className="text-sm text-muted">Loading…</p>;
  }

  const current = selected === "new" ? null : templates.find((t) => t.id === selected) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Onboarding templates</h1>
          <p className="text-sm text-muted">
            Checklists copied to every candidate you select. Editing a template only affects cases started after you save.
          </p>
        </div>
        <Link href="/portal/hr/onboarding/cases" className="rounded-lg border border-line px-3 py-2 text-[13px] font-semibold hover:bg-panel2">
          View onboarding cases
        </Link>
      </div>

      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card className="h-fit space-y-2 p-3">
          <Btn variant="primary" className="w-full" onClick={() => choose("new")}>
            + New template
          </Btn>
          <ul aria-label="Templates" className="space-y-1">
            {templates.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={selected === t.id ? "true" : undefined}
                  onClick={() => choose(t.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left transition-colors ${
                    selected === t.id ? "bg-accent/15 ring-1 ring-accent/30" : "hover:bg-panel2"
                  }`}
                >
                  <span className="block truncate text-sm font-medium">{t.name}</span>
                  <span className="text-[11px] text-muted">
                    {t.items.length} {t.items.length === 1 ? "item" : "items"}
                    {t.is_default && <span className="ml-1.5 font-semibold text-accent">Default</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {templates.length === 0 && <p className="px-1 text-xs text-muted">No templates yet.</p>}
        </Card>

        <TemplateEditor
          key={`${selected}-${rev}`}
          template={current}
          onSaved={(id) => void handleSaved(id)}
          onDeleted={() => void handleDeleted()}
          onDirtyChange={onDirtyChange}
        />
      </div>
    </div>
  );
}
