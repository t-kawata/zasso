// command-registry.ts — the single list-mode dispatch table for every installed command.
//
// Every .claude/commands markdown file except the three operator-only helpers is
// registered by its exact slash token. The registry names the directory contract,
// existing stage mapping and guard policy so list execution cannot drift from the
// pipeline implementation.
import { stageForCommand } from "./stage-plan.js";
import type { StageName } from "./stage-plan.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type DirectoryScope = "workspace" | "package" | "any";
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type GuardPolicy = "package" | "workspace-root" | "workspace-wide" | "multi-root" | "git";
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type CompletionKind = "stage-oracle" | "command-oracle" | "response-terminal";
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type EscalationFamily = "ticket" | "package" | "stage" | "workspace";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface CommandSpec {
  readonly name: string;
  readonly commandFile: string;
  readonly directoryScope: DirectoryScope;
  readonly stage?: StageName;
  readonly guardPolicy: GuardPolicy;
  readonly completion: CompletionKind;
  readonly escalationFamily: EscalationFamily;
  readonly existingBehaviorSource: string;
}

export const EXCLUDED_COMMANDS: readonly string[] = Object.freeze([
  "/plan",
  "/sessions",
  "/skill-health",
]);

const STAGE_SCOPED_COMMANDS = new Set([
  "/workspacify-tree",
  "/workspacify-allocate",
  "/educe-sequences",
  "/explain-seed",
  "/grill-me-for-rfc",
  "/smooth-sequences",
  "/graphify-rfc",
  "/boundify-graph",
  "/split-to-tickets",
]);
const PACKAGE_SCOPED_COMMANDS = new Set([
  "/consolidate-stubs",
  "/find-omissions",
  "/crystalize-readme",
  "/drill-rfc-down",
  "/resolve-ticket",
]);
const TICKET_COMMANDS = new Set([
  "/make-ticket",
  "/plan-ticket",
  "/start-ticket",
  "/review-ticket",
]);

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function escalationFamilyOf(command: string): EscalationFamily {
  if (TICKET_COMMANDS.has(command)) return "ticket";
  if (PACKAGE_SCOPED_COMMANDS.has(command)) return "package";
  if (STAGE_SCOPED_COMMANDS.has(command)) return "stage";
  return "workspace";
}

const REGISTERED_COMMANDS: readonly string[] = Object.freeze([
  "/amend-rfc-up",
  "/boundify-graph",
  "/build-law-skill",
  "/build-okf-skill",
  "/condense-tickets",
  "/condense-workspace",
  "/consolidate-stubs",
  "/crystalize-readme",
  "/drill-rfc-down",
  "/educe-sequences",
  "/epush-branch",
  "/explain-seed",
  "/find-omissions",
  "/graphify-rfc",
  "/grill-me-for-rfc",
  "/jpush-branch",
  "/make-ticket",
  "/pickup-conver-update-candidates",
  "/plan-ticket",
  "/prepare-conver-update",
  "/resolve-ticket",
  "/review-ticket",
  "/smooth-sequences",
  "/split-to-tickets",
  "/start-ticket",
  "/suggest-min-tickets",
  "/workspacify-allocate",
  "/workspacify-expand",
  "/workspacify-reverse",
  "/workspacify-tree",
]);

const WORKSPACE_COMMANDS = new Set([
  "/build-law-skill",
  "/build-okf-skill",
  "/condense-workspace",
  "/educe-sequences",
  "/pickup-conver-update-candidates",
  "/prepare-conver-update",
  "/smooth-sequences",
  "/workspacify-allocate",
  "/workspacify-expand",
  "/workspacify-reverse",
  "/workspacify-tree",
]);
const ANY_DIRECTORY_COMMANDS = new Set(["/suggest-min-tickets"]);

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function directoryScopeOf(command: string): DirectoryScope {
  if (WORKSPACE_COMMANDS.has(command)) return "workspace";
  if (ANY_DIRECTORY_COMMANDS.has(command)) return "any";
  return "package";
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function guardPolicyOf(command: string): GuardPolicy {
  if (command === "/amend-rfc-up") return "workspace-wide";
  if (command === "/prepare-conver-update") return "multi-root";
  if (command === "/workspacify-expand" || command === "/workspacify-reverse" || command === "/condense-workspace") {
    return "workspace-root";
  }
  if (command === "/epush-branch" || command === "/jpush-branch") return "git";
  return "package";
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function completionOf(command: string): CompletionKind {
  if (command === "/suggest-min-tickets") return "response-terminal";
  if (stageForCommand(command) !== null) return "stage-oracle";
  return "command-oracle";
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function buildSpec(command: string): CommandSpec {
  const stage = stageForCommand(command);
  const spec: CommandSpec = {
    name: command,
    commandFile: `.claude/commands/${command.slice(1)}.md`,
    directoryScope: directoryScopeOf(command),
    ...(stage === null ? {} : { stage }),
    guardPolicy: guardPolicyOf(command),
    completion: completionOf(command),
    escalationFamily: escalationFamilyOf(command),
    existingBehaviorSource: stage === null ? "list-command-execution" : "stage-engine/runner",
  };
  return spec;
}

const SPECS: readonly CommandSpec[] = Object.freeze(REGISTERED_COMMANDS.map(buildSpec));
const SPEC_BY_NAME = new Map<string, CommandSpec>(SPECS.map((spec) => [spec.name, spec]));

/** First whitespace token of the first prompt line, or null for an empty prompt. */
export function firstCommandToken(prompt: string): string | null {
  const firstLine = prompt.split("\n", 1)[0] ?? "";
  const token = firstLine.trim().split(/\s+/, 1)[0];
  return token === undefined || token === "" ? null : token;
}

export function listRegisteredCommands(): readonly CommandSpec[] {
  return [...SPECS];
}

export function findCommandSpec(token: string): CommandSpec | null {
  return SPEC_BY_NAME.get(token) ?? null;
}

export function isExcludedCommand(token: string): boolean {
  return EXCLUDED_COMMANDS.includes(token);
}

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
export type PromptClassification =
  | { readonly kind: "registered"; readonly spec: CommandSpec; readonly token: string }
  | { readonly kind: "excluded"; readonly token: string }
  | { readonly kind: "arbitrary"; readonly token: string | null };

export function classifyPrompt(prompt: string): PromptClassification {
  const token = firstCommandToken(prompt);
  if (token === null) return { kind: "arbitrary", token: null };
  if (isExcludedCommand(token)) return { kind: "excluded", token };
  const spec = findCommandSpec(token);
  if (spec === null) return { kind: "arbitrary", token };
  return { kind: "registered", spec, token };
}
