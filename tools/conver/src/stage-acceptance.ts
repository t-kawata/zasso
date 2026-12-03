// stage-acceptance.ts — the terminal condition each upstream stage owns.
//
// A recorded counter proves how many attempts a stage made; it does not prove
// that the last attempt reached the stage's terminal state. The scheduler reads
// this module before skipping a stage and after running it. Every reader is
// read-only: acceptance never writes a workspace status or receipt.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import type { StageName } from "./stage-plan.js";

/** The directory set an acceptance reader needs for one stage. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export interface StageAcceptanceTarget {
  readonly root: string;
  readonly packagePath?: string;
  readonly directory?: string;
}

/** The terminal result of one stage: accepted, or the reason it is not. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export type StageAcceptance =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly code: string; readonly reason: string };

const ACCEPTED: StageAcceptance = { accepted: true };

const SMOOTH_DIRECTORY = "smooth-sequences";
const SMOOTH_STATUS_FILE = "status.json";
const SMOOTH_CERTIFICATE_FILE = "COMPLETION-CERTIFICATE.json";
const EVIDENCE_MANIFEST = path.join("educe-sequences", "EVIDENCE-MANIFEST.json");
const TREE_MANIFEST = "WORKSPACIFY-TREE-MANIFEST.json";
const ALLOCATE_MANIFEST = "WORKSPACIFY-ALLOCATE-MANIFEST.json";
const ROOT_SEQUENCES_SUFFIX = "-sequences.json";
const V3_SCHEMA_VERSION = 3;
const MAX_LAST_COMMAND_RESPONSE_CHARS = 2_000;

const STEP_STATUS_FILE: Partial<Record<StageName, string>> = {
  graphify: "RFC-GRAPHIFY-Status.json",
  boundify: "RFC-BOUNDIFY-Status.json",
  split: "RFC-SPLIT-Status.json",
};

const STEP_STATUS_CODE: Partial<Record<StageName, string>> = {
  graphify: "GRAPHIFY",
  boundify: "BOUNDIFY",
  split: "SPLIT",
};

/** One JSON object, or null when the file is absent or malformed. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function readJson(file: string): Record<string, unknown> | null {
  if (!existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** A plain object, excluding arrays and null. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The schema_version of the single root *-sequences.json, or null. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function readRootSequencesSchemaVersion(root: string): number | null {
  let names: string[];
  try {
    names = readdirSync(root);
  } catch {
    return null;
  }
  const artifactName = names.find((name) => name.endsWith(ROOT_SEQUENCES_SUFFIX));
  if (artifactName === undefined) return null;
  const artifact = readJson(path.join(root, artifactName));
  return artifact !== null && typeof artifact.schema_version === "number"
    ? artifact.schema_version
    : null;
}

/** True when the workspace claims the closure contract graphify requires. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function isClosureWorkspace(root: string): boolean {
  if (!existsSync(path.join(root, TREE_MANIFEST))) return false;
  if (!existsSync(path.join(root, ALLOCATE_MANIFEST))) return false;
  if (existsSync(path.join(root, EVIDENCE_MANIFEST))) return true;
  return readRootSequencesSchemaVersion(root) === V3_SCHEMA_VERSION;
}

/** Whether every recorded step is done and at least one step is recorded. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function allStepsDone(steps: unknown): { readonly done: boolean; readonly pending: string[] } {
  if (!isRecord(steps)) return { done: false, pending: [] };
  const pending = Object.entries(steps)
    .filter(([, value]) => value !== "done")
    .map(([step]) => step);
  const recordedSteps = Object.keys(steps);
  return {
    done: recordedSteps.length > 0 && pending.length === 0,
    pending,
  };
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function readNamedStatus(directory: string, file: string): Record<string, unknown> | null {
  return readJson(path.join(directory, file));
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function smoothStatus(root: string): Record<string, unknown> | null {
  return readJson(path.join(root, SMOOTH_DIRECTORY, SMOOTH_STATUS_FILE));
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function smoothCertificate(root: string): Record<string, unknown> | null {
  return readJson(path.join(root, SMOOTH_DIRECTORY, SMOOTH_CERTIFICATE_FILE));
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function reject(code: string, reason: string): StageAcceptance {
  return { accepted: false, code, reason };
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function workspacifyAcceptance(target: StageAcceptanceTarget): StageAcceptance {
  const treeStatus = readJson(path.join(target.root, TREE_MANIFEST))?.status;
  const allocateStatus = readJson(path.join(target.root, ALLOCATE_MANIFEST))?.status;
  if (treeStatus === "COMPLETE" && allocateStatus === "COMPLETE") return ACCEPTED;
  return reject(
    "WORKSPACIFY_MANIFESTS_INCOMPLETE",
    `tree=${String(treeStatus ?? "absent")}, allocate=${String(allocateStatus ?? "absent")}`,
  );
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function educeAcceptance(target: StageAcceptanceTarget): StageAcceptance {
  const status = readJson(path.join(target.root, "educe-sequences", "status.json"));
  if (status === null) {
    return reject("EDUCE_STATUS_MISSING", path.join(target.root, "educe-sequences", "status.json"));
  }
  const phases = status.phases;
  if (!Array.isArray(phases) || phases.length === 0) {
    return reject("EDUCE_PHASES_INCOMPLETE", "no phases recorded");
  }
  const pending = phases
    .map((phase, index) => {
      if (!isRecord(phase) || phase.status === "done") return null;
      const id = phase.id ?? index + 1;
      return phase.tag === undefined ? String(id) : `${String(id)}(${String(phase.tag)})`;
    })
    .filter((entry): entry is string => entry !== null);
  if (pending.length > 0) {
    return reject("EDUCE_PHASES_INCOMPLETE", `pending phases: ${pending.join(", ")}`);
  }
  return ACCEPTED;
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function smoothAcceptance(target: StageAcceptanceTarget): StageAcceptance {
  const status = smoothStatus(target.root);
  if (status === null) {
    return reject("MISSING_SMOOTH_STATUS", path.join(target.root, SMOOTH_DIRECTORY, SMOOTH_STATUS_FILE));
  }
  const verdict = status.verdict;
  if (!isRecord(verdict) || verdict.exitCode !== 0) {
    return reject(
      "SMOOTH_VERDICT_NOT_PASS",
      `exitCode=${String(isRecord(verdict) ? verdict.exitCode : "absent")}`,
    );
  }
  if (!isClosureWorkspace(target.root)) return ACCEPTED;

  const certificatePath = path.join(target.root, SMOOTH_DIRECTORY, SMOOTH_CERTIFICATE_FILE);
  const certificate = smoothCertificate(target.root);
  if (certificate === null) {
    return reject("MISSING_SMOOTH_CERTIFICATE", certificatePath);
  }
  const certificateStatus = certificate.status;
  if (certificateStatus === "complete") return ACCEPTED;

  const obligations = isRecord(certificate.obligations) ? certificate.obligations : null;
  const open = typeof obligations?.open === "number"
    ? obligations.open
    : Array.isArray(certificate.open)
      ? certificate.open.length
      : null;
  const openText = open === null ? "" : `, open=${open}`;
  return reject(
    "SMOOTH_CERTIFICATE_INCOMPLETE",
    `status=${String(certificateStatus ?? "absent")}${openText}`,
  );
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function stepStatusAcceptance(stage: StageName, target: StageAcceptanceTarget): StageAcceptance {
  const file = STEP_STATUS_FILE[stage];
  if (file === undefined) return ACCEPTED;
  const code = STEP_STATUS_CODE[stage] ?? stage.toUpperCase();
  if (target.directory === undefined) {
    return reject(`${code}_STATUS_MISSING`, `stage ${stage} has no package directory`);
  }
  const status = readNamedStatus(target.directory, file);
  if (status === null) {
    return reject(`${code}_STATUS_MISSING`, path.join(target.directory, file));
  }
  const { done, pending } = allStepsDone(status.steps);
  if (!done) {
    const pendingText = pending.length === 0 ? "no steps recorded" : pending.join(", ");
    return reject(
      `${code}_STEPS_INCOMPLETE`,
      `currentStep=${String(status.currentStep ?? "absent")}; pending steps: ${pendingText}`,
    );
  }
  return ACCEPTED;
}

/** Read the terminal acceptance of one stage. Read-only. */
export function readStageAcceptance(
  stage: StageName,
  target: StageAcceptanceTarget,
): StageAcceptance {
  if (stage === "workspacify") return workspacifyAcceptance(target);
  if (stage === "educe") return educeAcceptance(target);
  if (stage === "smooth") return smoothAcceptance(target);
  if (stage === "graphify" || stage === "boundify" || stage === "split") {
    return stepStatusAcceptance(stage, target);
  }
  return ACCEPTED;
}

