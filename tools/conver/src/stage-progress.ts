// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
// stage-progress.ts — the fingerprint a relative execution reports.
//
// A relative stage asks whether an attempt changed the workspace. Six stages
// answer with their recorded counter. workspacify and explain expose only a 0/1
// completion flag, so the published artifacts are hashed instead: the flag
// cannot tell a verification from a new generation, and the digest can.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { readStageExecutionCount } from "./stage-counters.js";
import { stageDefinition } from "./stage-plan.js";
import type { StageName } from "./stage-plan.js";

/** One execution target, addressed the way the stage counters already read it. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export interface StageProgressInput {
  readonly stage: StageName;
  readonly root: string;
  /** Path relative to the workspace root; "." for the root package. */
  readonly packagePath?: string;
  /** Absolute package directory. */
  readonly directory?: string;
  /** The directory the command runs in. */
  readonly cwd: string;
  readonly packageId: string | null;
}

// Published by /workspacify-tree and /workspacify-allocate at the workspace root.
const WORKSPACIFY_ARTIFACTS = [
  "WORKSPACIFY-TREE-MANIFEST.json",
  "WORKSPACIFY-ALLOCATE-MANIFEST.json",
  "WORKSPACIFY-ALLOCATE-EXTENSION.json",
] as const;

// Published by /explain-seed in the package directory.
const EXPLAIN_ARTIFACT = "EXPLAIN-RFC-SEED.md";

/**
 * Hash the named artifacts that exist.
 *
 * Absence is a fact, not an error: a fresh workspace has no artifact yet. A
 * read failure is a different fact and is reported as unreadable, because two
 * unreadable states must not look like a change.
 */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
function hashArtifacts(directory: string, names: readonly string[]): string {
  const present = names
    .filter((name) => existsSync(join(directory, name)))
    .sort();
  if (present.length === 0) return "absent";

  const hash = createHash("sha256");
  try {
    for (const name of present) {
      hash.update(name);
      hash.update("\0");
      hash.update(readFileSync(join(directory, name)));
      hash.update("\0");
    }
  } catch {
    return "unreadable";
  }
  return `sha256:${hash.digest("hex")}`;
}

/** The progress fingerprint of one stage execution target. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export function readStageProgress(input: StageProgressInput): string {
  if (input.stage === "workspacify") {
    return hashArtifacts(input.root, WORKSPACIFY_ARTIFACTS);
  }
  if (input.stage === "explain") {
    return hashArtifacts(input.cwd, [EXPLAIN_ARTIFACT]);
  }
  // Only a package-scoped counter needs a package directory. educe and smooth
  // read the workspace root and stay answerable without one.
  if (stageDefinition(input.stage).scope === "package" && input.directory === undefined) {
    return "unknown";
  }

  const count = readStageExecutionCount(input.stage, {
    root: input.root,
    ...(input.packagePath === undefined ? {} : { packagePath: input.packagePath }),
    directory: input.directory,
  });
  return count === null ? "null" : String(count);
}
