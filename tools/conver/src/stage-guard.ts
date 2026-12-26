// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// stage-guard.ts — the same protected-state guard for stage-mode commands.
//
// The stage engine runs crystalize, drill and the pickup command outside the
// ticket loop, so they need the same snapshot, restore and one directive re-run
// that the ticket commands receive. A second violation is a REPAIRABLE stage
// error: the existing stage repair loop owns escalation and finally isolation.
import { createCommandScope } from "./advisor/scope.js";
import type { CommandScopePolicy } from "./advisor/scope.js";
import { workspaceOutputPathsFor } from "./advisor/workspace-outputs.js";
import {
  repairInvalidProtectedTickets,
  restoreBackupRoot,
  snapshotWorkspace,
  verifyWorkspace,
} from "./advisor/diff.js";
import { buildDiagnostic } from "./error.js";
import { buildProtectedStateDirective, MAX_DIRECTIVE_RETRIES } from "./runner.js";
import { drainScopeJournal } from "./session.js";
import { StageEngineError } from "./stage-engine.js";

// [::TICKET::] PX-512, PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-531)' --for-spec --no-implementation-order`.
export interface StageGuardInput {
  readonly cwd: string;
  readonly command: string;
  readonly promptOverride?: string;
  readonly repairDirective?: string;
  readonly nowMs: () => number;
  /** Additive list-mode write policy; absent keeps the existing package scope. */
  readonly scopePolicy?: CommandScopePolicy;
  /** One execution with the effective prompt override, returning the response. */
  readonly execute: (effectiveOverride: string) => Promise<string>;
}

/** Join the non-empty override fragments in their fixed order. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function composeOverride(...fragments: Array<string | undefined>): string {
  return fragments
    .filter((fragment): fragment is string => fragment !== undefined && fragment !== "")
    .join("\n\n");
}

// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
export async function runGuardedStageCommand(input: StageGuardInput): Promise<string> {
  const scope = createCommandScope(input.cwd, input.command, input.scopePolicy);
  const root = scope.workspaceRoot ?? input.cwd;
  const backupRoot = restoreBackupRoot(root, input.nowMs());
  const contractPaths = new Set(workspaceOutputPathsFor(input.command));
  for (const repair of repairInvalidProtectedTickets(root, scope, { backupRoot })) {
    const backup = repair.backup === null ? "" : ` (backup: ${repair.backup})`;
    process.stderr.write(
      `[tickets-io] repaired invalid ${repair.path} from ${repair.source}${backup}\n`,
    );
  }
  const baseOverride = composeOverride(input.promptOverride, input.repairDirective);
  let previousProtectedPaths: readonly string[] = [];

  for (let guardAttempt = 0; guardAttempt <= MAX_DIRECTIVE_RETRIES; guardAttempt += 1) {
    const snapshot = snapshotWorkspace(root, scope);
    const effectiveOverride = guardAttempt === 0
      ? baseOverride
      : composeOverride(
          baseOverride,
          buildProtectedStateDirective(previousProtectedPaths, input.command),
        );
    let failure: unknown;
    let responseText = "";
    try {
      responseText = await input.execute(effectiveOverride);
    } catch (error) {
      failure = error;
    }
    const decisions = drainScopeJournal();
    const journalPaths = decisions
      .filter((decision) => decision.verdict === "allow" && decision.path !== null)
      .map((decision) => decision.path as string);
    const diff = verifyWorkspace(snapshot, root, scope, {
      command: input.command,
      backupRoot,
      journalPaths,
    });
    for (const accepted of diff.acceptedProtectedChanges ?? []) {
      process.stdout.write(
        `[guard] accepted phase-order-only protected change path=${accepted.path} ` +
          `backup=${accepted.backup ?? "-"} digest=${accepted.digestBefore ?? "-"}->${accepted.digestAfter}\n`,
      );
    }
    const protectedPaths = diff.violations
      .filter((violation) => violation.reason === "PROTECTED_STATE" || contractPaths.has(violation.path))
      .map((violation) => violation.path);
    if (protectedPaths.length === 0) {
      if (failure !== undefined) throw failure;
      return responseText;
    }
    previousProtectedPaths = protectedPaths;
    if (guardAttempt < MAX_DIRECTIVE_RETRIES) continue;
    throw new StageEngineError(
      "STAGE_COMMAND_REFUSED",
      `protected state was modified during ${input.command} and restored: ${protectedPaths.join(", ")}`,
      undefined,
      buildDiagnostic({
        code: "SCOPE_VIOLATION",
        problem: `protected state was modified during ${input.command} and restored: ${protectedPaths.join(", ")}`,
        cause: "agent wrote orchestration state this command does not own",
        why: "direct edit bypasses documented writer and breaks artifact chain",
        remedy: `use the documented writer for ${input.command}; do not edit .conver/**, Tickets.json or .conver-history.jsonl`,
        recheck: "command completes with every protected path byte-identical",
      }),
      "REPAIRABLE",
    );
  }
  return "";
}
