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
    { href: "/portal/hr/vault", label: "Resume Vault" },
    { href: "/portal/hr/incentives", label: "Referral bonus" },
    { href: "/portal/hr/onboarding", label: "Onboarding" },
    { href: "/portal/hr/requirements", label: "Requirements" },
    { href: "/portal/projects", label: "Project bids" },
    { href: "/portal/hr/projects", label: "My projects" },
    { href: "/portal/hr/services", label: "Services" },
  ],
  freelance: [
    { href: "/portal/recruiter", label: "Dashboard" },
    { href: "/portal/recruiter/profile", label: "My profile" },
    { href: "/portal/recruiter/talent", label: "Candidates" },
    { href: "/portal/recruiter/requirements", label: "Requirements" },
    { href: "/portal/recruiter/pipeline", label: "Pipeline" },
    { href: "/portal/recruiter/bonuses", label: "Bonuses" },
  ],
  client: [
    { href: "/portal/client", label: "Dashboard" },
    { href: "/portal/client/profile", label: "My profile" },
    { href: "/portal/client/projects", label: "Projects" },
  ],
  admin: [
    { href: "/portal/admin", label: "Company verification" },
    { href: "/portal/admin/recruiters", label: "Recruiters" },
    { href: "/portal/admin/marketplace", label: "Marketplace" },
    { href: "/portal/admin/disputes", label: "Disputes" },
    { href: "/portal/admin/reviews", label: "Reviews" },
    { href: "/portal/admin/audit", label: "Audit log" },
  ],
};

/** Where each role lands after sign-in. */
export const HOME_FOR_ROLE: Record<Role, string> = {
  candidate: "/portal/candidate",
  hr: "/portal/hr",
  freelance: "/portal/recruiter",
  client: "/portal/client",
  admin: "/portal/admin",
};
