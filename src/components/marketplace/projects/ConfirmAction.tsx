"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { errorMessage } from "@/components/portal/hr/shared";

/** A button that asks for confirmation, runs the action, and shows the server message on failure. */
export function ConfirmAction({
  label,
  question,
  onRun,
  variant = "default",
  disabled,
  onDone,
}: {
  label: string;
  question: string;
  onRun: () => Promise<unknown>;
  variant?: "default" | "primary";
  disabled?: boolean;
  onDone?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Btn
        variant={variant}
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        onClick={async () => {
          if (!window.confirm(question)) return;
          setBusy(true);
          setError(null);
          try {
            await onRun();
            onDone?.();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Working…" : label}
      </Btn>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}

/** Runs an async action with busy and error state for inline forms and buttons. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, notice, run, setError, setNotice };
}
