// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Doctor = artifact inventory plus declared link checks. It is read-only.

import { advisory } from './finding.mjs';
import { checkArtifactLinks, inventoryArtifacts } from './artifact-index.mjs';

/** Build the doctor model from a workspace root. */
export function buildDoctor({ workspaceRoot }) {
  const inventory = inventoryArtifacts(workspaceRoot);
  const links = checkArtifactLinks(workspaceRoot);
  const findings = [...links.findings];

  for (const stale of links.stale) {
    findings.push(advisory({
      code: 'STALE_ARTIFACT',
      subject: `${stale.from} -> ${stale.to}`,
      why: `the recorded digest ${stale.expected} does not match the file digest ${stale.actual}`,
      fix: stale.fix,
      evidence: [`expected=${stale.expected}`, `actual=${stale.actual}`],
      recheck: 'assist doctor reports zero stale links',
    }));
  }
  for (const missing of links.missing) {
    findings.push(advisory({
      code: 'MISSING_ARTIFACT',
      subject: `${missing.from} -> ${missing.to}`,
      why: 'the link names a file that does not exist in this workspace',
      fix: missing.fix,
      recheck: 'assist doctor reports the file fresh or removes the link',
    }));
  }

  return {
    workspaceRoot,
    status: links.status,
    links: links.links,
    stale: links.stale,
    missing: links.missing,
    inventory,
    findings,
  };
}
