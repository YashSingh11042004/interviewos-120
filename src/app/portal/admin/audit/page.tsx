"use client";
import { RoleGate } from "@/components/portal/PortalShell";
import { EmptyState, ErrorAlert, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { adminListAudit } from "@/lib/marketplace/api";

export default function AdminAuditPage() {
  return (
    <RoleGate allow={["admin"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const list = useAsync(() => adminListAudit(200), []);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Audit log</h1>
        <p className="text-sm text-muted">Every marketplace state change, newest first. Records cannot be edited from the app.</p>
      </div>
      <ErrorAlert message={list.error} />
      {list.loading ? <p className="text-sm text-muted">Loading audit log…</p> : (list.data ?? []).length === 0 ? (
        <EmptyState>No audit events yet.</EmptyState>
      ) : (
        <div className={`${sectionCls} overflow-x-auto p-0`}>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Audit events</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">When</th>
                <th scope="col" className="px-4 py-3 font-medium">Action</th>
                <th scope="col" className="px-4 py-3 font-medium">Entity</th>
                <th scope="col" className="px-4 py-3 font-medium">Actor</th>
              </tr>
            </thead>
            <tbody>
              {(list.data ?? []).map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2 whitespace-nowrap text-muted">{fmtDateTime(e.created_at)}</td>
                  <td className="px-4 py-2 font-mono text-xs">{e.action}</td>
                  <td className="px-4 py-2">{e.entity}{e.entity_id ? <span className="ml-1 font-mono text-[11px] text-muted">{e.entity_id.slice(0, 8)}</span> : null}</td>
                  <td className="px-4 py-2 font-mono text-[11px] text-muted">{e.actor_id ? e.actor_id.slice(0, 8) : "system"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
