// Extra data access for the project bidding pages. Owned by workstream B.
// Pages call api.ts first; add here only what api.ts does not provide.
import { client, orEmpty, unwrap, type ProposalRow, type ProjectRow, type AwardRow, type Res } from "./api";
import type { ProposalInput } from "./schemas";

/** Proposals a company has created or submitted (drafts included, visible to that company's members only). */
export async function listProposalsForCompany(companyId: string): Promise<ProposalRow[]> {
  return orEmpty(
    await client().from("proposals").select("*").eq("company_id", companyId).order("updated_at", { ascending: false }),
  ) as unknown as ProposalRow[];
}

export async function listProjectsByIds(ids: string[]): Promise<ProjectRow[]> {
  if (ids.length === 0) return [];
  return orEmpty(await client().from("projects").select("*").in("id", ids)) as unknown as ProjectRow[];
}

/** Awards held by one company (offered, accepted, declined or withdrawn). */
export async function listCompanyAwards(companyId: string): Promise<AwardRow[]> {
  return orEmpty(await client().from("project_awards").select("*").eq("company_id", companyId).order("offered_at", { ascending: false })) as AwardRow[];
}

export interface ProjectMessageRow {
  id: number;
  project_id: string;
  proposal_id: string;
  kind: "message" | "clarification" | "revision_request" | "system";
  body: string;
  created_at: string;
}

/** Latest conversation items across the given projects, for the client dashboard activity list. */
export async function listRecentMessagesForProjects(projectIds: string[], limit = 15): Promise<ProjectMessageRow[]> {
  if (projectIds.length === 0) return [];
  return orEmpty(
    await client()
      .from("project_messages")
      .select("id, project_id, proposal_id, kind, body, created_at")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false })
      .limit(limit),
  ) as ProjectMessageRow[];
}

/** Number of non-draft proposals on a project. Uses the paged comparison with one row. */
export async function countProjectProposals(projectId: string): Promise<number> {
  const rows = (await client().rpc("list_project_proposals", {
    p_project: projectId, p_filters: {}, p_sort: "submitted_desc", p_page: 1, p_page_size: 1,
  })) as unknown as Res<{ total_count: number }[]>;
  if (rows.error) throw new Error(rows.error.message);
  return rows.data?.[0]?.total_count ?? 0;
}

/** Whether the caller's company has expressed interest in a project. */
export async function hasInterest(projectId: string, companyId: string): Promise<boolean> {
  const row = unwrap(
    await client().from("project_interests").select("project_id").eq("project_id", projectId).eq("company_id", companyId).maybeSingle(),
  );
  return row != null;
}

/** Proposal save that also carries team composition and portfolio references (not in proposalSchema). */
export async function saveProposalFull(
  projectId: string,
  input: ProposalInput & { team_composition: { role: string; count: number }[]; portfolio_refs: string[] },
  submit: boolean,
): Promise<string> {
  return unwrap(await client().rpc("save_proposal", { p_project: projectId, p: input, p_submit: submit }) as Res<string>);
}

/** Company profile row (verified companies are visible to every signed-in user; others only to members). */
export async function getCompanyPublic(companyId: string): Promise<{
  id: string; name: string; website: string | null; industry: string | null; location: string | null; about: string | null; verification: string;
} | null> {
  return unwrap(
    await client().from("companies").select("id, name, website, industry, location, about, verification").eq("id", companyId).maybeSingle(),
  ) as {
    id: string; name: string; website: string | null; industry: string | null; location: string | null; about: string | null; verification: string;
  } | null;
}

/** Deletes a draft project the caller owns (RLS allows this only while status is draft). */
export async function deleteDraftProject(projectId: string): Promise<void> {
  unwrap(await client().from("projects").delete().eq("id", projectId).select("id"));
}

/** Interest counts for many projects in one request (aggregate view, visible projects only). */
export async function interestCountsFor(projectIds: string[]): Promise<Record<string, number>> {
  if (projectIds.length === 0) return {};
  const rows = orEmpty(await client().from("project_interest_counts").select("project_id, interested_companies").in("project_id", projectIds)) as unknown as { project_id: string; interested_companies: number }[];
  return Object.fromEntries(rows.map((r) => [r.project_id, r.interested_companies]));
}
