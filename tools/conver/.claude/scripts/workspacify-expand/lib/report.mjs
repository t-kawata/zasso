/**
 * Expansion report. Machine-readable truth plus a compact Markdown view.
 */

export function buildExpansionReport({ plan = null, result = null, drift = null } = {}) {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  return {
    planHash: plan?.planHash ?? null,
    actions: plan?.actions ?? [],
    newPackageIds: plan?.newPackageIds ?? [],
    status: result?.status ?? null,
    iterations: result?.iterations ?? null,
    drift: drift ?? null,
    approvalStatus: result?.approvalStatus ?? null,
  };
}

export function renderExpansionReport(report) {
  const lines = ['# Workspacify Expand Report', ''];
  lines.push(`- status: ${report.status ?? 'unknown'}`);
  lines.push(`- planHash: ${report.planHash ?? 'none'}`);
  lines.push(`- new packages: ${(report.newPackageIds ?? []).join(', ') || 'none'}`);
  lines.push(`- actions: ${(report.actions ?? []).length}`);
  if (report.drift) lines.push(`- drift: ${report.drift.ok ? 'clean' : 'refused'}`);
  return `${lines.join('\n')}\n`;
}
