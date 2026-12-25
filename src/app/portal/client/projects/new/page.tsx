"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, Card, H } from "@/components/ui";
import { ErrorAlert, errorMessage, sectionCls } from "@/components/portal/hr/shared";
import { ProjectFields, ProjectReview, EMPTY_PROJECT, STEP_FIELDS, validateProject, type ProjectFormValues } from "@/components/marketplace/projects/ProjectForm";
import { projectTransition, saveProject } from "@/lib/marketplace/api";

const STEPS = ["Basics", "Requirements and scope", "Budget and timeline", "Review"] as const;

export default function NewProjectPage() {
  return (
    <RoleGate allow={["client"]}>
      <Wizard />
    </RoleGate>
  );
}

function Wizard() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [values, setValues] = useState<ProjectFormValues>(EMPTY_PROJECT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const set = <K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => {
      const next = { ...e };
      delete next[key as string];
      return next;
    });
  };

  const next = () => {
    if (step === 4) return;
    const check = validateProject(values);
    if (!check.ok) {
      // Only the fields of the current step block moving forward; later steps are checked on submit.
      const stepFields = step < 4 ? STEP_FIELDS[step] : [];
      const mine = Object.fromEntries(Object.entries(check.errors).filter(([k]) => (stepFields as string[]).includes(k)));
      if (Object.keys(mine).length > 0) {
        setErrors(mine);
        setError("Fix the highlighted fields to continue.");
        return;
      }
    }
    setError(null);
    setErrors({});
    setStep((s) => (s + 1) as 1 | 2 | 3 | 4);
  };

  const back = () => {
    setError(null);
    setErrors({});
    setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
  };

  const submit = async (publish: boolean) => {
    setError(null);
    const check = validateProject(values);
    if (!check.ok) {
      setErrors(check.errors);
      const firstStep = (Object.keys(check.errors).length ? (Object.keys(STEP_FIELDS) as unknown as (1 | 2 | 3)[]).find((n) => (STEP_FIELDS[n] as string[]).some((f) => f in check.errors)) : undefined);
      if (firstStep) setStep(firstStep);
      setError("Some details need attention before saving.");
      return;
    }
    setBusy(true);
    try {
      // Keep the draft id so a failed publish can be retried from the project page.
      const id = savedId ?? (await saveProject(null, check.data));
      setSavedId(id);
      if (publish) {
        await projectTransition(id, "publish");
      }
      router.push(`/portal/client/projects/${id}?saved=${publish ? "published" : "draft"}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/portal/client/projects" className="text-xs text-muted hover:text-fg">← All projects</Link>
          <h1 className="text-xl font-semibold">New project</h1>
          <p className="text-sm text-muted">Step {step} of 4: {STEPS[step - 1]}</p>
        </div>
      </div>

      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Wizard steps">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const active = n === step;
          return (
            <li key={label}>
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => (n < step ? setStep(n as 1 | 2 | 3 | 4) : undefined)}
                className={`rounded-full border px-3 py-1 font-semibold ${active ? "border-accent bg-accent/10 text-fg" : "border-line text-muted"}`}
              >
                {n}. {label}
              </button>
            </li>
          );
        })}
      </ol>

      <section className={sectionCls}>
        {step < 4 && <ProjectFields values={values} set={set} errors={errors} step={step as 1 | 2 | 3} disabled={busy} />}
        {step === 4 && (
          <div className="space-y-4">
            <H>Review before saving</H>
            <ProjectReview values={values} />
            <p className="text-sm text-muted">
              Save as draft to keep editing. Publishing opens the project to verified companies until the proposal deadline.
              Publishing needs a future deadline and a budget range.
            </p>
          </div>
        )}
        <div className="mt-6">
          <ErrorAlert message={error} />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Btn onClick={back} disabled={step === 1 || busy}>Back</Btn>
        {step < 4 ? (
          <Btn variant="primary" onClick={next} disabled={busy}>Continue</Btn>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => submit(false)} disabled={busy}>{busy ? "Saving…" : "Save as draft"}</Btn>
            <Btn variant="primary" onClick={() => submit(true)} disabled={busy}>{busy ? "Publishing…" : "Publish project"}</Btn>
          </div>
        )}
      </div>
      <Card className="text-xs text-muted">Drafts are visible only to you. Attachments are added after the project is saved.</Card>
    </div>
  );
}
