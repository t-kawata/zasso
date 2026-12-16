// stage-acceptance.ts — the terminal condition each upstream stage owns.
//
// A recorded counter proves how many attempts a stage made; it does not prove
// that the last attempt reached the stage's terminal state. The scheduler reads
// this module before skipping a stage and after running it. Every reader is
// read-only: acceptance never writes a workspace status or receipt.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { buildDiagnostic, formatDiagnostic } from "./error.js";
import type { Diagnostic } from "./error.js";
import type { StageName } from "./stage-plan.js";

/** The directory set an acceptance reader needs for one stage. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export interface StageAcceptanceTarget {
  readonly root: string;
  readonly packagePath?: string;
  readonly directory?: string;
}

/** The terminal result of one stage: accepted, or the reason it is not. */
// [::TICKET::] PX-475, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475|PX-484) --for-spec --no-implementation-order`.
export type StageAcceptance =
  | { readonly accepted: true }
  | {
      readonly accepted: false;
      readonly code: string;
      readonly reason: string;
      readonly diagnostic?: Diagnostic;
    };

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

// [::TICKET::] PX-475, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475|PX-484) --for-spec --no-implementation-order`.
type RejectedAcceptance = Extract<StageAcceptance, { accepted: false }>;

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function reject(code: string, reason: string): RejectedAcceptance {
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

// [::TICKET::] PX-475, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475|PX-484) --for-spec --no-implementation-order`.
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
    const rejection = reject(
      `${code}_STEPS_INCOMPLETE`,
      `currentStep=${String(status.currentStep ?? "absent")}; pending steps: ${pendingText}`,
    );
    return {
      ...rejection,
      diagnostic: acceptanceDiagnostic(stage, rejection.code, rejection.reason, pending),
    };
  }
  return ACCEPTED;
}

/** Read the terminal acceptance of one stage. Read-only. */
export function readStageAcceptance(
  stage: StageName,
  target: StageAcceptanceTarget,
): StageAcceptance {
  const result = readStageAcceptanceRaw(stage, target);
  if (result.accepted || result.diagnostic !== undefined) return result;
  return {
    ...result,
    diagnostic: acceptanceDiagnostic(stage, result.code, result.reason),
  };
}

/** Read acceptance without attaching the default diagnostic. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function readStageAcceptanceRaw(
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

/** The command that re-runs one stage after a repair. */
export function commandForStage(stage: StageName): string {
  if (stage === "graphify") return "/graphify-rfc";
  if (stage === "boundify") return "/boundify-graph";
  if (stage === "split") return "/split-to-tickets";
  if (stage === "smooth") return "/smooth-sequences";
  if (stage === "educe") return "/educe-sequences";
  if (stage === "workspacify") return "/workspacify-tree and /workspacify-allocate";
  return stage;
}

/** The status script that owns one stage's step record. */
export function statusScriptFor(stage: StageName): string {
  if (stage === "graphify") return "update-step-status.js";
  if (stage === "boundify") return "update-boundify-step-status.js";
  if (stage === "split") return "update-split-step-status.js";
  return "";
}

/** A diagnostic for a stage whose terminal state was not reached. */
export function acceptanceDiagnostic(
  stage: StageName,
  code: string,
  reason: string,
  pending: readonly string[] = [],
): Diagnostic {
  const firstPending = pending[0];
  const statusScript = statusScriptFor(stage);
  const resetRemedy = firstPending === undefined || statusScript === ""
    ? `rerun ${commandForStage(stage)}`
    : `run node "$(git rev-parse --show-toplevel)/.claude/scripts/rfc-graph/${statusScript}" reset-to-step ${firstPending}, complete the named steps, then rerun ${commandForStage(stage)}`;
  return buildDiagnostic({
    code,
    problem: `stage ${stage} ended without reaching its terminal state: ${reason}`,
    cause: pending.length === 0
      ? "the stage status records no completed step"
      : `steps ${pending.join(", ")} are not done`,
    why: "the stage acceptance requires every recorded step to be done before the stage may advance",
    remedy: resetRemedy,
    recheck: `the stage status reports every step done and ${commandForStage(stage)} finishes with that status`,
  });
}

/** A diagnostic for a missing stage precondition. */
export function preconditionDiagnostic(stage: StageName, file: string): Diagnostic {
  return buildDiagnostic({
    code: "MISSING_STAGE_INPUT",
    problem: `stage ${stage} cannot start: ${file} is absent`,
    cause: `the stage that writes ${file} has not completed`,
    why: "the pipeline fixes each stage input so the stage cannot invent a missing artifact",
    remedy: `run ${commandForStage(stage)} after the upstream stage writes ${file}`,
    recheck: `${file} exists and ${commandForStage(stage)} starts`,
  });
}