/** The pre-run message for a missing input file. */
export function preconditionMessage(stage: StageName, file: string): string {
  return `stage ${stage} requires ${file} before it runs, which is absent`;
}

/** The post-run message for an artifact the stage did not write. */
export function artifactMessage(stage: StageName, file: string): string {
  return `stage ${stage} ran but did not produce ${file}`;
}

/** Keep the useful tail of a stage response and drop terminal control bytes. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
function boundedResponse(response: string): string {
  return response
    .slice(-MAX_LAST_COMMAND_RESPONSE_CHARS)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/** A command contract refusal marker in the agent's final response. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
const REFUSAL_LINE_PATTERN = /^\[ERROR\]/m;
const REFUSAL_TOKEN = "UNEXPECTED_ARGUMENT";

/** True when the response carries a command contract refusal. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
export function isCommandRefusal(response?: string): boolean {
  if (response === undefined || response === "") return false;
  return REFUSAL_LINE_PATTERN.test(response) || response.includes(REFUSAL_TOKEN);
}

/** The refusal message, with the bounded agent output. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
export function formatStageCommandRefusal(
  stage: StageName,
  cwd: string,
  response: string | undefined,
): string {
  return (
    `stage ${stage} command refused in ${cwd}` +
    (response === undefined || response === ""
      ? ""
      : `\nlast command response:\n${boundedResponse(response)}`)
  );
}

/** The missing-artifact message, with the bounded agent output when present. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
export function formatStageArtifactError(
  stage: StageName,
  cwd: string,
  problem: string,
  response?: string,
): string {
  const suffix = response === undefined || response === ""
    ? ""
    : `\nlast command response:\n${boundedResponse(response)}`;
  return `${problem} in ${cwd}${suffix}`;
}

/** The stage error message, including the stage's own gate reason. */
export function formatStageAcceptanceError(
  stage: StageName,
  cwd: string,
  acceptance: Extract<StageAcceptance, { accepted: false }>,
  lastCommandResponse?: string,
): string {
  const response = lastCommandResponse === undefined || lastCommandResponse === ""
    ? ""
    : `\nlast command response:\n${boundedResponse(lastCommandResponse)}`;
  return `stage ${stage} ended without reaching its terminal state in ${cwd}: ${acceptance.code}: ${acceptance.reason}${response}`;
}
