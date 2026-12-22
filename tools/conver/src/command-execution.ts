// command-execution.ts — shared single-entry execution for list mode.
//
// Recognized commands reuse the existing prompt composition, completion oracle,
// escalation tracker, scope guard and transport retry. Arbitrary prompts keep the
// shared non-interactive directives and terminate on a completed ACP turn.
import path from "node:path";
import { NON_INTERACTIVE_OVERRIDE } from "./command-history.js";
import { composePrompt } from "./command-history.js";
import { StageEscalationTracker, stageIdentity } from "./command-completion.js";
import type { CompletionTarget, CompletionVerdict, EscalationDecision } from "./command-completion.js";
import { captureCompletionSnapshot } from "./command-completion-oracles.js";
import { promptOverrideFor } from "./stage-engine.js";
import { stageForCommand } from "./stage-plan.js";
import { withSession, runCommand } from "./session.js";
import { runGuardedStageCommand } from "./stage-guard.js";
import { isRecoverableError, retryPolicy, retryWithBackoff } from "./runner.js";
import { classifyPrompt } from "./command-registry.js";
import type { CommandSpec } from "./command-registry.js";
import { DirectoryScopeError, inspectDirectoryScope } from "./directory-scope.js";
import type { DirectoryScopeIo } from "./directory-scope.js";
import {
  createListCompletionOracle,
} from "./list-completion-oracles.js";
import type { ListCompletionOracle } from "./list-completion-oracles.js";
import type { ListEntryPlan, ListPlan } from "./list-plan.js";
import type { CommandScopePolicy } from "./advisor/scope.js";
import type { WatcherConfig } from "./watcher.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface RegisteredPromptInput {
  readonly effectivePrompt: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface RegisteredPromptOptions {
  readonly escalationLevel?: number;
  readonly promptOverride?: string;
  readonly packageReference?: string;
  readonly isResume?: boolean;
}

/** Compose the exact prompt an existing pipeline command would send. */
export function buildRegisteredPrompt(
  spec: Pick<CommandSpec, "name" | "stage"> | null,
  entry: RegisteredPromptInput,
  levelOrOptions: number | RegisteredPromptOptions = 0,
): string {
  const options: RegisteredPromptOptions = typeof levelOrOptions === "number"
    ? { escalationLevel: levelOrOptions }
    : levelOrOptions;
  const escalationLevel = options.escalationLevel ?? 0;
  const stage = spec?.stage ?? (spec === null ? null : stageForCommand(spec.name));
  const override = options.promptOverride
    ?? (stage === null ? NON_INTERACTIVE_OVERRIDE : promptOverrideFor(stage));
  return composePrompt(
    entry.effectivePrompt,
    escalationLevel,
    override,
    options.packageReference,
    options.isResume ?? false,
  );
}

/** Validate every list entry's cwd against its command directory contract before sending anything. */
export function validateListPlanDirectories(
  plan: Pick<ListPlan, "entries">,
  io?: Partial<DirectoryScopeIo>,
): void {
  for (const entry of plan.entries) {
    const classification = classifyPrompt(entry.prompt);
    const spec = classification.kind === "registered"
      ? classification.spec
      : { name: "/arbitrary", directoryScope: "any" as const };
    inspectDirectoryScope(spec, entry.cwd, io);
  }
}

