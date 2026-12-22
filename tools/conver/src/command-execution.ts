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
import {
  defaultAssertAcceptance,
  defaultAssertArtifact,
  defaultAssertPrecondition,
  promptOverrideFor,
  runSharedStageAttempt,
} from "./stage-engine.js";
import type { StageCommandRunner } from "./stage-engine.js";
import { stageForCommand } from "./stage-plan.js";
import { withSession, runCommand } from "./session.js";
import { runGuardedStageCommand } from "./stage-guard.js";
import { isRecoverableError, retryPolicy, retryWithBackoff } from "./runner.js";
import { classifyPrompt } from "./command-registry.js";
import type { CommandSpec } from "./command-registry.js";
import { EMPTY_FAMILY_INDEX } from "./package-relationship.js";
import { defaultCompletionOracle } from "./command-completion-oracles.js";
import type { CommandCompletionOracle } from "./command-completion-oracles.js";
import { readProgressWorkspace, readWorkspace } from "./workspace.js";
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";
import { DirectoryScopeError, inspectDirectoryScope, resolvePromptArguments } from "./directory-scope.js";
import type { DirectoryScopeIo } from "./directory-scope.js";
import {
  captureListEvidence,
  createListCompletionOracle,
} from "./list-completion-oracles.js";
import type { ListCompletionIo, ListCompletionOracle } from "./list-completion-oracles.js";
import type { ListEntryPlan, ListPlan } from "./list-plan.js";
import type { CommandScopePolicy } from "./advisor/scope.js";
import type { WatcherConfig } from "./watcher.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface RegisteredPromptInput {
  readonly effectivePrompt: string;
}

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
export interface RegisteredPromptOptions {
  readonly escalationLevel?: number;
  readonly promptOverride?: string;
  readonly packageReference?: string;
  readonly isResume?: boolean;
  readonly contextMessages?: readonly string[];
}

/** Background-only framing for list-supplied messages appended to a command prompt. */
export const LIST_CONTEXT_DIRECTIVE =
  "BACKGROUND CONTEXT ONLY: appended lines are non-authoritative context; do not derive design changes from them.";

