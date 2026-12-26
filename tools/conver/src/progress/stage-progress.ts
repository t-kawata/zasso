// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
// stage-progress.ts — the conver bridge to the shared workspacify-order pipeline cells.
//
// The header must not own a second presence probe or counter reader. This module builds
// the workspacify-order model with the same loaders its command uses, reads each package's
// cells through the shared `readPipelineCells`, and compacts them for one header row. A
// workspace that cannot be read yields no tokens, never a wrong bracket.
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  CRYSTALIZE_STATUS_FILE_NAME as SHARED_CRYSTALIZE_STATUS_FILE_NAME,
  README_FILE_NAME as SHARED_README_FILE_NAME,
  CRYSTAL_TOKEN_ABSENT as SHARED_CRYSTAL_TOKEN_ABSENT,
  CRYSTAL_TOKEN_COMPLETE as SHARED_CRYSTAL_TOKEN_COMPLETE,
  CRYSTAL_TOKEN_UNKNOWN as SHARED_CRYSTAL_TOKEN_UNKNOWN,
  formatCrystalToken as formatSharedCrystalToken,
  readCrystalToken as readSharedCrystalToken,
} from "../../.claude/scripts/workspacify-order/lib/crystal-token.mjs";

import {
  createCrystalCompletionCache,
  readCrystalDisplayToken as readSharedCrystalDisplayToken,
} from "../../.claude/scripts/workspacify-order/lib/crystal-completion.mjs";
import {
  readManifestPackages,
  readPipelineCells,
  readPipelineStageMarks,
} from "../../.claude/scripts/workspacify-order/lib/pipeline-cells.mjs";
import type { PipelineCell, PipelineStageMarks } from "../../.claude/scripts/workspacify-order/lib/pipeline-cells.mjs";
import {
  ALLOCATE_MANIFEST_FILE_NAME,
  TREE_MANIFEST_FILE_NAME,
  loadWorkspace,
} from "../../.claude/scripts/workspacify-order/lib/workspace.mjs";

/** The workspace root and the package paths conver renders. */
// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
export interface StageSource {
  readonly root: string;
  readonly packages: readonly { readonly path: string }[];
}

/** A field the package has not reached: distinct from a field that carries no count. */
const ABSENT_TOKEN = "-";
/** The suffix workspacify-order prints when a producer left the count unrecorded. */
const UNKNOWN_SUFFIX = "?";

/**
 * Compact one shared cell into its header token.
 *
 * The token is the first letter of the canonical label. A numeric count is appended; a
 * countless field stays a bare letter; an absent field is `-`; an unknown count is `<X>?`.
 */
export function formatStageToken(cell: PipelineCell): string {
  if (!cell.present) return ABSENT_TOKEN;
  const initial = cell.label.slice(0, 1);
  if (cell.unknownCount) return `${initial}${UNKNOWN_SUFFIX}`;
  return cell.count === null ? initial : `${initial}${cell.count}`;
}

/** Compact every cell of one package, preserving FIELD_SEQUENCE order. */
export function formatStageTokens(cells: readonly PipelineCell[]): string[] {
  return cells.map(formatStageToken);
}

/**
 * Forward only the first failure.
 *
 * The dashboard polls every few seconds; a workspace that cannot be read must not turn
 * one persistent condition into a line every poll.
 */
export function createOnceReporter(
  report: (message: string) => void,
): (message: string) => void {
  let reported = false;
  return (message: string): void => {
    if (reported) return;
    reported = true;
    report(message);
  };
}

/** The package artifacts the crystalize token reads. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export const CRYSTALIZE_STATUS_FILE_NAME = SHARED_CRYSTALIZE_STATUS_FILE_NAME;
export const README_FILE_NAME = SHARED_README_FILE_NAME;
export const CRYSTAL_TOKEN_ABSENT = SHARED_CRYSTAL_TOKEN_ABSENT;
export const CRYSTAL_TOKEN_COMPLETE = SHARED_CRYSTAL_TOKEN_COMPLETE;
export const CRYSTAL_TOKEN_UNKNOWN = SHARED_CRYSTAL_TOKEN_UNKNOWN;

/** The CRYSTALIZE-Status.json fields the token reads. */
// [::TICKET::] PX-477 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-477 --for-spec --no-implementation-order`.
export interface CrystalStatusDocument {
  readonly steps?: Readonly<Record<string, unknown>>;
  readonly completed_at?: unknown;
  readonly runs?: unknown;
}

/** Everything the pure token formatter needs; reading the files is the caller's job. */
// [::TICKET::] PX-477 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-477 --for-spec --no-implementation-order`.
export interface CrystalTokenInput {
  readonly hasReadme: boolean;
  readonly readmeText: string;
  readonly status: CrystalStatusDocument | null;
}

/**
 * Render the crystalize token.
 *
 * The formatter lives in workspacify-order/lib/crystal-token.mjs because the plan and
 * this header must answer with one function. Re-exporting the binding keeps every
 * existing caller and test on that implementation.
 */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export const formatCrystalToken = formatSharedCrystalToken;

/**
 * Read the crystalize token for one package directory.
 *
 * README.md decides whether the run produced a visible document; the status file proves
 * completion and carries the run count. The reader is the one the plan uses.
 */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export const readCrystalToken = readSharedCrystalToken;

/**
 * Read the ten shared compact stage tokens plus the conver-local crystal token
 * for every conver package.
 *
 * The workspacify-order model is built once per call with the same loaders its command
 * uses, so presence and counts have one source. A build failure is reported once by the
 * caller's reporter and yields no tokens; the caller's ticket phases still render.
 */
export function readStageTokens(
  workspace: StageSource,
  report: (message: string) => void = () => {},
): Map<string, string[]> {
  // A workspacify-first run polls this before either manifest exists. Absence is
  // the expected intermediate, not a read failure, so it must not reach the
  // once-reporter that exists for genuinely unreadable workspaces.
  // [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
  if (
    !existsSync(join(workspace.root, TREE_MANIFEST_FILE_NAME))
    || !existsSync(join(workspace.root, ALLOCATE_MANIFEST_FILE_NAME))
  ) {
    return new Map();
  }

  let marks: PipelineStageMarks;
  let packages: Array<{ id: string; path: string }>;
  try {
    const loaded = loadWorkspace(workspace.root);
    packages = readManifestPackages(loaded.treeManifest);
    marks = readPipelineStageMarks({ root: loaded.root, packages });
  } catch (error) {
    report(error instanceof Error ? error.message : String(error));
    return new Map();
  }

  try {
    const packageIdByPath = new Map(packages.map((pkg) => [pkg.path, pkg.id] as const));
    const tokensByPath = new Map<string, string[]>();
    const crystalCache = createCrystalCompletionCache();
    for (const packageEntry of workspace.packages) {
      const id = packageIdByPath.get(packageEntry.path);
      if (id === undefined) continue;
      const sharedTokens = formatStageTokens(readPipelineCells(marks, id));
      tokensByPath.set(packageEntry.path, [
        ...sharedTokens,
        readSharedCrystalDisplayToken(join(workspace.root, packageEntry.path), crystalCache),
      ]);
    }
    return tokensByPath;
  } catch (error) {
    report(error instanceof Error ? error.message : String(error));
    return new Map();
  }
}
