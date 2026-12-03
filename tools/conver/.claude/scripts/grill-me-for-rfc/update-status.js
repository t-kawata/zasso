#!/usr/bin/env node
// [::TICKET::] PX-379 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-379 --for-spec --no-implementation-order`.
// [::TICKET::] PX-377 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-377 --for-spec --no-implementation-order`.
/**
 * update-status.js <rfc-dir> <operation> [args...]
 *
 * Operations:
 *   set-state  <STATE>        - Update the state
 *                               Valid values: GRILLING | CHECKLIST_PENDING | CHECKLIST_APPROVED
 *                                             WRITING | REVIEWING | DONE
 *   begin-run                 - Open one grill generation for this invocation
 *   inc-loop                  - Increment reviewLoopCount
 *   record-rederive           - Record the chain a canonical rewrite owes
 *   discharge-rederive        - Remove the obligation when every chain receipt matches
 *   clear-rederive            - Remove the obligation unconditionally
 *   show                      - Output the current Status.json
 */
import fs from "fs";
import path from "path";
import { createHash } from "node:crypto";
import { validateAll } from "./check-all-schema.js";
// [::TICKET::] PX-231 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-231 --for-spec --no-implementation-order`.
import { toHomeRelative } from '../lib/path-utils.js';
import recorder from '../lib/run-history-recorder.cjs';
import { REQUIRED_GATE_NAMES } from './complete-run.js';
import { COMPLETION_RECEIPT_FILE, readCompletionReceipt } from './completion-receipt.js';
import stageReceipt from '../rfc-graph/lib/stage-receipt.js';

const { compareStageReceipts, digestFile } = stageReceipt;

/** The canonical RFC the obligation binds. */
const RFC_FILE_NAME = "RFC.md";

/** The chain the grammar records when a caller names none. */
const DEFAULT_REDERIVE_CHAIN = Object.freeze(["graphify", "boundify", "split"]);

/** This script opens the grill generation; complete-run.js closes it. */
const RUN_HISTORY = { command: 'grill-me-for-rfc', stage: 'grill' };

const VALID_STATES = [
  "GRILLING",
  "CHECKLIST_PENDING",
  "CHECKLIST_APPROVED",
  "WRITING",
  "REVIEWING",
  "DONE",
];

/**
 * The one state that means a run is finished.
 *
 * Named because it is the only transition that also records when it happened:
 * `updatedAt` moves on every transition, so once anything else is written the
 * record no longer says when the run completed — and that moment is what tells a
 * later arrival of material apart from a session that has simply been touched.
 */
const COMPLETION_STATE = "DONE";

/**
 * The count of sessions that reached DONE.
 *
 * It is optional so a Status.json written before the field existed still validates; the
 * first completion after this writer reaches it records one, and the history before that
 * remains unknown rather than being reconstructed as zero.
 */
const COMPLETED_SESSIONS_FIELD = "completedSessions";

/**
 * The count of runs that started. It moves when a finished package is entered again, so a
 * re-run is visible even though the session count deliberately stays put on a repeated DONE.
 */
const GRILL_GENERATION_FIELD = "grillGeneration";
const FIRST_GENERATION = 1;

const [,, rfcDir, operation, ...args] = process.argv;
if (!rfcDir || !operation) {
  console.error("Usage: update-status.js <rfc-dir> <operation> [args...]");
  process.exit(1);
}

const statusPath = path.join(path.resolve(rfcDir), "Status.json");
if (!fs.existsSync(statusPath)) {
  console.error(`Status.json not found: ${toHomeRelative(statusPath)}`);
  process.exit(1);
}

const status = JSON.parse(fs.readFileSync(statusPath, "utf-8"));

/**
 * Write a validated Status document atomically.
 *
 * Validation runs on the proposed object before any byte reaches disk, so a
 * refused transition leaves the previous file intact.
 */
// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function writeStatusAtomically(file, contents) {
  const staged = `${file}.partial.${process.pid}`;
  fs.writeFileSync(staged, contents);
  fs.renameSync(staged, file);
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function saveAndValidate() {
  status.updatedAt = new Date().toISOString();
  const errors = validateAll(path.resolve(rfcDir), { status });
  if (errors.length > 0) {
    console.error(JSON.stringify({ ok: false, phase: "schema-validation", errors }, null, 2));
    process.exit(1);
  }
  writeStatusAtomically(statusPath, JSON.stringify(status, null, 2));
}

/**
 * Record that the run completed, at the moment it did.
 *
 * Only a completion calls this, and a re-entered run that completes again overwrites the
 * value, which keeps "material arrived after this run finished" true of the latest
 * completion rather than of the first one. The session count moves only on the transition
 * into DONE: a repeated DONE is the same session, and a resume or a review loop is not a
 * new one. A record written before this field existed starts at one on its first
 * completion; the history before it is unknown and is not guessed.
 */
// [::TICKET::] PX-238, PX-282 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-238|PX-282) --for-spec --no-implementation-order`.
function recordCompletion(previousState) {
  status.completedAt = new Date().toISOString();
  if (previousState === COMPLETION_STATE) return;
  const recorded = Number.isInteger(status[COMPLETED_SESSIONS_FIELD]) && status[COMPLETED_SESSIONS_FIELD] >= 0
    ? status[COMPLETED_SESSIONS_FIELD]
    : 0;
  status[COMPLETED_SESSIONS_FIELD] = recorded + 1;
}