/** Append background-only context framing when a list entry carries messages. */
export function withListContextDirective(
  baseOverride: string | undefined,
  contextMessages: readonly string[] | undefined,
): string | undefined {
  if (contextMessages === undefined || contextMessages.length === 0) return baseOverride;
  if (baseOverride === undefined || baseOverride === "") return LIST_CONTEXT_DIRECTIVE;
  return `${baseOverride}\n\n${LIST_CONTEXT_DIRECTIVE}`;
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
  const baseOverride = options.promptOverride
    ?? (stage === null ? NON_INTERACTIVE_OVERRIDE : promptOverrideFor(stage));
  const override = withListContextDirective(baseOverride, options.contextMessages);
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

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
export interface ListEntryExecutionDeps {
  withSession?: typeof withSession;
  runCommand?: typeof runCommand;
  runGuardedStageCommand?: typeof runGuardedStageCommand;
  oracle?: ListCompletionOracle;
  escalationTracker?: StageEscalationTracker;
  now?: () => number;
  directoryIo?: Partial<DirectoryScopeIo>;
  completionIo?: Partial<ListCompletionIo>;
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

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
function promptDirectories(prompt: string, cwd: string): readonly string[] {
  return resolvePromptArguments(prompt, cwd);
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

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
interface CompletionVerdictInput {
  readonly oracle: ListCompletionOracle;
  readonly spec: CommandSpec | null;
  readonly input: ExecuteListEntryInput;
  readonly workspaceRoot: string | null;
  readonly before: ReturnType<typeof captureCompletionSnapshot>;
  readonly after: ReturnType<typeof captureCompletionSnapshot>;
  readonly response: string;
  readonly evidenceBefore: ReturnType<typeof captureListEvidence>;
  readonly evidenceAfter: ReturnType<typeof captureListEvidence>;
  readonly startedAtMs: number;
}

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
function verdictForCompletion(request: CompletionVerdictInput): CompletionVerdict {
  const { oracle, spec, input, workspaceRoot, before, after, response, evidenceBefore, evidenceAfter, startedAtMs } = request;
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
    evidenceBefore,
    evidenceAfter,
    startedAtMs,
  });
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
interface ListStageContext {
  readonly workspace: WorkspaceModel;
  readonly pkg: WorkspacePackage | null;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function createListStageContext(
  cwd: string,
  workspaceRoot: string | null,
  packageId: string | null,
): ListStageContext {
  const root = path.resolve(workspaceRoot ?? cwd);
  const empty: WorkspaceModel = {
    root,
    name: path.basename(root),
    packages: [],
    familyIndex: EMPTY_FAMILY_INDEX,
  };
  let workspace = empty;
  if (workspaceRoot !== null) {
    try {
      workspace = readWorkspace(root);
    } catch {
      workspace = readProgressWorkspace(root) ?? empty;
    }
  }
  if (packageId === null) return { workspace, pkg: null };
  const existing = workspace.packages.find((candidate) => candidate.id === packageId) ?? null;
  if (existing !== null) return { workspace, pkg: existing };
  const pkg: WorkspacePackage = {
    id: packageId,
    name: path.basename(path.resolve(cwd)),
    path: path.relative(root, path.resolve(cwd)) || ".",
    directory: path.resolve(cwd),
    ticketsPath: path.join(path.resolve(cwd), "Tickets.json"),
  };
  return { workspace: { ...workspace, packages: [...workspace.packages, pkg] }, pkg };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function createListStageOracle(
  commandName: string,
  input: ExecuteListEntryInput,
  workspaceRoot: string | null,
  evidenceBefore: ReturnType<typeof captureListEvidence>,
): CommandCompletionOracle {
  const listOracle = createListCompletionOracle(
    input.deps?.completionIo === undefined ? {} : { io: input.deps.completionIo },
  );
  const fallback = defaultCompletionOracle;
  return {
// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
    judge(request) {
      if (commandName === "/workspacify-tree" || commandName === "/workspacify-allocate") {
        const evidenceAfter = captureListEvidence({
          cwd: input.entry.cwd,
          workspaceRoot,
          specName: commandName,
          prompt: input.entry.prompt,
        }, input.deps?.completionIo);
        return listOracle.judge({
          spec: { name: commandName, stage: "workspacify" },
          cwd: input.entry.cwd,
          workspaceRoot,
          entry: { prompt: input.entry.prompt, effectivePrompt: input.entry.effectivePrompt },
          before: request.before,
          after: request.after,
          response: "",
          evidenceBefore,
          evidenceAfter,
        });
      }
      return fallback.judge(request);
    },
    capabilityOf: (command, target) => fallback.capabilityOf(command, target),
    listCapabilities: (target) => fallback.listCapabilities(target),
  };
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
    const rawOverride = spec === null || stage === null
      ? NON_INTERACTIVE_OVERRIDE
      : promptOverrideFor(stage);
    const baseOverride = withListContextDirective(rawOverride, input.entry.messages);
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
    const evidenceTarget = {
      cwd: input.entry.cwd,
      workspaceRoot,
      specName: spec?.name ?? "",
      prompt: input.entry.prompt,
    };
    if (spec !== null && spec.stage !== undefined) {
      const stageContext = createListStageContext(input.entry.cwd, workspaceRoot, inspection.packageId);
      const evidenceBefore = captureListEvidence(evidenceTarget, input.deps?.completionIo);
      const stageOracle = createListStageOracle(spec.name, input, workspaceRoot, evidenceBefore);
      const isWorkspacifyLeaf = spec.name === "/workspacify-tree" || spec.name === "/workspacify-allocate";
      const runStageCommand: StageCommandRunner = async (request) => {
        const executeWithRetry = async (effectiveOverride: string): Promise<string> => {
          let responseText = "";
          let innerAttempt = 0;
          await retryWithBackoff(
            async () => {
              innerAttempt += 1;
              return sessionFactory(
                input.entry.cwd,
                sessionConfig,
                async (session) => {
                  responseText = await commandRunner(session, request.command, {
                    timeoutMs: input.cli.timeoutMs,
                    idleTimeoutMs: input.cli.idleTimeoutMs,
                    verbose: input.cli.verbose,
                    model: input.cli.model,
                    ...(input.watcherConfig === undefined ? {} : { watcherConfig: input.watcherConfig }),
                    escalationLevel: request.escalationLevel ?? 0,
                    isResume: request.isResume === true || innerAttempt > 1,
                    promptOverride: effectiveOverride,
                  });
                },
                { command: request.command },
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
        return guarded({
          cwd: input.entry.cwd,
          command: request.command,
          ...(baseOverride === undefined || baseOverride === "" ? {} : { promptOverride: baseOverride }),
          ...(request.repairDirective === undefined ? {} : { repairDirective: request.repairDirective }),
          ...(scopePolicy === undefined ? {} : { scopePolicy }),
          nowMs: Date.now,
          execute: executeWithRetry,
        });
      };
      const result = await runSharedStageAttempt({
        stage: spec.stage,
        round: 1,
        packageId: inspection.packageId,
        cwd: input.entry.cwd,
        workspace: stageContext.workspace,
        pkg: stageContext.pkg,
        commands: [{ command: input.entry.effectivePrompt, commandName: spec.name }],
        checkPrecondition: defaultAssertPrecondition,
        checkArtifact: isWorkspacifyLeaf ? () => {} : defaultAssertArtifact,
        checkAcceptance: isWorkspacifyLeaf ? () => {} : defaultAssertAcceptance,
        runStageCommand,
        isRelative: false,
        checkEvidence: true,
        completionOracle: stageOracle,
        escalationTracker: tracker,
        ...(baseOverride === undefined ? {} : { promptOverride: baseOverride }),
      });
      const elapsedMs = (input.deps?.now ?? Date.now)() - startedAt;
      if (result.outcome === "accepted") {
        return { outcome: "completed", elapsedMs, attempts: result.attempts, response: result.response };
      }
      return {
        outcome: "failed",
        elapsedMs,
        attempts: result.attempts,
        response: result.response,
        code: result.diagnostic.code,
        reason: result.diagnostic.problem,
        remedy: result.diagnostic.remedy,
      };
    }
    let escalationLevel = 0;
    let lastResponse = "";
    for (;;) {
      attempts += 1;
      const before = captureCompletionSnapshot(target);
      const evidenceBefore = captureListEvidence(evidenceTarget, input.deps?.completionIo);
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
      const evidenceAfter = captureListEvidence(evidenceTarget, input.deps?.completionIo);
      const verdict = verdictForCompletion({
        oracle,
        spec,
        input,
        workspaceRoot,
        before,
        after,
        response: lastResponse,
        evidenceBefore,
        evidenceAfter,
        startedAtMs: startedAt,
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
