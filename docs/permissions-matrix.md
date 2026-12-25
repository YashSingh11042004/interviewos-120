# Permissions matrix

Enforced in the database (RLS, column grants and RPC checks). The browser role guard is a usability layer only.

## Resume Vault

| Action | Company owner | Company recruiter | Assigned recruiter | Other company | Freelance recruiter | Candidate | Anonymous | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Read candidate record | Yes | Yes | Yes | No | No | No | No | Yes (read) |
| Create or edit profile | Yes | Yes | Yes | No | No | No | No | No |
| Set or read compensation | Yes | No | Yes (own candidates) | No | No | No | No | Yes (read) |
| Add resume version | Yes | Yes | Yes | No | No | No | No | No |
| Open resume (signed link) | Yes | Yes | Yes | No | No | No | No | Yes |
| Record or withdraw consent | Yes | Yes | Yes | No | No | No | No | No |
| Merge records | Yes | Yes | Yes | No | No | No | No | No |
| Search vault | Yes (own company) | Yes (own company) | Yes (own company) | Empty results | No | No | No | No |

Notes:
- "Assigned recruiter" is the member who created the candidate or was assigned to it; compensation follows that assignment.
- Search never returns compensation fields.
- Admin read access is granted by policy for audit and support; the app does not expose admin editing of vault records.

## Marketplace and hiring
See `docs/marketplace.md` section 5 for the full rules. Summary: freelance recruiters see only their own submissions and only consenting candidates; companies see a candidate only through the consent-aware view; client drafts stay private; awards and milestones are visible to the two parties; reviews are public only when published.
