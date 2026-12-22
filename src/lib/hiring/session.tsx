"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { getMembership, getProfile, signOut as apiSignOut } from "./api";
import type { CompanyMember, Profile, Role } from "./types";

export interface PortalSession {
  /** Supabase is configured in this build. False means the portal shows a setup notice. */
  configured: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  role: Role | null;
  /** Company membership for `hr` users. Null for candidates and admins, or when an hr user has no company yet. */
  membership: CompanyMember | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

type SessionState = Omit<PortalSession, "refresh" | "signOut" | "configured">;
const EMPTY: SessionState = { userId: null, email: null, profile: null, role: null, membership: null, loading: false };

const Ctx = createContext<PortalSession | null>(null);

/** Loads the signed-in user, their profile (role) and company membership once, and keeps them in sync with auth events. */
export function PortalSessionProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const configured = !!sb;
  const [state, setState] = useState<SessionState>({ ...EMPTY, loading: configured });

  /** Pure fetch: returns the next state without touching React state (keeps effects free of sync setState). */
  const fetchState = useCallback(async (): Promise<SessionState | null> => {
    const c = getSupabase();
    if (!c) return null;
    const { data } = await c.auth.getUser();
    const user = data.user;
    if (!user) return EMPTY;
    const [profile, membership] = await Promise.all([getProfile(user.id), getMembership(user.id)]);
    return { userId: user.id, email: user.email ?? null, profile, role: profile?.role ?? null, membership, loading: false };
  }, []);

  const load = useCallback(async () => {
    const next = await fetchState();
    if (next) setState(next);
  }, [fetchState]);

  useEffect(() => {
    const c = getSupabase();
    if (!c) return;
    let alive = true;
    void fetchState().then((next) => {
      if (alive && next) setState(next);
    });
    const { data: sub } = c.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void fetchState().then((next) => {
          if (alive && next) setState(next);
        });
      }
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [fetchState]);

  const signOut = useCallback(async () => {
    await apiSignOut();
    setState(EMPTY);
  }, []);

  const value = useMemo<PortalSession>(
    () => ({ ...state, configured, refresh: load, signOut }),
    [state, configured, load, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePortalSession(): PortalSession {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePortalSession must be used inside PortalSessionProvider");
  return v;
}
