// analyzers/review.ts — diff-aware review of changed files.
//
// Review never modifies git state. Without diff flags it reads the working
// tree change list from the index; with --diff/--staged/--unstaged it runs
// read-only git diff commands and attributes changed files to packages.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { SOURCE_EXTENSIONS, isStubMarkerLine } from "../language.js";
import { isPathInScope, packageForPath } from "../scope-closure.js";
import type { AnalyzerContext, Finding } from "../types.js";

const MAX_REVIEW_FILES = 40;
const MAX_SECRETS_PER_FILE = 5;
const INCOMPLETE_MARKER = /(?:TO[D]O|FIX[M]E|HA[C]K|XX[X]|todo!\(|unimplemented!\()/;
const SECRET_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = Object.freeze([
  ["token", /\bsk-[A-Za-z0-9_-]{8,}\b/],
  ["github-token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{8,}\b/],
  ["aws-key", /\bAKIA[0-9A-Z]{12,}\b/],
  ["bearer", /\bBearer\s+[A-Za-z0-9._-]{8,}\b/i],
  ["credential", /\b(?:api[_-]?key|token|secret)\s*[:=]\s*[^\s,;]+/i],
]);
const CONTRACT_ID_RE = /\bC\d{3}\b/g;
const TICKET_KEY_RE = /\bP(?:X|\d+)-\d+\b/g;

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
interface ChangedEntry {
  readonly path: string;
  readonly status: string;
  readonly oldPath?: string;
}

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
interface DiffCollection {
  readonly entries: ChangedEntry[];
  readonly command: string;
  readonly error?: string;
}

/** One finding with the common shape. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle: "review",
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** The marker text on one line, or null. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function incompleteMarkerIn(line: string): string | null {
  const match = line.match(INCOMPLETE_MARKER);
  if (match !== null) return match[0];
  return isStubMarkerLine(line) ? "[::STUB::]" : null;
}

/** Parse `git diff --name-status` output into changed entries. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function parseNameStatus(stdout: string): ChangedEntry[] {
  const entries: ChangedEntry[] = [];
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    const parts = line.split("\t");
    const status = parts[0] ?? "";
    if (status.startsWith("R") || status.startsWith("C")) {
      const oldPath = parts[1];
      const newPath = parts[2];
      if (newPath !== undefined && newPath !== "") {
        entries.push({ path: newPath, status, ...(oldPath === undefined ? {} : { oldPath }) });
      }
      continue;
    }
    const filePath = parts[1];
    if (filePath !== undefined && filePath !== "") entries.push({ path: filePath, status });
  }
  return entries;
}

/** Collect changed files using the requested diff mode or working-tree status. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function collectChangedEntries(context: AnalyzerContext): DiffCollection {
  const diff = context.request.diff;
  if (diff === undefined) {
    return {
      entries: context.index.git.changedFiles.map((relative) => ({ path: relative, status: "M" })),
      command: "git status --porcelain -z --untracked-files=all",
    };
  }
  const args = ["diff", "--name-status", "--find-renames", "--relative"];
  if (diff.staged === true) args.push("--cached");
  if (diff.base !== undefined) args.push(diff.base);
  const command = `git ${args.join(" ")}`;
  try {
    const stdout = execFileSync("git", args, {
      cwd: context.index.root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
    return { entries: parseNameStatus(stdout), command };
  } catch (error) {
    const detail =
      error !== null && typeof error === "object" && "stderr" in error
        ? String((error as { stderr?: unknown }).stderr ?? "")
        : "";
    return {
      entries: [],
      command,
      error: (detail.trim() || (error instanceof Error ? error.message : String(error))).slice(0, 300),
    };
  }
}

/** Review the changed files in scope for incomplete markers, provenance and secrets. */
export function analyzeReview(context: AnalyzerContext): Finding[] {
  const collection = collectChangedEntries(context);
  if (collection.error !== undefined) {
    return [
      createFinding(
        "review-diff-unavailable",
        "warn",
        `git diff could not be read (${collection.command}): ${collection.error}; changed files are not determinable`,
        {
          evidence: [{ source: "git", pointer: collection.command, command: collection.command }],
          obligations: ["Verify the diff base and git repository state before reviewing"],
        },
      ),
    ];
  }
  const changed = collection.entries.filter((entry) =>
    isPathInScope(context.index, context.request.scope, entry.path),
  );
  if (changed.length === 0) {
    return [
      createFinding("review-clean", "info", "no changed files are in the selected scope", {
        evidence: [{ source: "git", pointer: collection.command, command: collection.command }],
      }),
    ];
  }
  const findings: Finding[] = [];
  const testFiles: string[] = [];
  for (const entry of changed.slice(0, MAX_REVIEW_FILES)) {
    const relative = entry.path;
    const file = path.join(context.index.root, relative);
    if (entry.oldPath !== undefined) {
      findings.push(
        createFinding(
          `review-rename-${relative}`,
          "info",
          `${relative} was renamed from ${entry.oldPath} (status=${entry.status})`,
          { evidence: [{ source: relative, pointer: "1", command: collection.command }] },
        ),
      );
    }
    if (!existsSync(file)) {
      findings.push(
        createFinding(
          `review-missing-${relative}`,
          "info",
          `${relative} is listed as changed (status=${entry.status}) but is not readable on disk`,
          { evidence: [{ source: relative, pointer: "1", command: collection.command }] },
        ),
      );
      continue;
    }
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const packageOwner = packageForPath(context.index, file);
    const packageLabel = packageOwner?.name ?? "workspace";
    if (/(^|\/)(test|tests)\/|\.(test|spec)\.|_test\./i.test(relative)) testFiles.push(relative);
    const lines = text.split("\n");
    if (SOURCE_EXTENSIONS.has(path.extname(relative).toLowerCase())) {
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        const pattern = incompleteMarkerIn(line);
        if (pattern !== null) {
          findings.push(
            createFinding(
              `review-${relative}-${index + 1}`,
              "warn",
              `${relative}:${index + 1} [${packageLabel}] contains ${pattern}`,
              {
                evidence: [{ source: relative, pointer: String(index + 1), excerpt: line.trim() }],
                obligations: ["Resolve the incomplete implementation or add a [::STUB::] marker"],
              },
            ),
          );
          break;
        }
      }
    }
    for (const [name, pattern] of SECRET_PATTERNS) {
      let matches = 0;
      for (let index = 0; index < lines.length && matches < MAX_SECRETS_PER_FILE; index += 1) {
        const line = lines[index] ?? "";
        if (!pattern.test(line)) continue;
        matches += 1;
        findings.push(
          createFinding(
            `review-secret-${relative}-${index + 1}`,
            "warn",
            `${relative}:${index + 1} [${packageLabel}] contains a secret-shaped ${name}; value is redacted in output`,
            {
              evidence: [{ source: relative, pointer: String(index + 1), excerpt: line.trim() }],
              obligations: ["Remove credentials from source and rotate if committed"],
            },
          ),
        );
      }
    }
    if (SOURCE_EXTENSIONS.has(path.extname(relative).toLowerCase())) {
      if (!text.includes("[::TICKET::]") && !text.includes("[::AMBIGUOUS::]")) {
        findings.push(
          createFinding(
            `review-provenance-${relative}`,
            "warn",
            `${relative} [${packageLabel}] has no [::TICKET::] provenance annotation`,
            {
              evidence: [{ source: relative, pointer: "1" }],
              obligations: ["Annotate the changed source file with its ticket key"],
            },
          ),
        );
      }
    }
    const contractIds = [...new Set(text.match(CONTRACT_ID_RE) ?? [])];
    const ticketKeys = [...new Set(text.match(TICKET_KEY_RE) ?? [])];
    if (contractIds.length > 0 || ticketKeys.length > 0) {
      findings.push(
        createFinding(
          `review-references-${relative}`,
          "info",
          `${relative} [${packageLabel}] mentions contracts=${contractIds.join(",") || "-"} tickets=${ticketKeys.join(",") || "-"}`,
          { evidence: [{ source: relative, pointer: "1" }] },
        ),
      );
    }
  }
  if (testFiles.length > 0) {
    findings.push(
      createFinding(
        "review-tests",
        "info",
        `${testFiles.length} changed test file(s): ${testFiles.slice(0, 10).join(", ")}`,
        {
          evidence: testFiles.slice(0, 10).map((file) => ({ source: file, pointer: "1", command: collection.command })),
        },
      ),
    );
  }
  if (changed.length > MAX_REVIEW_FILES) {
    findings.push(
      createFinding(
        "review-truncated",
        "warn",
        `${changed.length - MAX_REVIEW_FILES} changed file(s) were not reviewed`,
        {
          evidence: [{ source: "git", pointer: collection.command, command: collection.command }],
          obligations: ["Narrow --scope for an exhaustive review"],
        },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding(
        "review-changed",
        "info",
        `${changed.length} changed file(s) have no incomplete markers, provenance gaps or secret-shaped strings`,
        { evidence: [{ source: "git", pointer: collection.command, command: collection.command }] },
      ),
    );
  }
  return findings;
}
