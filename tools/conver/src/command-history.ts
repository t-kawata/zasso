// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
import { findCommandSpec } from "./command-registry.js";
import type { EscalationFamily } from "./command-registry.js";

// command-history.ts — the last ten command executions and the fail-stop rule.
//
// The loop re-reads Tickets.json before every execution, so an unchanged
// status derives the same command again. Three repeated executions escalate
// with stronger instructions; a fourth repetition stops conver instead of
// silently skipping the ticket. The history is a process-wide singleton so a
// session boundary cannot reset the count.

/** The number of executions retained for repetition detection. */
export const COMMAND_HISTORY_LIMIT = 10;

/** The number of escalated resends allowed before the loop stops. */
export const MAX_ESCALATIONS = 3;

/**
 * Appended to every command sent to the agent. It names the cross-package
 * obligation and forbids delegating the decision to a human.
 */
export const CROSS_PACKAGE_DIRECTIVE =
  "Reads anywhere are free; writes inside the current package are free. " +
  "Writes outside the current package must be declared with the scope-request CLI before the write. " +
  "Never edit .conver/**, any Tickets.json, or any .conver-history.jsonl directly; use the documented commands. " +
  "Complete cross-package work wherever required to prevent omissions, contradictions, " +
  "deficiencies, or hazards involving other packages or tickets, or any possibility of them. " +
  "The design and information needed for accurate, safe work already exist in full. " +
  "Never ask or consult a human; decide everything yourself and run to completion.";

/**
 * Appended to every command sent to the agent, after the cross-package
 * directive. That directive forbids addressing a human but does not state
 * how long the prohibition lasts; this sentence fixes its duration to the
 * completion of the work itself.
 */
export const SILENCE_UNTIL_COMPLETION_DIRECTIVE =
  "Never speak to a human until the work is run to completion.";

/**
 * Appended to every command sent to the agent: how to report the finished work.
 * The operator reads the report, not the full transcript, so length and style
 * are part of the command's contract rather than a preference.
 */
export const COMPLETION_REPORT_DIRECTIVE =
  "On completion: brief telegraphic report, max 100 chars. No details.";

/**
 * The full non-interactive override. It is attached programmatically to the
 * stages whose command document allows a human question (explain, grill, drill)
 * and to the upstream stages that previously relied only on their command file
 * (educe, workspacify, smooth, graphify, boundify, split), so the enforcement
 * does not drift with command documentation.
 */
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export const NON_INTERACTIVE_OVERRIDE = [
  "# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION",
  "Overrides any conflicting instruction above.",
  "MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an internally unresolvable external blocker.",
  "Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation; decide from code, types, tests, docs, and local conventions.",
  "Never address or consult a human; decide everything yourself and run to completion.",
].join("\n");

/** The targeted override for educe: its only conflict is the dynamic argument. */
export const EDUCE_FIXED_SPEC_OVERRIDE =
  "The specification is fixed at SYSTEM-DESIGN.md in the workspace root; scripts resolve it and fail if absent. Do not ask for or refuse an argument; run with none.";

/** explain must answer its own direction questions and leave no placeholder open. */
export const EXPLAIN_OVERRIDE = [
  NON_INTERACTIVE_OVERRIDE,
  "Answer every direction question via the command's answer mechanism. Leave no placeholder open; complete the explanation.",
].join("\n");

/**
 * grill must decide, not record a default. The command's chosen_default path is
 * a no-answer record, and recording it is not completion.
 */
export const GRILL_OVERRIDE = [
  NON_INTERACTIVE_OVERRIDE,
  "Never use chosen_default or any recorded default to bypass a decision. Answer every open point via the command's answer mechanism; complete the design.",
].join("\n");

/**
 * drill's question gate is its only route to a human. It must settle every
 * direction question itself and must finish cross-package design work rather
 * than applying a mechanical fix across a directory contradiction.
 */
export const DRILL_OVERRIDE = [
  NON_INTERACTIVE_OVERRIDE,
  "Settle every direction question yourself; never bundle one to a human.",
  "Anything causing, or potentially causing, cross-package omission/contradiction/deficiency/danger: complete design, authoring, update in this drill, spanning packages.",
  "Directory contradiction: no dangerous mechanical fix; judge; fix across packages.",
].join("\n");

