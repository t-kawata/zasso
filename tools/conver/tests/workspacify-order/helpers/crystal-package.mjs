// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * Crystal package fixtures shared by display parity tests.
 *
 * A full package needs the same endpoint, freshness and raw proof conver reads;
 * the helper writes those documents together so a display test cannot fake a
 * diamond with a README/status pair alone.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { computeCrystalInputDigests } from '../../../.claude/scripts/workspacify-order/lib/crystal-freshness.mjs';
import { computeCanonicalTicketSetDigest } from '../../../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs';

export const DEFAULT_COMPLETED_AT = '2026-12-02T00:00:00.000Z';
const REVIEWED_AT = '2026-12-02T00:00:00.000Z';

export function writeCrystalPackage(directory, options = {}) {
  const {
    readme = '# Package\n',
    writeReadme = true,
    writeStatus = true,
    writeTickets = true,
    writeBoundary = true,
    ticketStatus = 'reviewed',
    runs = 1,
    completedAt = DEFAULT_COMPLETED_AT,
    statusExtras = {},
    inputDigests = true,
    staleAfterDigest = false,
    boundaryStateExtras = {},
  } = options;
  mkdirSync(directory, { recursive: true });
  if (writeReadme) writeFileSync(join(directory, 'README.md'), readme);
  if (!writeStatus && !writeTickets && !writeBoundary) return;
  const tickets = {
    phases: [{
      id: -1,
      name: 'PX',
      tickets: [{
        id: 1,
        phaseId: -1,
        status: ticketStatus,
        title: 'ticket-1',
      }],
    }],
  };
  if (writeTickets) {
    writeFileSync(join(directory, 'Tickets.json'), JSON.stringify(tickets, null, 2) + '\n');
  }
  if (writeBoundary) {
    const boundary = {
      version: 1,
      packageId: 'pkg-fixture',
      lastReviewedTicketKey: 'PX-1',
      lastReviewedAt: REVIEWED_AT,
      reviewedSinceResolve: 0,
      ticketSetDigest: computeCanonicalTicketSetDigest(tickets),
      consolidate: {
        status: 'COMPLETE',
        startedAt: '2026-12-02T00:00:01.000Z',
        finishedAt: '2026-12-02T00:00:02.000Z',
        addedTicketKeys: [],
      },
      find: {
        status: 'COMPLETE',
        startedAt: '2026-12-02T00:00:03.000Z',
        finishedAt: '2026-12-02T00:00:04.000Z',
        addedTicketKeys: [],
      },
      completionSource: 'boundary',
      adoptedAt: null,
      ...boundaryStateExtras,
    };
    writeFileSync(join(directory, '.conver-boundary.json'), JSON.stringify(boundary, null, 2) + '\n');
  }
  if (writeStatus) {
    for (const [name, content] of [
      ['RFC.md', '# RFC\n'],
      ['RFC-GRAPH.json', '{}\n'],
      ['RFC-Dirs-Tree.json', '{}\n'],
    ]) {
      writeFileSync(join(directory, name), content);
    }
    const status = {
      steps: { 0: 'done', 1: 'done', 2: 'done', 3: 'done' },
      completed_at: completedAt,
      runs,
      ...statusExtras,
    };
    if (inputDigests) {
      status.input_digests = computeCrystalInputDigests({
        packageDirectory: directory,
        status,
      });
      if (staleAfterDigest) {
        writeFileSync(join(directory, 'RFC.md'), '# RFC changed after completion\n');
      }
    }
    writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify(status, null, 2) + '\n');
  }
}
