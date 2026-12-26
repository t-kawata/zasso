// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// repair-registry.ts — whitelist of deterministic mechanical repairs with backup, verification and rollback.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { writeFileAtomically } from "./atomic-write.js";
import { isValidTicketsDocument, recoverTicketsContent } from "./advisor/diff.js";
import { migrateBoundaryDigest } from "./boundary-state.js";
import type { TicketsJson } from "./tickets.js";
import { DEFAULT_LOCK_STALE_MS } from "./locks.js";
import { REPAIR_ID as STAGE_COUNTER_REPAIR_ID, reconcileStageCounter } from "../.claude/scripts/conver/stage-counter-repair.mjs";
import {
  canonicalOrder,
  prepareOrderedDocument,
  serializeTicketDocument,
} from "../.claude/scripts/workspacify-order/lib/ticket-order-repair.mjs";
import {
  computeCanonicalTicketSetDigest,
  ticketSetDigestMatches,
} from "../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs";

export const WORK_PROGRESS_REPAIR_ID = "repair-work-progress";
const TICKETS_FILE_NAME = "Tickets.json";
const BOUNDARY_STATE_FILE_NAME = ".conver-boundary.json";

// [::TICKET::] PX-527, PX-528, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528|PX-537)' --for-spec --no-implementation-order`.
export interface RepairContext {
  readonly root: string;
  readonly packageDirectory: string;
  readonly backupRoot?: string;
  readonly nowMs?: number;
  readonly artifactPath?: string | null;
  readonly lockPath?: string | null;
  readonly isAlive?: (pid: number) => boolean;
  readonly stage?: string | null;
  readonly round?: number | null;
  readonly stageActionAccepted?: boolean;
  readonly packageDirectories?: readonly string[];
}