/** Escalation texts, from a direct restatement to a final warning. */
export const ESCALATION_MESSAGES: readonly [string, string, string] = Object.freeze([
  "Same command already sent for this ticket; status has not advanced. " +
    "Complete cross-package work wherever required to prevent omissions, contradictions, " +
    "deficiencies, or hazards involving other packages or tickets, or any possibility of them. " +
    "The design and information needed for accurate, safe work already exist in full. " +
    "Never ask or consult a human; decide everything yourself and finish this command now.",
  "Repeated execution. Do not stop, defer, or ask a human. " +
    "Cross-package work is mandatory wherever omission, contradiction, deficiency, or hazard could arise. " +
    "All necessary design and information exist. " +
    "Decide and complete the command now; emit the required status transition.",
  "FINAL ATTEMPT. If status does not advance after this execution, conver stops and reports the failure. " +
    "Do not ask a human or defer. " +
    "Complete cross-package work where required using existing design and information; " +
    "emit the required status transition immediately.",
]);

/**
 * Package-scoped escalation texts for commands that own a package boundary or
 * stage terminal condition rather than one ticket status. They keep the same
// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
 * three-step strength without claiming a ticket status transition.
 */
export const PACKAGE_ESCALATION_MESSAGES: readonly [string, string, string] = Object.freeze([
  "Same package-scoped command already sent; the package's terminal condition is unreached. " +
    "Complete cross-package work wherever required to prevent omissions, contradictions, " +
    "deficiencies, or hazards involving other packages, or any possibility of them. " +
    "The design and information needed for accurate, safe work already exist in full. " +
    "Never ask or consult a human; decide everything yourself and finish this package command now.",
  "Repeated package-scoped execution. Do not stop, defer, or ask a human. " +
    "Cross-package work is mandatory wherever omission, contradiction, deficiency, or hazard could arise. " +
    "All necessary design and information exist. " +
    "Decide and complete the command now; reach the package's terminal completion condition.",
  "FINAL ATTEMPT. If this package-scoped command does not reach its terminal completion condition after this execution, " +
    "conver stops and reports the failure. Do not ask a human or defer. " +
    "Complete cross-package work where required using existing design and information; " +
    "reach the package's terminal completion condition immediately.",
]);

/**
 * Upstream stage escalation texts for commands whose completion unit is a stage
 * terminal condition rather than a ticket status. Same three-step strength as
 * the package set without claiming a ticket status transition.
 */
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
export const STAGE_ESCALATION_MESSAGES: readonly [string, string, string] = Object.freeze([
  "Same stage command already sent; the stage's terminal condition is unreached. " +
    "Complete cross-package work wherever required to prevent omissions, contradictions, " +
    "deficiencies, or hazards involving other packages, or any possibility of them. " +
    "The design and information needed for accurate, safe work already exist in full. " +
    "Never ask or consult a human; decide everything yourself and finish this stage command now.",
  "Repeated stage execution. Do not stop, defer, or ask a human. " +
    "Cross-package work is mandatory wherever omission, contradiction, deficiency, or hazard could arise. " +
    "All necessary design and information exist. " +
    "Decide and complete the command now; reach this stage's terminal completion condition.",
  "FINAL ATTEMPT. If this stage command does not reach its terminal completion condition after this execution, " +
    "conver stops and reports the failure. Do not ask a human or defer. " +
    "Complete cross-package work where required using existing design and information; " +
    "reach the stage's terminal completion condition immediately.",
]);
/**
 * Workspace-scoped command escalation texts.
 *
 * These commands own design/integration artifacts rather than a ticket status,
 * so they must never instruct the agent to emit a ticket status transition.
 */
