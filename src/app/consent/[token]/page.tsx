"use client";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { ErrorAlert, errorMessage } from "@/components/portal/hr/shared";
import { respondCandidateConsent } from "@/lib/marketplace/api";

// Public page: a candidate answers a consent request without signing in.
export default function CandidateConsentPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted">Loading…</p>}>
      <ConsentInner />
    </Suspense>
  );
}

function ConsentInner() {
  const { token } = useParams<{ token: string }>();
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const answer = async (accept: boolean) => {
    setError(null);
    setBusy(true);
    try {
      setResult(await respondCandidateConsent(token, accept));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const messages: Record<string, string> = {
    granted: "Thank you. You agreed to let this recruiter submit your profile for hiring opportunities. You can withdraw at any time by opening this same link again.",
    declined: "You declined. This recruiter will not submit your profile.",
    withdrawn: "Your consent is withdrawn. Open submissions with your profile were closed.",
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-start px-4 py-12">
      <Card className="w-full space-y-4">
        <H>Consent to share your profile</H>
        {result ? (
          <p role="status" className="text-sm">{messages[result] ?? "Your answer was saved."}</p>
        ) : (
          <>
            <p className="text-sm">
              An independent recruiter on InterviewOS-120 would like to submit your profile to companies that are hiring.
              They will share your details only with a company that has an open requirement for your skills, and they cannot
              share your contact details or resume without your permission.
            </p>
            <p className="text-xs text-muted">You do not need an account to answer. This link expires 14 days after it was created.</p>
            <ErrorAlert message={error} />
            <div className="flex flex-wrap gap-3">
              <Btn variant="primary" onClick={() => void answer(true)} disabled={busy}>Accept</Btn>
              <Btn onClick={() => void answer(false)} disabled={busy}>Decline</Btn>
            </div>
            <p className="text-xs text-muted">If you already accepted and want to withdraw, use the same link and choose Decline.</p>
          </>
        )}
      </Card>
    </main>
  );
}
