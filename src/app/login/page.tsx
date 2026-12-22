"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Btn, Card } from "@/components/ui";
import { TextField } from "@/components/portal/candidate/FormControls";
import { signIn } from "@/lib/hiring/api";
import { getSupabase } from "@/lib/supabase/client";

/** Only same-origin app paths. Rejects protocol-relative ("//host") and absolute URLs. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/portal";
  return raw;
}

function nextFromLocation(): string {
  if (typeof window === "undefined") return "/portal";
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

export default function LoginPage() {
  const router = useRouter();
  const configured = getSupabase() !== null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await signIn(email.trim(), password);
      router.replace(nextFromLocation());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const sendLink = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    setNotice("");
    const { error: linkError } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}${nextFromLocation()}` },
    });
    setBusy(false);
    if (linkError) setError(linkError.message);
    else setNotice("Magic link sent. Check your email.");
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-6 text-fg">
      <Card className="w-full max-w-sm space-y-4 p-6">
        <h1 className="text-xl font-semibold">Sign in</h1>

        {!configured ? (
          <p role="status" className="text-sm text-muted">
            Sign-in is not available because cloud is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example). The app works fully without it, with data stored in this browser.
          </p>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-3">
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              disabled={busy}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              disabled={busy}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            />
            <Btn variant="primary" type="submit" disabled={busy || !email || !password} className="w-full">
              {busy ? "Signing in…" : "Sign in"}
            </Btn>
            <Btn type="button" disabled={busy || !email} onClick={() => void sendLink()} className="w-full">
              Email me a magic link
            </Btn>
          </form>
        )}

        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        {notice && <p role="status" className="text-sm text-good">{notice}</p>}

        <p className="text-sm text-muted">
          New to the hiring portal?{" "}
          <Link href="/portal/register" className="font-semibold text-accent underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
        <Link href="/" className="block text-sm text-muted underline-offset-4 hover:underline">
          Back to app
        </Link>
      </Card>
    </main>
  );
}