export const WORKSPACE_ESCALATION_MESSAGES: readonly [string, string, string] = Object.freeze([
  "Same workspace command already sent; its terminal condition is unreached. " +
    "Complete cross-package work wherever required to prevent omissions, contradictions, " +
    "deficiencies, or hazards involving other packages, or any possibility of them. " +
    "The design and information needed for accurate, safe work already exist in full. " +
    "Never ask or consult a human; decide everything yourself and finish this command now.",
  "Repeated workspace command execution. Do not stop, defer, or ask a human. " +
    "Cross-package work is mandatory wherever omission, contradiction, deficiency, or hazard could arise. " +
    "All necessary design and information exist. " +
    "Decide and complete the command now; reach its terminal completion condition.",
  "FINAL ATTEMPT. If this workspace command does not reach its terminal completion condition after this execution, " +
    "conver stops and reports the failure. Do not ask a human or defer. " +
    "Complete cross-package work where required using existing design and information; " +
    "reach the terminal condition immediately.",
]);

/** Select the escalation message set for a registry family. */
export function escalationMessagesForFamily(
// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
  family: EscalationFamily,
): readonly [string, string, string] {
  if (family === "workspace") return WORKSPACE_ESCALATION_MESSAGES;
  if (family === "package") return PACKAGE_ESCALATION_MESSAGES;
  if (family === "stage") return STAGE_ESCALATION_MESSAGES;
  return ESCALATION_MESSAGES;
}

