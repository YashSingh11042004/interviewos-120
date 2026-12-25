"use client";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, Card } from "@/components/ui";
import { ErrorAlert, SelectField, TextField, errorMessage, zodErrors, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { getClientProfile, saveClientProfile } from "@/lib/marketplace/api";
import { clientProfileSchema, type ClientProfileInput } from "@/lib/marketplace/schemas";
import { usePortalSession } from "@/lib/hiring/session";

type Values = Record<"client_type" | "display_name" | "company_name" | "website" | "industry" | "location" | "contact_name" | "contact_email" | "contact_phone", string>;
const EMPTY: Values = {
  client_type: "individual", display_name: "", company_name: "", website: "", industry: "", location: "",
  contact_name: "", contact_email: "", contact_phone: "",
};

export default function ClientProfilePage() {
  return (
    <RoleGate allow={["client"]}>
      <ClientProfileForm />
    </RoleGate>
  );
}

function ClientProfileForm() {
  const s = usePortalSession();
  const uid = s.userId;
  const existing = useAsync(() => (uid ? getClientProfile(uid) : Promise.resolve(null)), [uid]);
  if (existing.loading) return <p className="text-sm text-muted">Loading profile…</p>;
  return <ProfileEditor key={existing.data?.user_id ?? "new"} uid={uid} initial={existing.data} onSaved={existing.reload} />;
}

function ProfileEditor({ uid, initial, onSaved }: { uid: string | null; initial: { client_type: "individual" | "business"; display_name: string; company_name: string | null; website: string | null; industry: string | null; location: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null } | null; onSaved: () => void }) {
  const existing = { data: initial, error: null as string | null, reload: onSaved };
  const [values, setValues] = useState<Values>(() => initial ? {
    client_type: initial.client_type, display_name: initial.display_name, company_name: initial.company_name ?? "", website: initial.website ?? "",
    industry: initial.industry ?? "", location: initial.location ?? "", contact_name: initial.contact_name ?? "",
    contact_email: initial.contact_email ?? "", contact_phone: initial.contact_phone ?? "",
  } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);


  const set = (k: keyof Values, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setErrors((e) => {
      const n = { ...e };
      delete n[k];
      return n;
    });
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    const parsed = clientProfileSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setBusy(true);
    try {
      await saveClientProfile(uid as string, parsed.data as ClientProfileInput);
      setNotice("Profile saved.");
      existing.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Client profile</h1>
        <p className="text-sm text-muted">Companies see your display name and company on your projects. Contact details stay private to you.</p>
      </div>
      <section className={sectionCls} aria-labelledby="client-basics">
        <h2 id="client-basics" className="mb-4 text-sm font-semibold">Who you are</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField id="cp-type" label="Client type" value={values.client_type} onChange={(e) => set("client_type", e.target.value)} error={errors.client_type}>
            <option value="individual">Individual</option>
            <option value="business">Business</option>
          </SelectField>
          <TextField id="cp-name" label="Your name" maxLength={120} value={values.display_name} onChange={(e) => set("display_name", e.target.value)} error={errors.display_name} required />
          <TextField id="cp-company" label="Company name (business clients)" maxLength={120} value={values.company_name} onChange={(e) => set("company_name", e.target.value)} error={errors.company_name} />
          <TextField id="cp-website" label="Website" type="url" maxLength={300} value={values.website} onChange={(e) => set("website", e.target.value)} error={errors.website} />
          <TextField id="cp-industry" label="Industry" maxLength={80} value={values.industry} onChange={(e) => set("industry", e.target.value)} error={errors.industry} />
          <TextField id="cp-location" label="Location" maxLength={120} value={values.location} onChange={(e) => set("location", e.target.value)} error={errors.location} />
        </div>
      </section>
      <section className={sectionCls} aria-labelledby="client-contact">
        <h2 id="client-contact" className="mb-1 text-sm font-semibold">Private contact details</h2>
        <p className="mb-4 text-xs text-muted">Only you can read these. They are not shown to companies.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="cp-cname" label="Contact person" maxLength={120} value={values.contact_name} onChange={(e) => set("contact_name", e.target.value)} error={errors.contact_name} />
          <TextField id="cp-cemail" label="Contact email" type="email" maxLength={200} value={values.contact_email} onChange={(e) => set("contact_email", e.target.value)} error={errors.contact_email} />
          <TextField id="cp-cphone" label="Contact phone" maxLength={30} value={values.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} error={errors.contact_phone} />
        </div>
      </section>
      <ErrorAlert message={error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      <div className="flex justify-end">
        <Btn variant="primary" onClick={submit} disabled={busy}>{busy ? "Saving…" : "Save profile"}</Btn>
      </div>
      {!existing.data && <Card className="text-xs text-muted">No client profile was found for this account. Saving creates it.</Card>}
    </div>
  );
}