/** A diagnostic for a stage that wrote no artifact. */
export function artifactDiagnostic(
  stage: StageName,
  file: string,
  response?: string,
): Diagnostic {
  return buildDiagnostic({
    code: "MISSING_STAGE_ARTIFACT",
    problem: `stage ${stage} ran but did not produce ${file}`,
    cause: "the stage command returned without writing its declared output",
    why: "the next stage and the acceptance reader consume this artifact",
    remedy: `rerun ${commandForStage(stage)}; if it refused, read the refusal and repair the invocation`,
    recheck: `${file} exists and parses after the command`,
    evidence: response,
  });
}

/** A diagnostic for a stage whose evidence digest did not change. */
export function evidenceDiagnostic(stage: StageName, digest: string): Diagnostic {
  return buildDiagnostic({
    code: "STAGE_NOT_ADVANCING",
    problem: `stage ${stage} produced no evidence change (${digest})`,
    cause: "the command ran but every evidence file kept its prior digest",
    why: "a stage that changes no evidence cannot prove it advanced",
    remedy: `supply the changed input the stage needs or record the stage as already complete, then rerun ${commandForStage(stage)}`,
    recheck: "the evidence digest changes after the command",
  });
}

/** Keep the useful tail of a stage response and drop terminal control bytes. */
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
function boundedResponse(response: string): string {
  return response
    .slice(-MAX_LAST_COMMAND_RESPONSE_CHARS)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/** The explicit refusal token a command writes on its final line. */
const REFUSAL_TOKEN_PATTERN = /^CONVER_REFUSAL\s+(\{.*\})$/;

/** The final assistant response, separated from earlier narration. */
export function finalAssistantResponse(response: string): string {
  const trimmed = response.trimEnd();
  const lastBlank = trimmed.lastIndexOf("\n\n");
  return lastBlank === -1 ? trimmed : trimmed.slice(lastBlank + 2);
}

/** True when the final non-empty line carries the explicit refusal token. */
export function hasExplicitRefusalToken(response: string): boolean {
  const lines = response.trimEnd().split(/\r?\n/).filter((line) => line.trim() !== "");
  const last = lines.length === 0 ? "" : lines[lines.length - 1]!.trim();
  return REFUSAL_TOKEN_PATTERN.test(last);
}

/** True when the response carries a command contract refusal. */
export function isCommandRefusal(response?: string): boolean {
  if (response === undefined || response === "") return false;
  return hasExplicitRefusalToken(finalAssistantResponse(response));
}

/** The parsed refusal token, or null. */
export function parseRefusalToken(
  response: string,
): { readonly code?: string; readonly cause?: string; readonly remedy?: string; readonly recheck?: string } | null {
  const lines = response.trimEnd().split(/\r?\n/).filter((line) => line.trim() !== "");
  const last = lines.length === 0 ? "" : lines[lines.length - 1]!.trim();
  const match = REFUSAL_TOKEN_PATTERN.exec(last);
  if (match === null) return null;
  try {
    const parsed = JSON.parse(match[1]!) as Record<string, unknown>;
    return {
      ...(typeof parsed.code === "string" ? { code: parsed.code } : {}),
      ...(typeof parsed.cause === "string" ? { cause: parsed.cause } : {}),
      ...(typeof parsed.remedy === "string" ? { remedy: parsed.remedy } : {}),
      ...(typeof parsed.recheck === "string" ? { recheck: parsed.recheck } : {}),
    };
  } catch {
    return {};
  }
}

/** A diagnostic for a command contract refusal. */
export function refusalDiagnostic(
  stage: StageName,
  cwd: string,
  response: string | undefined,
): Diagnostic {
  const token = response === undefined ? null : parseRefusalToken(response);
  return buildDiagnostic({
    code: token?.code ?? "STAGE_COMMAND_REFUSED",
    problem: `stage ${stage} command refused in ${cwd}`,
    cause: token?.cause ?? "the command contract rejected the invocation",
    why: "a refused command cannot reach the stage terminal state",
    remedy: token?.remedy ?? "read the refusal, correct the invocation, then rerun the stage",
    recheck: token?.recheck ?? "the command exits without a CONVER_REFUSAL line and the stage acceptance passes",
    evidence: response,
  });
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
  if (acceptance.diagnostic !== undefined) {
    return `${formatDiagnostic(acceptance.diagnostic)}\nStage: ${stage}; Cwd: ${cwd}${response}`;
  }
  return `stage ${stage} ended without reaching its terminal state in ${cwd}: ${acceptance.code}: ${acceptance.reason}${response}`;
}