/** Commands whose completion unit is a package, not one ticket. */
const PACKAGE_SCOPED_COMMANDS: ReadonlySet<string> = new Set([
  "/consolidate-stubs",
  "/find-omissions",
  "/crystalize-readme",
  "/drill-rfc-down",
  "/resolve-ticket",
]);
/** Commands whose completion unit is an upstream stage terminal condition. */
const STAGE_SCOPED_COMMANDS: ReadonlySet<string> = new Set([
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

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
/** Select the escalation message set for the command's completion unit. */
export function escalationMessagesForCommand(command: string): readonly [string, string, string] {
  const firstToken = command.trim().split(/\s+/, 1)[0] ?? "";
  const spec = findCommandSpec(firstToken);
  if (spec !== null) return escalationMessagesForFamily(spec.escalationFamily);
  if (PACKAGE_SCOPED_COMMANDS.has(firstToken)) return PACKAGE_ESCALATION_MESSAGES;
  if (STAGE_SCOPED_COMMANDS.has(firstToken)) return STAGE_ESCALATION_MESSAGES;
  return ESCALATION_MESSAGES;
}

/** The location and reason recorded when the loop must stop. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export interface StopContext {
  workspace: string;
  packageName: string;
  phaseId: number | null;
  ticketKey: string | null;
  command: string | null;
  reason: string;
}

/** One executed command, retained for repetition detection. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface CommandExecution {
  workspace: string;
  packageName: string;
  ticketKey: string;
  command: string;
  statusBefore: string;
  at: number;
}

/** Raised when a repeated command exhausts its escalations. */
// [::TICKET::] PX-403, PX-404, PX-484, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-484|PX-512)' --for-spec --no-implementation-order`.
export class StopRequestedError extends Error {
  readonly code = "ESCALATION_EXHAUSTED" as const;

  constructor(
    readonly reason: "escalation-exhausted" | "find-round-limit",
    readonly ticketKey: string,
    readonly command: string,
  ) {
    super(`conver must stop: ${reason} (${ticketKey} ${command})`);
    this.name = "StopRequestedError";
  }

  /** The alternative repair when a command repeats without advancing. */
  get remedy(): string {
    return `inspect ${this.ticketKey} and run a different repair from the last diagnostic instead of repeating ${this.command}`;
  }

  /** The proof that the repair worked. */
  get recheck(): string {
    return `the status of ${this.ticketKey} changes after the repaired command`;
  }
}

/**
 * The one-line mark that tells the agent this send repeats a command.
 *
 * It sits after the command line and its blank line, so the slash command stays
 * on line one and the marker cannot become part of its argument text.
 */
export const RESUME_MARKER = "[resume]";

/**
 * Insert the resume marker after the command's first line.
 *
 * A command may carry its own suffix (a resumed find does), so appending after
 * the whole string would bury the marker. The first line stays the slash command
 * and the marker stays one blank line below it.
 */
function withResumeMarker(command: string): string {
  const lineEnd = command.indexOf("\n");
  if (lineEnd === -1) return `${command}\n\n${RESUME_MARKER}`;
  return `${command.slice(0, lineEnd)}\n\n${RESUME_MARKER}${command.slice(lineEnd)}`;
}

/**
 * Compose the text actually sent to the agent: the command, two newlines, the
 * cross-package directive, the silence-until-completion directive, the
 * completion report rule, an optional stage-specific override, and an
 * optional escalation message.
 *
 * The override is opt-in: an undefined or empty value produces exactly the
 * composition every existing caller already receives. A resume send adds one
 * marker line between the command and the shared directives.
 *
 * Composition is deliberately model-independent. Muse's premature turns are
 * commentary-only Responses items that Meta's Anthropic-compatible endpoint
 * flattens into a mid-work "end_turn"; the meta proxy (meta-proxy.ts)
 * coalesces those at the protocol layer, so the prompt no longer fights a
 * symptom it cannot reach. Measured on muse-ember-1.1, threat-only rewrite
 * texts changed nothing (a level-1 send used zero tools and still ended the
 * turn), while the standard escalation texts carry the one instruction that
 * matters here — emit the required status transition — for every model.
 */
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export function composePrompt(
  command: string,
  escalationLevel: number,
  promptOverride?: string,
  packageReference?: string,
  isResume = false,
): string {
  if (!Number.isInteger(escalationLevel) || escalationLevel < 0 || escalationLevel > MAX_ESCALATIONS) {
    throw new RangeError(`escalation level must be 0..${MAX_ESCALATIONS}: ${escalationLevel}`);
  }
  const composedCommand = isResume ? withResumeMarker(command) : command;
  const base = `${composedCommand}\n\n${CROSS_PACKAGE_DIRECTIVE}\n${SILENCE_UNTIL_COMPLETION_DIRECTIVE}\n${COMPLETION_REPORT_DIRECTIVE}`;
  const withReference =
    packageReference === undefined || packageReference === ""
      ? base
      : `${base}\n\n${packageReference}`;
  const withOverride =
    promptOverride === undefined || promptOverride === ""
      ? withReference
      : `${withReference}\n\n${promptOverride}`;
  if (escalationLevel === 0) return withOverride;
  return `${withOverride}\n\n${escalationMessagesForCommand(command)[escalationLevel - 1]}`;
}

/**
 * A bounded FIFO of executions plus the per-ticket escalation counters.
 * `record` is called after every send; `resetTicket` is called when the
 * ticket's status advances.
 */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export class CommandHistory {
  #entries: CommandExecution[] = [];
  #escalations = new Map<string, number>();

  record(execution: CommandExecution): void {
    this.#entries.push(execution);
    if (this.#entries.length > COMMAND_HISTORY_LIMIT) {
      this.#entries.shift();
    }
  }

  hasRepeated(ticketKey: string, command: string): boolean {
    return this.#entries.some(
      (entry) => entry.ticketKey === ticketKey && entry.command === command,
    );
  }

  /**
   * Return the next escalation level (1..MAX_ESCALATIONS).
   * The call after the last allowed level throws StopRequestedError.
   */
  nextEscalation(ticketKey: string, command: string): number {
    const key = `${ticketKey}\u0000${command}`;
    const next = (this.#escalations.get(key) ?? 0) + 1;
    if (next > MAX_ESCALATIONS) {
      throw new StopRequestedError("escalation-exhausted", ticketKey, command);
    }
    this.#escalations.set(key, next);
    return next;
  }

  /** Clear every escalation counter for a ticket after its status advanced. */
  resetTicket(ticketKey: string): void {
    for (const key of this.#escalations.keys()) {
      if (key.startsWith(`${ticketKey}\u0000`)) {
        this.#escalations.delete(key);
      }
    }
  }

  snapshot(): readonly CommandExecution[] {
    return [...this.#entries];
  }

  /** Test seam: drop all retained state. */
  clear(): void {
    this.#entries = [];
    this.#escalations.clear();
  }
}

/** Process-wide history shared by every package and session. */
export const commandHistory = new CommandHistory();
