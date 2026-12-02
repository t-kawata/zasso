// harness-drift.ts — detect changes to the workspace's own .claude harness.
//
// The harness is an installed copy of conver. A run that edits it has changed
// its own measuring instrument; the change must be captured as a conver update
// candidate before an install overwrites it. This reader is intentionally small
// and read-only, and it never decides whether a change is legitimate.
import { execFileSync } from "node:child_process";

/** One drift reading: whether .claude changed and which paths changed. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export interface HarnessDrift {
  readonly changed: boolean;
  readonly paths: readonly string[];
}

/** The git seam and the harness directory a drift reading covers. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export interface HarnessDriftInput {
  readonly root: string;
  readonly claudeDir?: string;
  readonly runGit?: (args: string[]) => string;
}

const DEFAULT_CLAUDE_DIR = ".claude";
const GIT_STATUS_ARGUMENTS = ["status", "--porcelain"] as const;
const RENAME_SEPARATOR = " -> ";

/** The destination path of one porcelain line, or null for a blank line. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function parsePorcelainLine(line: string): string | null {
  const trimmed = line.trimEnd();
  if (trimmed.length <= 3) return null;
  const payload = trimmed.slice(3);
  const path = payload.includes(RENAME_SEPARATOR)
    ? payload.slice(payload.lastIndexOf(RENAME_SEPARATOR) + RENAME_SEPARATOR.length)
    : payload;
  return path.length > 0 ? path : null;
}

/** Read the .claude drift of one workspace. A git failure is no drift. */
export function detectHarnessDrift(input: HarnessDriftInput): HarnessDrift {
  const claudeDir = input.claudeDir ?? DEFAULT_CLAUDE_DIR;
  const runGit = input.runGit
    ?? ((args: string[]) => execFileSync("git", ["-C", input.root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }));

  let output: string;
  try {
    output = runGit([...GIT_STATUS_ARGUMENTS, "--", claudeDir]);
  } catch {
    return { changed: false, paths: [] };
  }

  const paths = output
    .split("\n")
    .map(parsePorcelainLine)
    .filter((path): path is string => path !== null);

  return { changed: paths.length > 0, paths };
}
