"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { OpeningForm } from "@/components/portal/hr/OpeningForm";
import { EMPTY_OPENING, openingToForm } from "@/components/portal/hr/openingModel";
import { OpeningsTable } from "@/components/portal/hr/OpeningsTable";
import { CompanyVerification } from "@/components/portal/hr/CompanyVerification";
import { ErrorAlert, useAsync } from "@/components/portal/hr/shared";
import { getCompany, listCompanyOpenings } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import type { JobOpening } from "@/lib/hiring/types";

export default function OpeningsPage() {
  return (
    <RoleGate allow={["hr"]}>
      <OpeningsInner />
    </RoleGate>
  );
}

function OpeningsInner() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;

  const data = useAsync(
    async () => {
      if (!companyId) return { company: null, openings: [] as JobOpening[] };
      const [company, openings] = await Promise.all([getCompany(companyId), listCompanyOpenings(companyId)]);
      return { company, openings };
    },
    [companyId],
  );

  /** `null` means the editor is closed. `opening: null` inside means "new opening". */
  const [editing, setEditing] = useState<{ opening: JobOpening | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!companyId) return null;

  const verified = data.data?.company?.verification === "verified";
  const openings = data.data?.openings ?? [];

  const closeEditor = (message: string | null) => {
    setEditing(null);
    setNotice(message);
    data.reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Openings</h1>
          <p className="text-sm text-muted">Roles your company is hiring for. Candidates see only open roles of verified companies.</p>
        </div>
        {!editing && (
          <Btn variant="primary" onClick={() => { setError(null); setNotice(null); setEditing({ opening: null }); }}>
            New opening
          </Btn>
        )}
      </div>

      {data.data?.company && <CompanyVerification status={data.data.company.verification} />}

      <ErrorAlert message={error ?? data.error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}

      {editing && (
        <OpeningForm
          key={editing.opening?.id ?? "new"}
          companyId={companyId}
          openingId={editing.opening?.id ?? null}
          initial={editing.opening ? openingToForm(editing.opening) : EMPTY_OPENING}
          verified={verified}
          onSaved={() => closeEditor(editing.opening ? "Opening saved." : "Opening created.")}
          onCancel={() => setEditing(null)}
        />
      )}

      {data.loading ? (
        <p className="text-sm text-muted">Loading openings…</p>
      ) : (
        <OpeningsTable
          openings={openings}
          onEdit={(o) => { setError(null); setNotice(null); setEditing({ opening: o }); }}
          onChanged={() => { setNotice(null); data.reload(); }}
          onError={setError}
        />
      )}
    </div>
  );
}