/**
 * Open a grill generation for one invocation.
 *
 * The count answers "how many times was the command run", so it moves once per run and
 * never on a state transition: a review loop, a resume and a repeated DONE are all the
 * same run continuing. A record written before the field existed starts from the sessions
 * it counted, a documented lower bound rather than a reconstruction.
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
// [::TICKET::] PX-309 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-309 --for-spec --no-implementation-order`.
// [::TICKET::] PX-371 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-371 --for-spec --no-implementation-order`.
function openRunGeneration() {
  const recorded = Number.isInteger(status[GRILL_GENERATION_FIELD]) && status[GRILL_GENERATION_FIELD] >= FIRST_GENERATION
    ? status[GRILL_GENERATION_FIELD]
    : Number.isInteger(status[COMPLETED_SESSIONS_FIELD]) && status[COMPLETED_SESSIONS_FIELD] >= FIRST_GENERATION
      ? status[COMPLETED_SESSIONS_FIELD]
      : FIRST_GENERATION - 1;
  status[GRILL_GENERATION_FIELD] = recorded + 1;
}

switch (operation) {
  case "set-state": {
    const newState = args[0];
    if (!VALID_STATES.includes(newState)) {
      console.error(`Invalid state: ${newState}. Valid: ${VALID_STATES.join(", ")}`);
      process.exit(1);
    }
    // DONE is the one transition that claims evidence. The receipt is written by
    // complete-run.js only after every required gate exits zero, so a caller that
    // skipped the completion command has nothing to present.
    const receiptArgument = args.find((argument) => argument.startsWith("--completion-receipt="));
    const receiptPath = receiptArgument === undefined
      ? path.join(path.resolve(rfcDir), COMPLETION_RECEIPT_FILE)
      : receiptArgument.slice("--completion-receipt=".length);
    const completionReceipt = newState === COMPLETION_STATE
      ? readCompletionReceipt(receiptPath, REQUIRED_GATE_NAMES)
      : null;
    if (completionReceipt !== null && !completionReceipt.ok) {
      console.error(JSON.stringify({
        ok: false,
        code: completionReceipt.code,
        missing: completionReceipt.missing ?? [],
        gate: completionReceipt.gate ?? null,
        exitCode: completionReceipt.exitCode ?? null,
      }));
      process.exit(1);
    }
    const previousState = status.state;
    status.state = newState;
    if (newState === COMPLETION_STATE) {
      recordCompletion(previousState);
    }
    saveAndValidate();
    // Consume the evidence only after the record it authorized is on disk; a failed
    // schema write leaves the receipt for the repair the caller must make.
    if (newState === COMPLETION_STATE) fs.rmSync(receiptPath, { force: true });
    process.stdout.write(JSON.stringify({ ok: true, state: newState }) + "\n");
    break;
  }
  case "begin-run": {
    openRunGeneration();
    saveAndValidate();
    recorder.recordRunHistory("start", { ...RUN_HISTORY, targetDir: path.resolve(rfcDir) });
    process.stdout.write(JSON.stringify({ ok: true, grillGeneration: status[GRILL_GENERATION_FIELD] }) + "\n");
    break;
  }
  case "inc-loop": {
    status.reviewLoopCount = (status.reviewLoopCount || 0) + 1;
    saveAndValidate();
    process.stdout.write(JSON.stringify({ ok: true, reviewLoopCount: status.reviewLoopCount }) + "\n");
    break;
  }
  case "record-rederive": {
    const chainArgument = args.find((argument) => argument.startsWith("--chain="));
    const chain = chainArgument === undefined
      ? [...DEFAULT_REDERIVE_CHAIN]
      : chainArgument.slice("--chain=".length).split(",").map((entry) => entry.trim()).filter(Boolean);
    const rfcPath = path.join(path.resolve(rfcDir), RFC_FILE_NAME);
    if (!fs.existsSync(rfcPath)) {
      console.error(`Cannot record rederive: ${toHomeRelative(rfcPath)} does not exist`);
      process.exit(1);
    }
    const sourceDigest = createHash("sha256").update(fs.readFileSync(rfcPath)).digest("hex");
    // A run that records its own debt may finish; a debt carried past the run that
    // recorded it must be discharged before another completion is accepted.
    const recordedGeneration = Number.isInteger(status.grillGeneration)
      ? status.grillGeneration
      : null;
    status.rederive = {
      required: true,
      chain,
      sourceDigest,
      ...(recordedGeneration === null ? {} : { recordedGeneration }),
      recordedAt: new Date().toISOString(),
    };
    saveAndValidate();
    process.stdout.write(JSON.stringify({ ok: true, rederive: status.rederive }) + "\n");
    break;
  }
  case "discharge-rederive": {
    const rederive = status.rederive;
    if (rederive?.required !== true) {
      process.stdout.write(JSON.stringify({ ok: true, discharged: false, reason: "no-obligation" }) + "\n");
      break;
    }
    const directory = path.resolve(rfcDir);
    const chain = Array.isArray(rederive.chain) && rederive.chain.length > 0
      ? rederive.chain
      : [...DEFAULT_REDERIVE_CHAIN];
    const findings = compareStageReceipts(
      directory,
      chain,
      digestFile(path.join(directory, RFC_FILE_NAME)),
    );
    if (findings.length > 0) {
      process.stdout.write(JSON.stringify({ ok: true, discharged: false, findings }) + "\n");
      break;
    }
    delete status.rederive;
    saveAndValidate();
    process.stdout.write(JSON.stringify({ ok: true, discharged: true }) + "\n");
    break;
  }
  case "clear-rederive": {
    delete status.rederive;
    saveAndValidate();
    process.stdout.write(JSON.stringify({ ok: true, rederive: null }) + "\n");
    break;
  }
  case "show": {
    process.stdout.write(JSON.stringify(status, null, 2) + "\n");
    break;
  }
  default:
    console.error(`Unknown operation: ${operation}`);
    process.exit(1);
}
