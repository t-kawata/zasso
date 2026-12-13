// Review brief = changed files, test obligations, and risk hotspots. Read-only.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { advisory } from './finding.mjs';

/** Read the changed file list from git, or an empty list outside a repository. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function changedFiles(workspaceRoot) {
  try {
    return execFileSync('git', ['diff', '--name-only', 'HEAD'], {
      cwd: workspaceRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

/** Build a review brief model. */
export function buildReviewBrief({ workspaceRoot }) {
  const changed = changedFiles(workspaceRoot);
  const testFiles = [];
  const riskHotspots = [];
  for (const file of changed) {
    if (/(^|\/)(test|tests)\//.test(file) || /\.test\.(js|cjs|mjs)$/.test(file)) {
      const path = join(workspaceRoot, file);
      if (existsSync(path)) {
        const text = readFileSync(path, 'utf8');
        testFiles.push({
          file,
          verifies: (text.match(/@verifies/g) ?? []).length,
          assertions: (text.match(/assert\./g) ?? []).length,
        });
      }
    }
    if (/(^|\/)(auth|security|payment|migration)/i.test(file)) riskHotspots.push(file);
  }
  return {
    changedFiles: changed,
    testFiles,
    riskHotspots,
    findings: changed.length === 0
      ? [advisory({
        code: 'REVIEW_NO_DIFF',
        subject: 'git diff HEAD',
        why: 'the workspace is not a git repository or has no tracked diff',
        fix: 'run from the repository root or pass a workspace with a diff',
        recheck: 'assist review-brief lists at least one changed file',
      })]
      : [],
  };
}
