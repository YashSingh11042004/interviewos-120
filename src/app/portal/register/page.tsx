"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Card, H } from "@/components/ui";
import { PortalNotConfigured } from "@/components/portal/PortalShell";
import { TextField } from "@/components/portal/candidate/FormControls";
import { signUp } from "@/lib/hiring/api";
import { registerSchema, type RegisterInput } from "@/lib/hiring/schemas";
import { usePortalSession } from "@/lib/hiring/session";

type RecruiterMode = "new" | "invite";
type Field = "full_name" | "email" | "password" | "company_name" | "invite_code";
type Errors = Partial<Record<Field, string>>;

const FIELDS: string[] = ["full_name", "email", "password", "company_name", "invite_code"];

interface FormValues {
  full_name: string;
  email: string;
  password: string;
  company_name: string;
  invite_code: string;
}

const EMPTY: FormValues = { full_name: "", email: "", password: "", company_name: "", invite_code: "" };

/** Maps zod issues onto the visible fields. Issues for the hidden recruiter field are moved to the one being shown. */
function toErrors(issues: { path: PropertyKey[]; message: string }[], mode: RecruiterMode): Errors {
  const out: Errors = {};
  for (const issue of issues) {
    let key = String(issue.path[0] ?? "");
    let message = issue.message;
    if (key === "company_name" && mode === "invite") {
      key = "invite_code";
      message = "Enter the invite code from your teammate";
    }
    if (key === "invite_code" && mode === "new") continue;
    if (!FIELDS.includes(key)) continue;
    const field = key as Field;
    if (!out[field]) out[field] = message;
  }
  return out;
}

function Choice({
  name,
  checked,
  title,
  text,
  onSelect,
  disabled,
}: {
  name: string;
  checked: boolean;
  title: string;
  text: string;
  onSelect: () => void;
  disabled: boolean;
}) {
  return (
    <label
      className={`block cursor-pointer rounded-xl border px-4 py-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-accent ${
        checked ? "border-accent bg-accent/10" : "border-line hover:bg-panel2"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="block font-semibold">{title}</span>
      <span className="mt-0.5 block text-xs text-muted">{text}</span>
    </label>
  );
}

export default function RegisterPage() {
  const s = usePortalSession();
  if (!s.configured) return <PortalNotConfigured />;
  return <Register />;
}

function Register() {
  const s = usePortalSession();
  const router = useRouter();
  const [role, setRole] = useState<RegisterInput["role"]>("candidate");
  const [clientType, setClientType] = useState<"individual" | "business">("individual");
  const [mode, setMode] = useState<RecruiterMode>("new");
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);

  if (s.loading) return <p className="p-6 text-sm text-muted">Loading…</p>;

  if (confirmEmail) {
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <H>Check your email to confirm</H>
        <p className="text-sm">
          We sent a confirmation link to <span className="font-semibold">{confirmEmail}</span>. Open it to finish creating your account.
        </p>
        <Link href="/login" className="inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">
          Go to sign in
        </Link>
      </Card>
    );
  }

  if (s.userId) {
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <H>You are signed in</H>
        <p className="text-sm text-muted">To create another account, sign out first.</p>
        <Link href="/portal" className="inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">
          Go to your portal
        </Link>
      </Card>
    );
  }

  const set = (field: Field, value: string) => setValues((v) => ({ ...v, [field]: value }));
  const fieldProps = (field: Field) => ({
    value: values[field],
    disabled: busy,
    error: errors[field],
    onChange: (e: ChangeEvent<HTMLInputElement>) => set(field, e.target.value),
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError("");
    const input: RegisterInput = {
      role,
      full_name: values.full_name,
      email: values.email,
      password: values.password,
      company_name: (role === "hr" && mode === "new") || (role === "client" && clientType === "business") ? values.company_name : "",
      client_type: clientType,
      invite_code: role === "hr" && mode === "invite" ? values.invite_code : "",
    };
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(toErrors(parsed.error.issues, mode));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { needsConfirmation } = await signUp(parsed.data);
      if (needsConfirmation) setConfirmEmail(parsed.data.email);
      else router.replace("/portal");
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Create your account</h1>
        <p className="text-sm text-muted">Candidates find roles. Recruiters manage a company&apos;s hiring.</p>
      </div>

      <form onSubmit={submit} noValidate className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">I am registering as</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Choice
              name="role"
              checked={role === "candidate"}
              title="Candidate"
              text="Build a profile, apply to roles and track onboarding."
              disabled={busy}
              onSelect={() => setRole("candidate")}
            />
            <Choice
              name="role"
              checked={role === "hr"}
              title="Company recruiter"
              text="Post roles, nominate candidates and run onboarding for your company."
              disabled={busy}
              onSelect={() => setRole("hr")}
            />
            <Choice
              name="role"
              checked={role === "freelance"}
              title="Freelance recruiter"
              text="Build a private talent pool, submit consenting candidates and earn recruitment bonuses."
              disabled={busy}
              onSelect={() => setRole("freelance")}
            />
            <Choice
              name="role"
              checked={role === "client"}
              title="Client"
              text="Post a project, compare company proposals and award the work."
              disabled={busy}
              onSelect={() => setRole("client")}
            />
          </div>
        </fieldset>

        {role === "client" && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Client type</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <Choice
                name="client-type"
                checked={clientType === "individual"}
                title="Individual"
                text="You are hiring for yourself."
                disabled={busy}
                onSelect={() => setClientType("individual")}
              />
              <Choice
                name="client-type"
                checked={clientType === "business"}
                title="Business"
                text="You are hiring for a registered business."
                disabled={busy}
                onSelect={() => setClientType("business")}
              />
            </div>
          </fieldset>
        )}

        <TextField label="Full name" autoComplete="name" maxLength={80} {...fieldProps("full_name")} />
        <TextField label="Email" type="email" autoComplete="email" {...fieldProps("email")} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          maxLength={72}
          hint="At least 8 characters."
          {...fieldProps("password")}
        />

        {role === "client" && clientType === "business" && (
          <TextField label="Business name" maxLength={120} autoComplete="organization" {...fieldProps("company_name")} />
        )}

        {role === "hr" && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Company</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <Choice
                name="company-mode"
                checked={mode === "new"}
                title="New company"
                text="Create a company. A platform admin verifies it before its roles go live."
                disabled={busy}
                onSelect={() => setMode("new")}
              />
              <Choice
                name="company-mode"
                checked={mode === "invite"}
                title="Join with invite code"
                text="A teammate who manages the company gives you a code."
                disabled={busy}
                onSelect={() => setMode("invite")}
              />
            </div>
            <div className="pt-2">
              {mode === "new" ? (
                <TextField label="Company name" maxLength={120} autoComplete="organization" {...fieldProps("company_name")} />
              ) : (
                <TextField
                  label="Invite code"
                  maxLength={16}
                  autoComplete="off"
                  spellCheck={false}
                  hint="8 characters, from a teammate in your company."
                  {...fieldProps("invite_code")}
                />
              )}
            </div>
          </fieldset>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Creating account…" : "Create account"}
          </button>
          {formError && <p role="alert" className="text-sm text-bad">{formError}</p>}
        </div>
      </form>

      <p className="text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-accent underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
