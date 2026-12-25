"use client";
import { useState, type FormEvent } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, sectionCls, useAsync, zodErrors } from "@/components/portal/hr/shared";
import { Btn, Card, H, Stat } from "@/components/ui";
import { usePortalSession } from "@/lib/hiring/session";
import { getFreelanceProfile, getRecruiterRating, saveFreelanceProfile, uploadAvatar, type FreelanceProfile } from "@/lib/marketplace/api";
import { freelanceProfileSchema, type FreelanceProfileInput } from "@/lib/marketplace/schemas";

const MAX_PHOTO = 2 * 1024 * 1024;
const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];

export default function RecruiterProfilePage() {
  return (
    <RoleGate allow={["freelance"]}>
      <ProfileInner />
    </RoleGate>
  );
}

type Values = Record<string, string | string[]>;
const str = (v: unknown) => (v == null ? "" : String(v));
const joined = (v: string[] | null | undefined) => (v ?? []).join(", ");

function toValues(p: FreelanceProfile): Values {
  return {
    headline: str(p.headline), summary: str(p.summary), location: str(p.location), years_experience: str(p.years_experience),
    languages: joined(p.languages), linkedin_url: str(p.linkedin_url), specializations: joined(p.specializations),
    industries: joined(p.industries), hiring_categories: p.hiring_categories ?? [], geo_coverage: joined(p.geo_coverage),
    fee_expectation: str(p.fee_expectation), bonus_structure: p.bonus_structure, availability: p.availability,
  };
}

function ProfileInner() {
  const s = usePortalSession();
  const uid = s.userId;
  const profile = useAsync(async () => (uid ? getFreelanceProfile(uid) : null), [uid]);
  const rating = useAsync(async () => (uid ? getRecruiterRating(uid) : null), [uid]);

  if (profile.loading) return <p className="text-sm text-muted">Loading profile…</p>;
  if (profile.error) return <ErrorAlert message={profile.error} />;
  if (!profile.data) {
    return (
      <Card>
        <H>Profile not set up</H>
        <p className="text-sm text-muted">Your freelance recruiter profile was not found. Sign out and register again as a freelance recruiter.</p>
      </Card>
    );
  }
  const p = profile.data;
  const tone = p.verification === "verified" ? "good" : p.verification === "rejected" ? "bad" : "warn";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">My recruiter profile</h1>
        <p className="text-sm text-muted">Companies see this profile when you submit a candidate to their requirement.</p>
      </div>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Profile summary">
        <Card className="space-y-2"><div className="text-xs font-medium text-muted">Verification</div><Badge tone={tone}>{p.verification}</Badge></Card>
        <Stat label="Successful placements" value={p.placements_count} />
        <Stat label="Rating" value={rating.data?.avg_rating != null ? `${Number(rating.data.avg_rating).toFixed(1)} / 5` : "—"} sub={`${rating.data?.review_count ?? 0} review(s)`} />
        <Stat label="Availability" value={p.availability} />
      </section>
      <PhotoUpload userId={p.user_id} hasPhoto={!!p.photo_path} onDone={() => void profile.reload()} />
      <ProfileForm key={p.user_id} profile={p} onSaved={() => void profile.reload()} />
    </div>
  );
}

