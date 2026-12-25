"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidateForm, emptyValues } from "@/components/vault/CandidateForm";

export default function NewVaultCandidatePage() {
  return (
    <RoleGate allow={["hr"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const router = useRouter();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/portal/hr/vault" className="text-xs text-muted hover:text-fg">← Resume Vault</Link>
        <h1 className="text-xl font-semibold">Add candidate</h1>
        <p className="text-sm text-muted">Enter what you know. Missing fields stay empty; nothing is inferred. You become the assigned recruiter and can record compensation.</p>
      </div>
      <CandidateForm candidateId={null} initial={emptyValues()} showComp onSaved={(id) => router.push(`/portal/hr/vault/${id}`)} onCancel={() => router.push("/portal/hr/vault")} />
    </div>
  );
}
