// stage-counter-repair.mjs — safe mechanical reconciliation for a stage whose
// completed invocation left its recorded counter below the requested round.
//
// The only mutation is the documented begin-run writer of the stage. Every
// candidate is inspected from acceptance evidence first, the status and history
// files are backed up, and a failed verification restores both byte-identically.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export const REPAIR_ID = "reconcile-stage-counter";
const WRITER_TIMEOUT_MS = 15_000;
const GRAPHIFY_SUFFIX = "-GRAPHIFY-Status.json";
const BOUNDIFY_SUFFIX = "-BOUNDIFY-Status.json";
const SPLIT_SUFFIX = "-SPLIT-Status.json";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readJsonObject(file) {
  if (!existsSync(file)) return { ok: false, reason: `status file is absent: ${file}` };
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    return isRecord(parsed) ? { ok: true, value: parsed } : { ok: false, reason: `status file is not an object: ${file}` };
  } catch (error) {
    return { ok: false, reason: `status file is unreadable: ${error instanceof Error ? error.message : String(error)}` };
  }
}

function allStepsDone(status) {
  if (!isRecord(status.steps)) return false;
  const entries = Object.entries(status.steps);
  return entries.length > 0 && entries.every(([, state]) => state === "done");
}

function findSingleStatusFile(packageDirectory, suffix) {
  const matches = readdirSync(packageDirectory).filter((name) => name.endsWith(suffix)).sort();
  if (matches.length === 0) return { ok: false, reason: `no ${suffix} in ${packageDirectory}` };
  if (matches.length > 1) return { ok: false, reason: `ambiguous ${suffix} files in ${packageDirectory}` };
  return { ok: true, path: path.join(packageDirectory, matches[0]), name: matches[0] };
}

