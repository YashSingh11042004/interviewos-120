"use client";
import Link from "next/link";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

export default function Login() {
  const sb = getSupabase();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); setMsg("");
    const { error } = await fn();
    setBusy(false);
    setMsg(error ? error.message : ok);
  };
  const input = "w-full rounded-md border border-neutral-700 bg-neutral-900 p-2 text-sm";
  const btn = "rounded-md border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800 disabled:opacity-50";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-950 p-6 text-neutral-100">
      <div className="w-full max-w-sm space-y-4 rounded-xl border border-neutral-800 bg-neutral-900/60 p-6">
        <h1 className="text-xl font-semibold">Sign in</h1>
        {!sb ? (
          <p role="status" className="text-sm text-neutral-400">Cloud sync is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example). The app works fully without it, with data stored in this browser.</p>
        ) : (
          <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
            <label className="block text-sm">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" /></label>
            <label className="block text-sm">Password (optional for magic link)<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} autoComplete="current-password" /></label>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy || !email || !password} className={btn} onClick={() => run(() => sb.auth.signInWithPassword({ email, password }), "Signed in. Go to Settings to sync.")}>Sign in</button>
              <button disabled={busy || !email || !password} className={btn} onClick={() => run(() => sb.auth.signUp({ email, password }), "Check your email to confirm your account.")}>Sign up</button>
              <button disabled={busy || !email} className={btn} onClick={() => run(() => sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/settings` } }), "Magic link sent. Check your email.")}>Email magic link</button>
            </div>
          </form>
        )}
        {msg && <p role="status" className="text-sm text-amber-300">{msg}</p>}
        <Link href="/" className="block text-sm text-neutral-400 underline">Back to app</Link>
      </div>
    </main>
  );
}
