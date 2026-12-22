import type { Role } from "@/lib/hiring/types";

export interface PortalNavItem { href: string; label: string }

export const PORTAL_NAV: Record<Role, PortalNavItem[]> = {
  candidate: [
    { href: "/portal/candidate", label: "Dashboard" },
    { href: "/portal/candidate/profile", label: "My profile" },
    { href: "/portal/candidate/openings", label: "Open roles" },
    { href: "/portal/candidate/applications", label: "Applications" },
    { href: "/portal/candidate/onboarding", label: "Onboarding" },
  ],
  hr: [
    { href: "/portal/hr", label: "Dashboard" },
    { href: "/portal/hr/company", label: "Company" },
    { href: "/portal/hr/openings", label: "Openings" },
    { href: "/portal/hr/talent", label: "Talent pool" },
    { href: "/portal/hr/incentives", label: "Referral bonus" },
    { href: "/portal/hr/onboarding", label: "Onboarding" },
  ],
  admin: [{ href: "/portal/admin", label: "Company verification" }],
};

/** Where each role lands after sign-in. */
export const HOME_FOR_ROLE: Record<Role, string> = {
  candidate: "/portal/candidate",
  hr: "/portal/hr",
  admin: "/portal/admin",
};