/** Route one completion verdict through the existing escalation tracker. */
export function decideRegisteredEscalation(
  tracker: StageEscalationTracker,
  identity: string,
  verdict: CompletionVerdict,
): EscalationDecision {
  return tracker.decide(identity, verdict);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListExecutionCli {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  idleTimeoutMs: number;
  verbose: boolean;
  watcherConfig?: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListEntryExecutionDeps {
  withSession?: typeof withSession;
  runCommand?: typeof runCommand;
  runGuardedStageCommand?: typeof runGuardedStageCommand;
  oracle?: ListCompletionOracle;
  escalationTracker?: StageEscalationTracker;
  now?: () => number;
  directoryIo?: Partial<DirectoryScopeIo>;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ExecuteListEntryInput {
  readonly entry: ListEntryPlan;
  readonly cli: ListExecutionCli;
  readonly watcherConfig?: WatcherConfig;
  readonly deps?: ListEntryExecutionDeps;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ExecuteListEntryOutcome {
  readonly outcome: "completed" | "failed";
  readonly elapsedMs: number;
  readonly attempts: number;
  readonly response?: string;
  readonly code?: string;
  readonly reason?: string;
  readonly remedy?: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function promptDirectories(prompt: string, cwd: string): readonly string[] {
  const firstLine = prompt.split("\n", 1)[0] ?? "";
  return firstLine.trim().split(/\s+/).slice(1)
    .filter((token) => !token.includes("="))
    .map((token) => path.resolve(cwd, token));
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function guardPolicyFor(spec: CommandSpec | null, cwd: string, workspaceRoot: string | null, prompt: string): CommandScopePolicy | undefined {
  if (spec === null) return undefined;
  if (spec.guardPolicy === "workspace-wide") {
    return {
      kind: "workspace-wide",
      workspaceRoot: workspaceRoot ?? cwd,
      allowCrossPackageTicketWrites: true,
    };
  }
  if (spec.guardPolicy === "multi-root") {
    const roots = [workspaceRoot ?? cwd, ...promptDirectories(prompt, cwd)];
    return {
      kind: "multi-root",
      workspaceRoots: [...new Set(roots.map((root) => path.resolve(root)))],
      allowCrossPackageTicketWrites: true,
    };
  }
  return undefined;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
interface CompletionVerdictInput {
  readonly oracle: ListCompletionOracle;
  readonly spec: CommandSpec | null;
  readonly input: ExecuteListEntryInput;
  readonly workspaceRoot: string | null;
  readonly before: ReturnType<typeof captureCompletionSnapshot>;
  readonly after: ReturnType<typeof captureCompletionSnapshot>;
  readonly response: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function verdictForCompletion(request: CompletionVerdictInput): CompletionVerdict {
  const { oracle, spec, input, workspaceRoot, before, after, response } = request;
  if (spec === null) {
    return { accepted: true, verified: true, code: "ARBITRARY_TURN_COMPLETE", reason: "ACP turn completed" };
  }
  return oracle.judge({
    spec: { name: spec.name, ...(spec.stage === undefined ? {} : { stage: spec.stage }) },
    cwd: input.entry.cwd,
    workspaceRoot,
    entry: { prompt: input.entry.prompt, effectivePrompt: input.entry.effectivePrompt },
    before,
    after,
    response,
  });
}

/** Execute one list entry sequentially; returns a terminal outcome instead of throwing. */
export async function executeListEntry(input: ExecuteListEntryInput): Promise<ExecuteListEntryOutcome> {
  const startedAt = (input.deps?.now ?? Date.now)();
  const classification = classifyPrompt(input.entry.prompt);
  const spec = classification.kind === "registered" ? classification.spec : null;
  const identity = spec === null
    ? `list:${input.entry.index}:arbitrary`
    : stageIdentity(spec.stage ?? "make", `list:${input.entry.index}`, 1);
  let attempts = 0;
  let workspaceRoot: string | null = null;
  try {
    const inspection = inspectDirectoryScope(
      spec ?? { name: "/arbitrary", directoryScope: "any" },
      input.entry.cwd,
      input.deps?.directoryIo,
    );
    workspaceRoot = inspection.workspaceRoot;
    const oracle = input.deps?.oracle ?? createListCompletionOracle();
    const tracker = input.deps?.escalationTracker ?? new StageEscalationTracker();
    const scopePolicy = guardPolicyFor(spec, input.entry.cwd, workspaceRoot, input.entry.prompt);
    const sessionConfig = { apiKey: input.cli.apiKey, model: input.cli.model, baseUrl: input.cli.baseUrl };
    const stage = spec?.stage ?? (spec === null ? null : stageForCommand(spec.name));
    const baseOverride = spec === null || stage === null
      ? NON_INTERACTIVE_OVERRIDE
      : promptOverrideFor(stage);
    const guarded = input.deps?.runGuardedStageCommand ?? runGuardedStageCommand;
    const sessionFactory = input.deps?.withSession ?? withSession;
    const commandRunner = input.deps?.runCommand ?? runCommand;
    const target: CompletionTarget = {
      root: workspaceRoot ?? input.entry.cwd,
      directory: input.entry.cwd,
      cwd: input.entry.cwd,
      packageId: null,
      round: 1,
    };
    let escalationLevel = 0;
    let lastResponse = "";
    for (;;) {
      attempts += 1;
      const before = captureCompletionSnapshot(target);
      const executeWithRetry = async (effectiveOverride: string): Promise<string> => {
        let responseText = "";
        let attempt = 0;
        await retryWithBackoff(
          async () => {
            attempt += 1;
            return sessionFactory(
              input.entry.cwd,
              sessionConfig,
              async (session) => {
                responseText = await commandRunner(session, input.entry.effectivePrompt, {
                  timeoutMs: input.cli.timeoutMs,
                  idleTimeoutMs: input.cli.idleTimeoutMs,
                  verbose: input.cli.verbose,
                  model: input.cli.model,
                  ...(input.watcherConfig === undefined ? {} : { watcherConfig: input.watcherConfig }),
                  escalationLevel,
                  isResume: escalationLevel > 0 || attempt > 1 || attempts > 1,
                  ...(effectiveOverride === "" ? {} : { promptOverride: effectiveOverride }),
                });
              },
              { command: input.entry.effectivePrompt },
            );
          },
          {
            maxAttempts: retryPolicy.maxAttempts,
            baseDelayMs: retryPolicy.baseDelayMs,
            maxDelayMs: retryPolicy.maxDelayMs,
            jitterMs: retryPolicy.jitterMs,
            isRetryable: isRecoverableError,
          },
        );
        return responseText;
      };
      const response = await guarded({
        cwd: input.entry.cwd,
        command: input.entry.effectivePrompt,
        ...(baseOverride === undefined || baseOverride === "" ? {} : { promptOverride: baseOverride }),
        ...(scopePolicy === undefined ? {} : { scopePolicy }),
        nowMs: Date.now,
        execute: executeWithRetry,
      });
      lastResponse = typeof response === "string" ? response : "";
      const after = captureCompletionSnapshot(target);
      const verdict = verdictForCompletion({
        oracle,
        spec,
        input,
        workspaceRoot,
        before,
        after,
        response: lastResponse,
      });
      const decision = decideRegisteredEscalation(tracker, identity, verdict);
      if (decision.kind === "accepted") {
        return {
          outcome: "completed",
          elapsedMs: (input.deps?.now ?? Date.now)() - startedAt,
          attempts,
          response: lastResponse,
        };
      }
      if (decision.kind === "stop") {
        return {
          outcome: "failed",
          elapsedMs: (input.deps?.now ?? Date.now)() - startedAt,
          attempts,
          response: lastResponse,
          code: "ESCALATION_EXHAUSTED",
          reason: verdict.reason,
          remedy: `inspect ${input.entry.effectivePrompt} result; repair input; rerun command`,
        };
      }
      escalationLevel = decision.escalationLevel;
    }
  } catch (error) {
    const elapsedMs = (input.deps?.now ?? Date.now)() - startedAt;
    if (error instanceof DirectoryScopeError) {
      return {
        outcome: "failed",
        elapsedMs,
        attempts,
        code: error.code,
        reason: error.message,
        remedy: "fix the list entry cwd to match the command directory scope",
      };
    }
    const code = error !== null && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "LIST_ENTRY_FAILED")
      : "LIST_ENTRY_FAILED";
    const reason = error instanceof Error ? error.message : String(error);
    return { outcome: "failed", elapsedMs, attempts, code, reason };
  }
}
