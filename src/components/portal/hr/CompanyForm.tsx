"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { updateCompany } from "@/lib/hiring/api";
import { companySchema } from "@/lib/hiring/schemas";
import type { Company } from "@/lib/hiring/types";
import { ErrorAlert, TextAreaField, TextField, errorMessage, zodErrors } from "./shared";

interface CompanyValues {
  name: string;
  website: string;
  industry: string;
  location: string;
  about: string;
}

function valuesFrom(c: Company): CompanyValues {
  return {
    name: c.name,
    website: c.website ?? "",
    industry: c.industry ?? "",
    location: c.location ?? "",
    about: c.about ?? "",
  };
}

/** Owner-only editor. Values start from `company` on mount; after a save the typed values already match the stored ones. */
export function CompanyForm({ company, onSaved }: { company: Company; onSaved: () => void }) {
  const [values, setValues] = useState<CompanyValues>(() => valuesFrom(company));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const set = (key: keyof CompanyValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setSaved(false);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const parsed = companySchema.safeParse(values);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await updateCompany(company.id, parsed.data);
      setSaved(true);
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2" aria-label="Company details">
      <TextField id="co-name" label="Company name" value={values.name} onChange={set("name")} error={errors.name} maxLength={120} required />
      <TextField id="co-website" label="Website" placeholder="https://" value={values.website} onChange={set("website")} error={errors.website} />
      <TextField id="co-industry" label="Industry" value={values.industry} onChange={set("industry")} error={errors.industry} maxLength={80} />
      <TextField id="co-location" label="Location" value={values.location} onChange={set("location")} error={errors.location} maxLength={120} />
      <div className="sm:col-span-2">
        <TextAreaField
          id="co-about"
          label="About"
          rows={5}
          value={values.about}
          onChange={set("about")}
          error={errors.about}
          hint="Shown to candidates when the company has a verified role. Up to 2000 characters."
          maxLength={2000}
        />
      </div>
      <div className="space-y-3 sm:col-span-2">
        <ErrorAlert message={formError} />
        <div className="flex items-center gap-3">
          <Btn variant="primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save company"}
          </Btn>
          {saved && <span className="text-sm text-good" role="status">Saved</span>}
        </div>
      </div>
    </form>
  );
}