/** Inputs for the repeated-work repair over every selected package. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
export interface WorkProgressRepairInput {
  readonly root: string;
  readonly packageDirectories: readonly string[];
  readonly backupRoot?: string;
  readonly nowMs?: number;
}

/** Outcome of the repeated-work repair. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
export interface WorkProgressRepairResult extends MechanicalRepairResult {
  readonly repairedPackages: readonly string[];
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairInspection {
  readonly applicable: boolean;
  readonly reason: string;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairApplication {
  readonly changed: boolean;
  readonly description: string;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairVerification {
  readonly ok: boolean;
  readonly reason: string;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface MechanicalRepairResult {
  readonly ok: boolean;
  readonly applied: boolean;
  readonly repairId: string;
  readonly reason: string;
  readonly backupPath: string | null;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface MechanicalRepairDefinition {
  readonly id: string;
  readonly failureCodes: readonly string[];
  targetPath(context: RepairContext): string | null;
  inspect(context: RepairContext): RepairInspection;
  apply(context: RepairContext): RepairApplication;
  verify(context: RepairContext): RepairVerification;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface MechanicalRepair {
  readonly id: string;
  readonly failureCodes: readonly string[];
  inspect(context: RepairContext): RepairInspection;
  apply(context: RepairContext): RepairApplication;
  verify(context: RepairContext): RepairVerification;
  run(context: RepairContext): MechanicalRepairResult;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function writeRepairBackup(root: string, target: string, backupRoot: string, bytes: Buffer): string {
  const relative = path.relative(root, target);
  const safeRelative = relative.startsWith("..") || path.isAbsolute(relative)
    ? path.basename(target)
    : relative;
  const destination = path.join(backupRoot, safeRelative);
  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, bytes);
  return destination;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function restoreBytes(target: string, before: Buffer | null): void {
  if (before === null) {
    rmSync(target, { force: true });
    return;
  }
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, before);
}

/** Build one mechanical repair with a mandatory backup, verifier and rollback. */
export function createMechanicalRepair(definition: MechanicalRepairDefinition): MechanicalRepair {
  const inspect = (context: RepairContext): RepairInspection => definition.inspect(context);
  const apply = (context: RepairContext): RepairApplication => definition.apply(context);
  const verify = (context: RepairContext): RepairVerification => definition.verify(context);
  const failureResult = (reason: string): MechanicalRepairResult => ({
    ok: false,
    applied: false,
    repairId: definition.id,
    reason,
    backupPath: null,
  });
  const run = (context: RepairContext): MechanicalRepairResult => {
    let inspection: RepairInspection;
    try {
      inspection = inspect(context);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return failureResult(`inspection failed: ${message}`);
    }
    if (!inspection.applicable) {
      return {
        ok: true,
        applied: false,
        repairId: definition.id,
        reason: inspection.reason,
        backupPath: null,
      };
    }
    let target: string | null;
    try {
      target = definition.targetPath(context);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return failureResult(`target resolution failed: ${message}`);
    }
    if (target === null) {
      return {
        ok: true,
        applied: false,
        repairId: definition.id,
        reason: "repair has no target",
        backupPath: null,
      };
    }
    const backupRoot = context.backupRoot
      ?? path.join(context.root, ".conver", "restore-backups", `mechanical-${definition.id}`);
    let before: Buffer | null = null;
    let snapshotCaptured = false;
    let backupPath: string | null = null;
    try {
      const existed = existsSync(target);
      before = existed ? readFileSync(target) : null;
      snapshotCaptured = true;
      backupPath = before !== null
        ? writeRepairBackup(context.root, target, backupRoot, before)
        : null;
      const application = apply(context);
      if (!application.changed) {
        return {
          ok: true,
          applied: false,
          repairId: definition.id,
          reason: application.description,
          backupPath,
        };
      }
      const verification = verify(context);
      if (!verification.ok) {
        restoreBytes(target, before);
        return {
          ok: false,
          applied: false,
          repairId: definition.id,
          reason: `verification failed: ${verification.reason}`,
          backupPath,
        };
      }
      return {
        ok: true,
        applied: true,
        repairId: definition.id,
        reason: application.description,
        backupPath,
      };
    } catch (error) {
      if (snapshotCaptured) {
        try {
          restoreBytes(target, before);
        } catch {
          // Best-effort rollback; the structured failure still reaches the caller.
        }
      }
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        applied: false,
        repairId: definition.id,
        reason: `repair failed: ${message}`,
        backupPath,
      };
    }
  };
  return {
    id: definition.id,
    failureCodes: [...definition.failureCodes],
    inspect,
    apply,
    verify,
    run,
  };
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function ticketsRelativePath(root: string, target: string): string {
  return path.relative(root, target).split(path.sep).join("/");
}

// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function recoverySourceFor(root: string, target: string): string | null {
  return recoverTicketsContent(root, ticketsRelativePath(root, target))?.content ?? null;
}

// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function createCorruptTicketsRepair(): MechanicalRepair {
  const ticketsPathOf = (context: RepairContext): string => path.join(context.packageDirectory, "Tickets.json");
  return createMechanicalRepair({
    id: "repair-corrupt-tickets",
    failureCodes: ["TICKETS_UNREADABLE", "TICKET_READ_ERROR"],
    targetPath: (context) => ticketsPathOf(context),
    inspect: (context) => {
      const target = ticketsPathOf(context);
      if (existsSync(target)) {
        try {
          if (isValidTicketsDocument(readFileSync(target, "utf8"))) {
            return { applicable: false, reason: "Tickets.json is valid" };
          }
        } catch {
          // Unreadable target is a corruption candidate.
        }
      }
      return recoverySourceFor(context.root, target) === null
        ? { applicable: false, reason: "no valid recovery source for Tickets.json" }
        : { applicable: true, reason: "Tickets.json is corrupt or empty with a valid recovery source" };
    },
    apply: (context) => {
      const target = ticketsPathOf(context);
      const recovered = recoverySourceFor(context.root, target);
      if (recovered === null) return { changed: false, description: "no recovery source" };
      writeFileAtomically(target, recovered);
      return { changed: true, description: "restored Tickets.json from verified recovery source" };
    },
    verify: (context) => {
      const target = ticketsPathOf(context);
      if (!existsSync(target)) return { ok: false, reason: "Tickets.json is absent after repair" };
      return isValidTicketsDocument(readFileSync(target, "utf8"))
        ? { ok: true, reason: "Tickets.json parses as a valid document" }
        : { ok: false, reason: "Tickets.json is still invalid" };
    },
  });
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
interface LockRecordShape {
  pid: number;
  startedAt: string;
  heartbeatAt: string;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function readLockRecord(file: string): LockRecordShape | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.pid !== "number"
      || typeof record.startedAt !== "string"
      || typeof record.heartbeatAt !== "string"
    ) {
      return null;
    }
    return { pid: record.pid, startedAt: record.startedAt, heartbeatAt: record.heartbeatAt };
  } catch {
    return null;
  }
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function lockIsStale(record: LockRecordShape, context: RepairContext): boolean {
  const isAlive = context.isAlive ?? processIsAlive;
  if (!isAlive(record.pid)) return true;
  const heartbeatMs = Date.parse(record.heartbeatAt);
  if (Number.isNaN(heartbeatMs)) return true;
  const nowMs = context.nowMs ?? Date.now();
  return nowMs - heartbeatMs > DEFAULT_LOCK_STALE_MS;
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function lockCandidatePaths(context: RepairContext): string[] {
  if (typeof context.lockPath === "string" && context.lockPath.trim() !== "") {
    return [context.lockPath];
  }
  return [path.join(context.root, ".conver", "workspace.lock")];
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function findReclaimableLock(
  context: RepairContext,
): { readonly path: string; readonly reason: string } | null {
  for (const target of lockCandidatePaths(context)) {
    if (!existsSync(target)) continue;
    const record = readLockRecord(target);
    if (record === null) return { path: target, reason: `lock record is unreadable: ${target}` };
    if (lockIsStale(record, context)) {
      return { path: target, reason: `lock holder is dead or stale: ${target}` };
    }
  }
  return null;
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function createStaleLockRepair(): MechanicalRepair {
  let selectedTarget: string | null = null;
  const targetPathOf = (context: RepairContext): string | null => {
    selectedTarget = findReclaimableLock(context)?.path ?? null;
    return selectedTarget;
  };
  return createMechanicalRepair({
    id: "reclaim-stale-locks",
    failureCodes: ["STALE_LOCK"],
    targetPath: targetPathOf,
    inspect: (context) => {
      const candidate = findReclaimableLock(context);
      if (candidate === null) {
        return { applicable: false, reason: "no stale or unreadable workspace/session lock" };
      }
      return { applicable: true, reason: candidate.reason };
    },
    apply: (context) => {
      const target = targetPathOf(context);
      if (target === null) return { changed: false, description: "stale lock already absent" };
      rmSync(target, { force: true });
      return { changed: true, description: `removed stale lock ${target}` };
    },
    verify: (context) => {
      const target = selectedTarget ?? findReclaimableLock(context)?.path ?? null;
      if (target === null || !existsSync(target)) {
        return { ok: true, reason: "stale lock removed" };
      }
      return { ok: false, reason: "stale lock still exists after reclaim" };
    },
  });
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface FailureIdentity {
  readonly code: string;
  readonly message?: string;
  readonly artifactPath?: string | null;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function failureCodeOf(failure: string | FailureIdentity): string {
  return typeof failure === "string" ? failure : failure.code;
}

/** Whitelisted registry of deterministic mechanical repairs keyed by failure code. */
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export class RepairRegistry {
  readonly #repairs = new Map<string, MechanicalRepair>();

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
  constructor(repairs: readonly MechanicalRepair[] = []) {
    for (const repair of repairs) {
      this.register(repair);
    }
  }

  register(repair: MechanicalRepair): void {
    for (const code of repair.failureCodes) {
      if (!this.#repairs.has(code)) this.#repairs.set(code, repair);
    }
  }

  lookup(failure: string | FailureIdentity): MechanicalRepair | undefined {
    return this.#repairs.get(failureCodeOf(failure));
  }

  inspect(
    failure: string | FailureIdentity,
    context: RepairContext,
  ): { readonly repairId: string | null; readonly applicable: boolean; readonly reason: string } {
    const repair = this.lookup(failure);
    if (repair === undefined) {
      return {
        repairId: null,
        applicable: false,
        reason: `no mechanical repair registered for ${failureCodeOf(failure)}`,
      };
    }
    const inspection = repair.inspect(context);
    return { repairId: repair.id, applicable: inspection.applicable, reason: inspection.reason };
  }

  verifyFailure(failure: string | FailureIdentity, context: RepairContext): RepairVerification {
    const repair = this.lookup(failure);
    if (repair === undefined) return { ok: true, reason: "no mechanical repair registered" };
    return repair.verify(context);
  }

  run(failure: string | FailureIdentity, context: RepairContext): MechanicalRepairResult {
    const repair = this.lookup(failure);
    if (repair === undefined) {
      return {
        ok: true,
        applied: false,
        repairId: "",
        reason: `no mechanical repair registered for ${failureCodeOf(failure)}`,
        backupPath: null,
      };
    }
    return repair.run(context);
  }
}

/** Reconcile a completed stage's stale counter through its documented begin-run writer. */
function createStageCounterRepair(): MechanicalRepair {
  const inspect = (context: RepairContext): RepairInspection => {
    const result = reconcileStageCounter({
      root: context.root,
      packageDirectory: context.packageDirectory,
      stage: context.stage ?? null,
      round: context.round ?? null,
      nowMs: context.nowMs,
      stageActionAccepted: context.stageActionAccepted,
      requireAcceptedFlag: true,
      apply: false,
    });
    return { applicable: result.applicable, reason: result.reason };
  };
  const run = (context: RepairContext): MechanicalRepairResult => {
    const inspection = inspect(context);
    if (!inspection.applicable) {
      return {
        ok: true,
        applied: false,
        repairId: STAGE_COUNTER_REPAIR_ID,
        reason: inspection.reason,
        backupPath: null,
      };
    }
    const result = reconcileStageCounter({
      root: context.root,
      packageDirectory: context.packageDirectory,
      stage: context.stage ?? null,
      round: context.round ?? null,
      nowMs: context.nowMs,
      backupRoot: context.backupRoot,
      stageActionAccepted: context.stageActionAccepted,
      requireAcceptedFlag: true,
      apply: true,
    });
    return {
      ok: result.ok,
      applied: result.applied,
      repairId: STAGE_COUNTER_REPAIR_ID,
      reason: result.reason,
      backupPath: result.backupPath ?? null,
    };
  };
  const apply = (context: RepairContext): RepairApplication => {
    const result = run(context);
    return { changed: result.applied, description: result.reason };
  };
  const verify = (context: RepairContext): RepairVerification => {
    const result = reconcileStageCounter({
      root: context.root,
      packageDirectory: context.packageDirectory,
      stage: context.stage ?? null,
      round: context.round ?? null,
      nowMs: context.nowMs,
      stageActionAccepted: context.stageActionAccepted,
      requireAcceptedFlag: true,
      apply: false,
    });
    return {
      ok: result.ok,
      reason: result.applicable ? "recorded counter is still below the requested round" : result.reason,
    };
  };
  return {
    id: STAGE_COUNTER_REPAIR_ID,
    failureCodes: ["STAGE_NOT_ADVANCING"],
    inspect,
    apply,
    verify,
    run,
  };
}

/** Package directories named by one repair context. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function workPackageDirectories(context: RepairContext): readonly string[] {
  if (context.packageDirectories !== undefined && context.packageDirectories.length > 0) {
    return context.packageDirectories;
  }
  return [context.packageDirectory];
}

/** Read a JSON object file, or null when it is missing or malformed. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function readObjectFile(file: string): Record<string, unknown> | null {
  if (!existsSync(file)) return null;
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

/** Why the repeated-work repair is applicable, without writing anything. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function inspectWorkProgressRepair(context: RepairContext): RepairInspection {
  for (const packageDirectory of workPackageDirectories(context)) {
    const ticketsPath = path.join(packageDirectory, TICKETS_FILE_NAME);
    const document = readObjectFile(ticketsPath);
    if (document !== null && canonicalOrder(document).changed) {
      return { applicable: true, reason: `ticket phase order needs normalization: ${ticketsPath}` };
    }
    const boundary = readObjectFile(path.join(packageDirectory, BOUNDARY_STATE_FILE_NAME));
    if (
      document !== null
      && boundary !== null
      && typeof boundary.ticketSetDigest === "string"
      && boundary.ticketSetDigest !== computeCanonicalTicketSetDigest(document)
      && ticketSetDigestMatches(boundary.ticketSetDigest, document)
    ) {
      return { applicable: true, reason: `boundary digest needs canonical migration: ${packageDirectory}` };
    }
  }
  return { applicable: false, reason: "ticket order and boundary digests are already canonical" };
}

/**
 * Normalize every package's Tickets.json phase order and migrate each matching
 * legacy boundary digest. Every mutation is backed up before its atomic write.
 */
export function runWorkProgressRepair(input: WorkProgressRepairInput): WorkProgressRepairResult {
  let applied = false;
  let firstBackup: string | null = null;
  const repairedPackages: string[] = [];
  for (const packageDirectory of input.packageDirectories) {
    const ticketsPath = path.join(packageDirectory, TICKETS_FILE_NAME);
    const rawDocument = readObjectFile(ticketsPath);
    if (rawDocument === null) continue;
    const prepared = prepareOrderedDocument(rawDocument, { targetPath: ticketsPath });
    const nextDocument = prepared.document as TicketsJson;
    let packageChanged = false;
    if (prepared.changed) {
      writeFileAtomically(ticketsPath, serializeTicketDocument(nextDocument));
      packageChanged = true;
      if (prepared.archivePath !== null) firstBackup ??= prepared.archivePath;
    }
    const relativeDirectory = path.relative(input.root, packageDirectory);
    const boundaryBackup = input.backupRoot === undefined
      ? undefined
      : path.join(input.backupRoot, relativeDirectory, BOUNDARY_STATE_FILE_NAME);
    const migration = migrateBoundaryDigest(packageDirectory, nextDocument, {
      previousTicketsData: rawDocument as unknown as TicketsJson,
      ...(boundaryBackup === undefined ? {} : { backupPath: boundaryBackup }),
    });
    if (migration.changed) {
      packageChanged = true;
      if (migration.backupPath !== null) firstBackup ??= migration.backupPath;
    }
    if (packageChanged) {
      applied = true;
      repairedPackages.push(packageDirectory);
    }
  }
  return {
    ok: true,
    applied,
    repairId: WORK_PROGRESS_REPAIR_ID,
    reason: applied
      ? `normalized ${repairedPackages.length} package(s)`
      : "ticket order and boundary digests are already canonical",
    backupPath: firstBackup,
    repairedPackages,
  };
}

/** Mechanical repair entry for a repeated non-relative work action. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function createWorkProgressRepair(): MechanicalRepair {
  const inspect = (context: RepairContext): RepairInspection => inspectWorkProgressRepair(context);
  const run = (context: RepairContext): MechanicalRepairResult => {
    const inspection = inspect(context);
    if (!inspection.applicable) {
      return {
        ok: true,
        applied: false,
        repairId: WORK_PROGRESS_REPAIR_ID,
        reason: inspection.reason,
        backupPath: null,
      };
    }
    return runWorkProgressRepair({
      root: context.root,
      packageDirectories: workPackageDirectories(context),
      backupRoot: context.backupRoot,
      nowMs: context.nowMs,
    });
  };
  return {
    id: WORK_PROGRESS_REPAIR_ID,
    failureCodes: ["WORK_NO_PROGRESS"],
    inspect,
    apply: (context) => {
      const result = run(context);
      return { changed: result.applied, description: result.reason };
    },
    verify: (context) => {
      const inspection = inspect(context);
      return {
        ok: !inspection.applicable,
        reason: inspection.applicable ? inspection.reason : "ticket order and boundary digests verified",
      };
    },
    run,
  };
}

/** Construct the default whitelist registry with the verified mechanical recoveries. */
export function createDefaultRepairRegistry(): RepairRegistry {
  return new RepairRegistry([
    createCorruptTicketsRepair(),
    createStaleLockRepair(),
    createStageCounterRepair(),
    createWorkProgressRepair(),
  ]);
}

export const defaultRepairRegistry = createDefaultRepairRegistry();
