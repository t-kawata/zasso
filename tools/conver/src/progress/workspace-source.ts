// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
// workspace-source.ts — the workspace model the progress header shows per poll.
//
// A workspacify-first run starts where readInitialWorkspaceForPlan answers with no
// packages. The header still has to fill during the run, so this reader re-reads
// the workspace on every poll: the ordered stage-plan model is the authority, the
// tree manifest is the earlier display model, and an unreadable poll keeps the
// model the previous poll used.
import { readInitialWorkspaceForPlan, readProgressWorkspace } from "../workspace.js";
import type { WorkspaceModel } from "../workspace.js";
import type { StagePlan } from "../stage-plan.js";

/** The two reads the progress reader performs, injected by tests. */
// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
export interface ProgressWorkspaceReads {
  readOrdered(root: string, plan: StagePlan): WorkspaceModel;
  readTree(root: string): WorkspaceModel | null;
}

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
const nodeReads: ProgressWorkspaceReads = {
  readOrdered: (root, plan) => readInitialWorkspaceForPlan(root, plan),
  readTree: (root) => readProgressWorkspace(root),
};

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
function readOrderedOrNull(
  reads: ProgressWorkspaceReads,
  root: string,
  plan: StagePlan,
): WorkspaceModel | null {
  try {
    return reads.readOrdered(root, plan);
  } catch {
    // The workspace gate has not accepted the intermediate state yet; the tree
    // model or the previous poll is the best view available.
    return null;
  }
}

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
function readTreeOrNull(reads: ProgressWorkspaceReads, root: string): WorkspaceModel | null {
  try {
    return reads.readTree(root);
  } catch {
    return null;
  }
}

/**
 * Create the per-poll workspace reader for the progress header.
 *
 * A run whose initial model already carries packages never changes membership, so
 * it answers that model forever. Otherwise the reader settles on the ordered model
 * as soon as one appears and stops reading both sources.
 */
// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
export function createProgressWorkspaceReader(
  initial: WorkspaceModel,
  plan: StagePlan,
  reads: ProgressWorkspaceReads = nodeReads,
): () => WorkspaceModel {
  if (initial.packages.length > 0) {
    return () => initial;
  }

  let settled: WorkspaceModel | null = null;
  let latest = initial;
  return (): WorkspaceModel => {
    if (settled !== null) return settled;

    const ordered = readOrderedOrNull(reads, initial.root, plan);
    if (ordered !== null && ordered.packages.length > 0) {
      settled = ordered;
      latest = ordered;
      return settled;
    }

    const tree = readTreeOrNull(reads, initial.root);
    if (tree !== null) latest = tree;
    return latest;
  };
}