function PhotoUpload({ userId, hasPhoto, onDone }: { userId: string; hasPhoto: boolean; onDone: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    setError(null);
    setMessage(null);
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Use a PNG, JPEG or WebP image");
    if (file.size > MAX_PHOTO) return setError("The photo must be 2 MB or smaller");
    setBusy(true);
    try {
      await uploadAvatar(userId, file);
      setMessage("Photo uploaded.");
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={sectionCls} aria-labelledby="photo-heading">
      <h2 id="photo-heading" className="mb-2 text-sm font-semibold">Profile photo</h2>
      <p className="mb-3 text-xs text-muted">{hasPhoto ? "A photo is on file. Uploading a new one replaces it." : "No photo yet."} PNG, JPEG or WebP, up to 2 MB.</p>
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <span className="rounded-lg border border-line bg-panel px-3 py-2 font-semibold hover:bg-panel2">{busy ? "Uploading…" : "Choose photo"}</span>
        <input type="file" accept={PHOTO_TYPES.join(",")} className="sr-only" disabled={busy} onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Profile photo file" />
      </label>
      <div className="mt-3 space-y-2"><ErrorAlert message={error} />{message && <p role="status" className="text-sm text-good">{message}</p>}</div>
    </section>
  );
}

function ProfileForm({ profile, onSaved }: { profile: FreelanceProfile; onSaved: () => void }) {
  const [values, setValues] = useState<Values>(() => toValues(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const toggleCategory = (c: "technical" | "non_technical") => (checked: boolean) =>
    setValues((v) => {
      const cur = (v.hiring_categories as string[]) ?? [];
      return { ...v, hiring_categories: checked ? [...cur, c] : cur.filter((x) => x !== c) };
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setMessage(null);
    const parsed = freelanceProfileSchema.safeParse({
      ...values,
      years_experience: (values.years_experience as string).trim() === "" ? null : values.years_experience,
    });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await saveFreelanceProfile(profile.user_id, parsed.data as FreelanceProfileInput);
      setMessage("Profile saved.");
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const v = (k: string) => values[k] as string;
  return (
    <form onSubmit={submit} noValidate className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-label="Recruiter profile form">
      <div className="sm:col-span-2"><TextField id="pr-headline" label="Headline" value={v("headline")} onChange={set("headline")} error={errors.headline} maxLength={140} disabled={busy} /></div>
      <div className="sm:col-span-2"><TextAreaField id="pr-summary" label="Professional summary" rows={4} value={v("summary")} onChange={set("summary")} error={errors.summary} maxLength={2000} disabled={busy} /></div>
      <TextField id="pr-location" label="Location" value={v("location")} onChange={set("location")} error={errors.location} disabled={busy} />
      <TextField id="pr-years" label="Years of recruitment experience" type="number" min={0} max={60} step="any" value={v("years_experience")} onChange={set("years_experience")} error={errors.years_experience} disabled={busy} />
      <TextField id="pr-langs" label="Languages (comma separated)" value={v("languages")} onChange={set("languages")} error={errors.languages} disabled={busy} />
      <TextField id="pr-linkedin" label="LinkedIn profile" value={v("linkedin_url")} onChange={set("linkedin_url")} error={errors.linkedin_url} disabled={busy} />
      <TextField id="pr-spec" label="Hiring specializations (comma separated)" value={v("specializations")} onChange={set("specializations")} error={errors.specializations} disabled={busy} />
      <TextField id="pr-ind" label="Industries served (comma separated)" value={v("industries")} onChange={set("industries")} error={errors.industries} disabled={busy} />
      <fieldset className="space-y-2 text-sm">
        <legend className="text-xs font-medium text-muted">Hiring categories</legend>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={(values.hiring_categories as string[]).includes("technical")} onChange={(e) => toggleCategory("technical")(e.target.checked)} /> Technical</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={(values.hiring_categories as string[]).includes("non_technical")} onChange={(e) => toggleCategory("non_technical")(e.target.checked)} /> Non-technical</label>
      </fieldset>
      <TextField id="pr-geo" label="Geographic hiring coverage (comma separated)" value={v("geo_coverage")} onChange={set("geo_coverage")} error={errors.geo_coverage} disabled={busy} />
      <TextField id="pr-fee" label="Recruitment fee expectation" value={v("fee_expectation")} onChange={set("fee_expectation")} error={errors.fee_expectation} disabled={busy} maxLength={500} />
      <SelectField id="pr-bonus" label="Preferred bonus structure" value={v("bonus_structure")} onChange={set("bonus_structure")} error={errors.bonus_structure} disabled={busy}>
        <option value="either">Either fixed or percentage</option><option value="fixed">Fixed amount</option><option value="percentage">Percentage of CTC</option>
      </SelectField>
      <SelectField id="pr-avail" label="Availability" value={v("availability")} onChange={set("availability")} error={errors.availability} disabled={busy}>
        <option value="available">Available</option><option value="limited">Limited</option><option value="unavailable">Unavailable</option>
      </SelectField>
      <div className="sm:col-span-2 space-y-2">
        <ErrorAlert message={formError} />
        {message && <p role="status" className="text-sm text-good">{message}</p>}
        <Btn type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Btn>
      </div>
    </form>
  );
}
