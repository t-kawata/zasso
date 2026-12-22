// list-plan.ts — parse and validate the -l/--list execution plan.
//
// A list plan is the only authority for order, cwd and prompt text in list mode.
// Validation is pure and read-only so an invalid entry can never start a session
// after an earlier entry has already run.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { classifyPrompt } from "./command-registry.js";

export const LIST_PLAN_SCHEMA_VERSION = 1 as const;
export const LIST_PROMPT_MESSAGE_SEPARATOR = "\n";
const LIST_TOP_LEVEL_KEYS = new Set(["schemaVersion", "entries"]);
const LIST_ENTRY_KEYS = new Set(["id", "cwd", "prompt", "messages"]);

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
export type ListPlanErrorCode =
  | "LIST_INVALID_JSON"
  | "LIST_SCHEMA_INVALID"
  | "LIST_ENTRIES_EMPTY"
  | "LIST_ENTRY_INVALID"
  | "LIST_DUPLICATE_ID"
  | "LIST_CWD_RELATIVE"
  | "LIST_CWD_NOT_FOUND"
  | "LIST_CWD_NOT_DIRECTORY"
  | "LIST_PROMPT_EMPTY"
  | "LIST_MESSAGES_INVALID"
  | "LIST_PROMPT_LEADING_BLANK"
  | "LIST_UNKNOWN_COMMAND"
  | "LIST_SOURCE_READ_ERROR";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export class ListPlanError extends Error {
  constructor(
    readonly code: ListPlanErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ListPlanError";
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListPlanIo {
  homeDir(): string;
  exists(file: string): boolean;
  isDirectory(file: string): boolean;
  realpath(file: string): string;
  readFile(file: string): string;
}

const NODE_LIST_PLAN_IO: ListPlanIo = {
  homeDir: () => os.homedir(),
  exists: (file) => existsSync(file),
  isDirectory: (file) => {
    try {
      return statSync(file).isDirectory();
    } catch {
      return false;
    }
  },
  realpath: (file) => {
    try {
      return realpathSync(file);
    } catch {
      return path.resolve(file);
    }
  },
  readFile: (file) => readFileSync(file, "utf8"),
};

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListEntryPlan {
  readonly index: number;
  readonly id: string;
  readonly cwd: string;
  readonly prompt: string;
  readonly messages: readonly string[];
  readonly effectivePrompt: string;
  readonly commandName: string | null;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListPlan {
  readonly schemaVersion: typeof LIST_PLAN_SCHEMA_VERSION;
  readonly sourcePath: string;
  readonly digest: string;
  readonly entries: readonly ListEntryPlan[];
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function mergeIo(io?: Partial<ListPlanIo>): ListPlanIo {
  return { ...NODE_LIST_PLAN_IO, ...(io ?? {}) };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** Expand a leading ~ against the supplied home directory. */
export function expandHomePath(rawPath: string, homeDir: string): string {
  if (rawPath === "~") return homeDir;
  if (rawPath.startsWith("~/")) return path.join(homeDir, rawPath.slice(2));
  return rawPath;
}

/** First whitespace token of the first line, or null for an empty prompt. */
export function firstPromptToken(prompt: string): string | null {
  const firstLine = prompt.split("\n", 1)[0] ?? "";
  const token = firstLine.trim().split(/\s+/, 1)[0];
  return token === undefined || token === "" ? null : token;
}

/** Effective prompt: prompt followed by each additional message on its own line. */
export function composeEntryPrompt(prompt: string, messages: readonly string[]): string {
  return [prompt, ...messages].join(LIST_PROMPT_MESSAGE_SEPARATOR);
}

/** Stable digest of the ordered, resolved entries. */
export function computeListDigest(
  entries: readonly Pick<ListEntryPlan, "id" | "cwd" | "prompt" | "messages">[],
): string {
  const canonical = JSON.stringify({
    schemaVersion: LIST_PLAN_SCHEMA_VERSION,
    entries: entries.map((entry) => ({
      id: entry.id,
      cwd: entry.cwd,
      prompt: entry.prompt,
      messages: [...entry.messages],
    })),
  });
  return "sha256:" + createHash("sha256").update(canonical).digest("hex");
}

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
function validateRawEntry(
  raw: unknown,
  index: number,
  io: ListPlanIo,
  seenIds: Set<string>,
): ListEntryPlan {
  if (!isRecord(raw)) {
    throw new ListPlanError("LIST_ENTRY_INVALID", `entries[${index}] must be an object`);
  }
  for (const key of Object.keys(raw)) {
    if (!LIST_ENTRY_KEYS.has(key)) {
      throw new ListPlanError("LIST_ENTRY_INVALID", `entries[${index}] has unknown field: ${key}`);
    }
  }
  if (raw.id !== undefined && !isNonEmptyString(raw.id)) {
    throw new ListPlanError("LIST_ENTRY_INVALID", `entries[${index}].id must be a non-empty string`);
  }
  const id = typeof raw.id === "string" ? raw.id : `entry-${index}`;
  if (seenIds.has(id)) {
    throw new ListPlanError("LIST_DUPLICATE_ID", `duplicate entry id: ${id}`);
  }
  seenIds.add(id);
  if (!isNonEmptyString(raw.cwd)) {
    throw new ListPlanError("LIST_ENTRY_INVALID", `entries[${index}].cwd must be a non-empty string`);
  }
  if (!isNonEmptyString(raw.prompt)) {
    throw new ListPlanError("LIST_PROMPT_EMPTY", `entries[${index}].prompt must be a non-empty string`);
  }
  const firstLine = raw.prompt.split("\n", 1)[0] ?? "";
  if (firstLine.trim() === "" && raw.prompt.trimStart().startsWith("/")) {
    throw new ListPlanError(
      "LIST_PROMPT_LEADING_BLANK",
      `entries[${index}].prompt has a blank line before a slash command`,
    );
  }
  const classification = classifyPrompt(raw.prompt);
  if (classification.kind === "arbitrary" && classification.token !== null && classification.token.startsWith("/")) {
    throw new ListPlanError(
      "LIST_UNKNOWN_COMMAND",
      `entries[${index}].prompt names an unknown slash command: ${classification.token}`,
    );
  }
  const messagesInput = raw.messages === undefined ? [] : raw.messages;
  if (!Array.isArray(messagesInput)) {
    throw new ListPlanError("LIST_MESSAGES_INVALID", `entries[${index}].messages must be an array`);
  }
  const messages: string[] = [];
  for (const [messageIndex, message] of messagesInput.entries()) {
    if (!isNonEmptyString(message)) {
      throw new ListPlanError(
        "LIST_MESSAGES_INVALID",
        `entries[${index}].messages[${messageIndex}] must be a non-empty string`,
      );
    }
    messages.push(message);
  }
  const expandedCwd = expandHomePath(raw.cwd, io.homeDir());
  if (!path.isAbsolute(expandedCwd)) {
    throw new ListPlanError("LIST_CWD_RELATIVE", `entries[${index}].cwd must be absolute or start with ~/: ${raw.cwd}`);
  }
  const resolvedCwd = path.resolve(expandedCwd);
  if (!io.exists(resolvedCwd)) {
    throw new ListPlanError("LIST_CWD_NOT_FOUND", `entries[${index}].cwd does not exist: ${resolvedCwd}`);
  }
  if (!io.isDirectory(resolvedCwd)) {
    throw new ListPlanError("LIST_CWD_NOT_DIRECTORY", `entries[${index}].cwd is not a directory: ${resolvedCwd}`);
  }
  const canonicalCwd = path.resolve(io.realpath(resolvedCwd));
  return {
    index,
    id,
    cwd: canonicalCwd,
    prompt: raw.prompt,
    messages,
    effectivePrompt: composeEntryPrompt(raw.prompt, messages),
    commandName: firstPromptToken(raw.prompt),
  };
}

/** Validate raw parsed JSON into a deterministic ListPlan. */
export function validateListPlan(
  raw: unknown,
  options: { sourcePath: string; io?: Partial<ListPlanIo> },
): ListPlan {
  const io = mergeIo(options.io);
  if (!isRecord(raw)) {
    throw new ListPlanError("LIST_SCHEMA_INVALID", "list plan must be a JSON object");
  }
  for (const key of Object.keys(raw)) {
    if (!LIST_TOP_LEVEL_KEYS.has(key)) {
      throw new ListPlanError("LIST_SCHEMA_INVALID", `unknown top-level field: ${key}`);
    }
  }
  if (raw.schemaVersion !== LIST_PLAN_SCHEMA_VERSION) {
    throw new ListPlanError(
      "LIST_SCHEMA_INVALID",
      `schemaVersion must be ${LIST_PLAN_SCHEMA_VERSION}: ${String(raw.schemaVersion)}`,
    );
  }
  if (!Array.isArray(raw.entries)) {
    throw new ListPlanError("LIST_SCHEMA_INVALID", "entries must be an array");
  }
  if (raw.entries.length === 0) {
    throw new ListPlanError("LIST_ENTRIES_EMPTY", "entries must not be empty");
  }
  const seenIds = new Set<string>();
  const entries = raw.entries.map((entry, index) => validateRawEntry(entry, index, io, seenIds));
  return {
    schemaVersion: LIST_PLAN_SCHEMA_VERSION,
    sourcePath: path.resolve(options.sourcePath),
    digest: computeListDigest(entries),
    entries,
  };
}

/** Read, parse and validate one list JSON file. */
export function loadListPlan(filePath: string, io?: Partial<ListPlanIo>): ListPlan {
  const resolvedIo = mergeIo(io);
  let rawText: string;
  try {
    rawText = resolvedIo.readFile(filePath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ListPlanError("LIST_SOURCE_READ_ERROR", `cannot read list JSON ${filePath}: ${message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ListPlanError("LIST_INVALID_JSON", `cannot parse list JSON ${filePath}: ${message}`);
  }
  return validateListPlan(parsed, { sourcePath: filePath, io });
}
