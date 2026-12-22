"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Btn, Card, H } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidateProfileForm } from "@/components/portal/candidate/CandidateProfileForm";
import { TextField } from "@/components/portal/candidate/FormControls";
import { getCandidateProfile, updateMyName } from "@/lib/hiring/api";
import { registerSchema } from "@/lib/hiring/schemas";
import { usePortalSession } from "@/lib/hiring/session";
import type { CandidateProfile } from "@/lib/hiring/types";

export default function CandidateProfilePage() {
  return (
    <RoleGate allow={["candidate"]}>
      <ProfileEditor />
    </RoleGate>
  );
}

function ProfileEditor() {
  const s = usePortalSession();
  const userId = s.userId;
  const [row, setRow] = useState<CandidateProfile | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getCandidateProfile(userId)
      .then((r) => {
        if (alive) setRow(r);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  if (!userId) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">My profile</h1>
        <p className="text-sm text-muted">Recruiters only see what you choose to share, and only while your profile is discoverable.</p>
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      <NameForm
        key={s.profile?.full_name ?? ""}
        userId={userId}
        initialName={s.profile?.full_name ?? ""}
        email={s.email}
        onSaved={() => void s.refresh()}
      />

      {row === undefined && !error && <p className="text-sm text-muted">Loading profile…</p>}
      {row !== undefined && (
        <CandidateProfileForm key={row?.updated_at ?? "new"} userId={userId} initial={row} />
      )}
    </div>
  );
}

function NameForm({
  userId,
  initialName,
  email,
  onSaved,
}: {
  userId: string;
  initialName: string;
  email: string | null;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("");
    const parsed = registerSchema.shape.full_name.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter your name");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await updateMyName(userId, parsed.data);
      setStatus("Name saved.");
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <H>Account</H>
      <form onSubmit={submit} noValidate className="space-y-3">
        {email && <p className="text-sm text-muted">Signed in as {email}</p>}
        <TextField
          label="Full name"
          autoComplete="name"
          maxLength={80}
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          error={error || undefined}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Btn variant="primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save name"}
          </Btn>
          {status && <p role="status" className="text-sm text-good">{status}</p>}
        </div>
      </form>
    </Card>
  );
}