function discoverRoot(packageDirectory) {
  let cursor = path.resolve(packageDirectory);
  for (;;) {
    if (existsSync(path.join(cursor, ".claude", "scripts"))) return cursor;
    const parent = path.dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

function resolveWriter(root, relative) {
  const script = path.join(root, ".claude", "scripts", relative);
  if (!existsSync(script) || !statSync(script).isFile()) {
    return { ok: false, reason: `documented writer is absent: ${script}` };
  }
  try {
    if (!readFileSync(script, "utf8").includes("begin-run")) {
      return { ok: false, reason: `documented writer has no begin-run support: ${script}` };
    }
  } catch {
    return { ok: false, reason: `documented writer is unreadable: ${script}` };
  }
  return { ok: true, script };
}

function stagePlan(stage, packageDirectory) {
  if (stage === "grill") {
    const statusPath = path.join(packageDirectory, "Status.json");
    return {
      ok: true,
      statusPath,
      artifactPath: path.join(packageDirectory, "RFC.md"),
      writerRelative: "grill-me-for-rfc/update-status.js",
      writerArgs: ({ packageDirectory: dir }) => [dir, "begin-run"],
      accepted: (status) => status.state === "DONE" ? { ok: true } : { ok: false, reason: `grill state is ${String(status.state ?? "absent")}, not DONE` },
      countOf: (status) => {
        if (Number.isInteger(status.grillGeneration) && status.grillGeneration >= 0) return status.grillGeneration;
        if (Number.isInteger(status.completedSessions) && status.completedSessions >= 0) return status.completedSessions;
        return 0;
      },
    };
  }
  const suffix = stage === "graphify" ? GRAPHIFY_SUFFIX
    : stage === "boundify" ? BOUNDIFY_SUFFIX
      : stage === "split" ? SPLIT_SUFFIX
        : null;
  if (suffix === null) return { ok: false, reason: `stage ${stage ?? "-"} has no mechanical counter writer` };
  const found = findSingleStatusFile(packageDirectory, suffix);
  if (!found.ok) return found;
  const stem = found.name.slice(0, -suffix.length);
  const artifactPath = stage === "graphify"
    ? path.join(packageDirectory, `${stem}-GRAPH.json`)
    : stage === "boundify"
      ? path.join(packageDirectory, `${stem}-Dirs-Tree.json`)
      : path.join(packageDirectory, "Tickets.json");
  const writerRelative = stage === "graphify"
    ? "rfc-graph/update-step-status.js"
    : stage === "boundify"
      ? "rfc-graph/update-boundify-step-status.js"
      : "rfc-graph/update-split-step-status.js";
  return {
    ok: true,
    statusPath: found.path,
    artifactPath,
    writerRelative,
    writerArgs: ({ statusPath, runId }) => [
      stage === "graphify" ? `--graphify-status=${statusPath}` : `--status=${statusPath}`,
      "begin-run",
      `--run-id=${runId}`,
    ],
    accepted: (status) => allStepsDone(status)
      ? { ok: true }
      : { ok: false, reason: "stage steps are not all done" },
    countOf: (status) => (Number.isInteger(status.runs) && status.runs >= 0 ? status.runs : 0),
  };
}

function newRunId(stage, nowMs, packageDirectory) {
  return `conver-counter-repair-${stage}-${nowMs}-${process.pid}-${path.basename(packageDirectory)}`;
}

function backUpFile(root, backupRoot, file) {
  if (!existsSync(file)) return { file, existed: false, backupPath: null };
  const bytes = readFileSync(file);
  const relative = path.relative(root, file);
  const safeRelative = relative.startsWith("..") || path.isAbsolute(relative)
    ? path.basename(file)
    : relative;
  const backupPath = path.join(backupRoot, safeRelative);
  mkdirSync(path.dirname(backupPath), { recursive: true });
  writeFileSync(backupPath, bytes);
  return { file, existed: true, backupPath, bytes };
}

function restoreFile(entry) {
  if (!entry.existed) {
    rmSync(entry.file, { force: true });
    return;
  }
  mkdirSync(path.dirname(entry.file), { recursive: true });
  writeFileSync(entry.file, entry.bytes);
}

/**
 * Inspect and optionally reconcile one stage counter. Dry-run by default: the
 * documented writer runs only when apply is true and every guard passes.
 */
export function reconcileStageCounter(input) {
  const nowMs = input.nowMs ?? Date.now();
  const packageDirectory = path.resolve(input.packageDirectory ?? "");
  const root = path.resolve(input.root ?? discoverRoot(packageDirectory) ?? packageDirectory);
  const stage = typeof input.stage === "string" ? input.stage : null;
  const round = Number.isInteger(input.round) ? input.round : null;
  const failure = (reason, extra = {}) => ({
    ok: false,
    applicable: false,
    applied: false,
    repairId: REPAIR_ID,
    reason,
    packageDirectory,
    stage,
    round,
    ...extra,
  });
  if (stage === null) return failure("stage is required");
  if (round === null || round < 1) return failure("round must be a positive integer");
  if (!existsSync(packageDirectory) || !statSync(packageDirectory).isDirectory()) {
    return failure(`package directory is absent: ${packageDirectory}`);
  }
  if (input.requireAcceptedFlag === true && input.stageActionAccepted !== true) {
    return failure("counter reconciliation only runs after an accepted stage action");
  }
  const plan = stagePlan(stage, packageDirectory);
  if (!plan.ok) return failure(plan.reason);
  const statusRead = readJsonObject(plan.statusPath);
  if (!statusRead.ok) return failure(statusRead.reason);
  const status = statusRead.value;
  const accepted = plan.accepted(status);
  if (!accepted.ok) return failure(accepted.reason, { statusPath: plan.statusPath });
  if (!existsSync(plan.artifactPath)) {
    return failure(`accepted stage artifact is absent: ${plan.artifactPath}`, { statusPath: plan.statusPath });
  }
  const before = plan.countOf(status);
  if (before >= round) {
    return failure(`recorded counter ${before} already reached round ${round}`, { statusPath: plan.statusPath, before });
  }
  const writer = resolveWriter(root, plan.writerRelative);
  if (!writer.ok) return failure(writer.reason, { statusPath: plan.statusPath, before });
  const runId = newRunId(stage, nowMs, packageDirectory);
  const args = plan.writerArgs({ packageDirectory, statusPath: plan.statusPath, runId });
  const command = `node ${writer.script} ${args.join(" ")}`;
  if (input.apply !== true) {
    return {
      ok: true,
      applicable: true,
      applied: false,
      repairId: REPAIR_ID,
      reason: `stage ${stage} counter ${before} is below round ${round}; dry-run only`,
      packageDirectory,
      root,
      stage,
      round,
      statusPath: plan.statusPath,
      before,
      after: before,
      backupPath: null,
      command,
    };
  }
  const backupRoot = input.backupRoot ?? path.join(root, ".conver", "restore-backups", `mechanical-${REPAIR_ID}-${nowMs}`);
  const historyPath = path.join(packageDirectory, ".conver-history.jsonl");
  let backups = [];
  try {
    backups = [
      backUpFile(root, backupRoot, plan.statusPath),
      backUpFile(root, backupRoot, historyPath),
    ];
    const executed = spawnSync(process.execPath, [writer.script, ...args], {
      cwd: packageDirectory,
      encoding: "utf8",
      timeout: WRITER_TIMEOUT_MS,
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (executed.error !== undefined || executed.status !== 0) {
      const detail = executed.error?.message ?? (executed.stderr || executed.stdout || `exit ${String(executed.status)}`).trim();
      throw new Error(`documented writer failed: ${detail}`);
    }
    const afterRead = readJsonObject(plan.statusPath);
    if (!afterRead.ok) throw new Error(`status is unreadable after writer: ${afterRead.reason}`);
    const after = plan.countOf(afterRead.value);
    if (after <= before) throw new Error(`recorded counter did not advance (${before} -> ${after})`);
    return {
      ok: true,
      applicable: true,
      applied: true,
      repairId: REPAIR_ID,
      reason: `reconciled stage ${stage} counter ${before} -> ${after} via documented begin-run`,
      packageDirectory,
      root,
      stage,
      round,
      statusPath: plan.statusPath,
      before,
      after,
      backupPath: backups.find((entry) => entry.file === plan.statusPath)?.backupPath ?? null,
      command,
    };
  } catch (error) {
    for (const entry of backups) {
      try { restoreFile(entry); } catch { /* best-effort rollback */ }
    }
    return failure(`reconciliation rolled back: ${error instanceof Error ? error.message : String(error)}`, {
      statusPath: plan.statusPath,
      before,
      backupPath: backups.find((entry) => entry.file === plan.statusPath)?.backupPath ?? null,
      command,
    });
  }
}
