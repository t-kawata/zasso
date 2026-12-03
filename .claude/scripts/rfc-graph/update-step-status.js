#!/usr/bin/env node

/**
 * update-step-status.js — GRAPHIFY-Status.json management (5 subcommands)
 *
 * Manages the progress of the /graphify-rfc slash command.
 * Provides the following 5 operations on GRAPHIFY-Status.json:
 * - start-step  <N>  : Start Step N
 * - end-step    <N>  : Finish Step N normally
 * - fail-step   <N>  : Fail Step N abnormally
 * - reset-to-step <N>: Reset to Step N (set N+1 and later back to pending)
 * - status           : Output current status
 *
 * All writes use atomic write (temp file + rename),
 * ensuring the original file is never corrupted on process crash.
 */

const fs = require('fs');
const path = require('path');
const { fromHomeRelative, toHomeRelative } = require('../lib/path-utils');
const { recordRunHistory } = require('../lib/run-history-recorder.cjs');
const {
  beginRun,
  completeGeneration,
  coverageFor,
  outputDigest,
} = require('./lib/status-generation');
const { recordStageReceipt, collectStageGateVerdicts } = require('./lib/stage-receipt');
const { emitDiagnostic } = require('../lib/diagnostic');

/** This script is the only one /graphify-rfc runs at both ends of its run. */
const RUN_HISTORY = { command: 'graphify-rfc', stage: 'graphify' };

// ============================================================
// Constants
// ============================================================

/** Minimum step number (Step 0: heading deduplication) */
/**
 * Write one line through the console at call time.
 *
 * The console is the script-cli contract every caller and unit test observes;
 * routing through Reflect keeps a replaced console.log visible here instead of
 * holding a stale reference from module load.
 */
const logLine = (...parts) => Reflect.apply(console.log, console, parts);

const MIN_STEP = 0;

/** Maximum step number (graphify-rfc has 5 Steps + Step 0 = 6 Steps) */
const MAX_STEP = 5;

/** Array of allowed subcommand names */
const ALLOWED_SUBCOMMANDS = [
  'begin-run',
  'start-step',
  'end-step',
  'fail-step',
  'reset-to-step',
  'status',
  'cleanup',
  'backup',
];

/** Primary flag: path to GRAPHIFY-Status.json */
const FLAG_GRAPHIFY_STATUS = '--graphify-status=';

/** Alias flag: alias for --graphify-status=, used generically in boundify as well */
const FLAG_ALIAS_STATUS = '--status=';

/** Step status: not started */
const STATUS_PENDING = 'pending';

/** Step status: in progress */
const STATUS_RUNNING = 'running';

/** Step status: completed */
const STATUS_DONE = 'done';

/** Step status: abnormally terminated */
const STATUS_ERROR = 'error';

// ============================================================
// Type: StatusData
// ============================================================

/**
 * Data structure of GRAPHIFY-Status.json
 *
 * @typedef {Object} StatusData
 * @property {string} sourceFile — Source file path to be graphed
 * @property {string} graphFile — Output graph file path
 * @property {number} currentStep — Current step number
 * @property {Object<string, string>} steps — State map for Steps 0-5 (keys are strings "0"-"5")
 */

// ============================================================
// Core Functions
// ============================================================

/**
 * Parses command line arguments
 *
 * @returns {{ statusPath: string, subcommand: string, stepNumber: number|null }}
 * @throws {Error} If arguments are invalid
 */
// [::TICKET::] PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-313 --for-spec --no-implementation-order`.
function parseArguments() {
  const args = process.argv.slice(2);

  // --help option
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    printUsage();
    process.exit(0);
  }

  // Minimum arguments: --graphify-status=<path> subcommand [N]
  if (args.length < 2) {
    throw new Error(
      'Insufficient arguments.\n' +
      '  Usage: update-step-status.js --graphify-status=<path>|--status=<path> <subcommand> [N]'
    );
  }

  // Parse --graphify-status=<path> or --status=<path>
  const statusFlag = args[0];
  if (!statusFlag.startsWith(FLAG_GRAPHIFY_STATUS) && !statusFlag.startsWith(FLAG_ALIAS_STATUS)) {
    throw new Error(
      'First argument must be --graphify-status=<path> or --status=<path>.\n' +
      `  Actual value: ${statusFlag}`
    );
  }
  const statusPath = statusFlag.split('=', 2)[1];
  if (!statusPath) {
    throw new Error(
      'Path is empty. Specify a valid path for --graphify-status=<path> or --status=<path>.'
    );
  }

  const subcommand = args[1];

  // Validate subcommand
  if (!ALLOWED_SUBCOMMANDS.includes(subcommand)) {
    throw new Error(
      `Unknown subcommand: ${subcommand}`
    );
  }

  // Read step-number (required for all subcommands except status/cleanup/backup/begin-run)
  let stepNumber = null;
  if (subcommand !== 'status' && subcommand !== 'cleanup' && subcommand !== 'backup' && subcommand !== 'begin-run') {
    if (args.length < 3) {
      throw new Error(
        `Subcommand "${subcommand}" requires a step number.`
      );
    }
    stepNumber = parseInt(args[2], 10);
    if (isNaN(stepNumber)) {
      throw new Error(
        `Step number is not a number: ${args[2]}`
      );
    }
  }

  const audit = args.includes('--audit');
  const runIdFlag = args.find((entry) => entry.startsWith('--run-id='));
  const runId = runIdFlag === undefined ? null : runIdFlag.slice('--run-id='.length);

  return { statusPath, subcommand, stepNumber, audit, runId };
}

/**
 * Reads GRAPHIFY-Status.json. Returns default state if file does not exist.
 *
 * @param {string} statusPath — Path to the status file
 * @returns {StatusData} Parsed status data
 */
function readStatus(statusPath) {
  if (!fs.existsSync(statusPath)) {
    return createDefaultStatus(statusPath);
  }

  const raw = fs.readFileSync(statusPath, 'utf8');
  const data = JSON.parse(raw);

  // Basic validation of loaded data (check required fields)
  if (!data.sourceFile || !data.graphFile || typeof data.currentStep !== 'number' || !data.steps) {
    throw new Error(
      `${statusPath} has invalid format. sourceFile / graphFile / currentStep / steps are required.`
    );
  }

  return data;
}

/**
 * Generates default status data
 *
 * Extracts basename from the filename suffix and reverse-calculates sourceFile (.md) and graphFile (-GRAPH.json).
 * Supported suffixes:
 *   - GRAPHIFY: *-GRAPHIFY-Status.json → -GRAPHIFY is NOT removed from basename (for correct reverse calculation)
 *   - BOUNDIFY: *-BOUNDIFY-Status.json → -BOUNDIFY is NOT removed from basename
 *
 * @param {string} statusPath — Path to the status file
 * @returns {StatusData} Default status
 */
// [::TICKET::] PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-313 --for-spec --no-implementation-order`.
function createDefaultStatus(statusPath) {
  const dir = path.dirname(statusPath);
  const filename = path.basename(statusPath);

  // Remove known suffixes from filename to obtain basename
  const GRAPHIFY_SUFFIX = '-GRAPHIFY-Status.json';
  const BOUNDIFY_SUFFIX = '-BOUNDIFY-Status.json';
  let basename = filename;
  if (filename.endsWith(GRAPHIFY_SUFFIX)) {
    basename = filename.slice(0, -GRAPHIFY_SUFFIX.length);
  } else if (filename.endsWith(BOUNDIFY_SUFFIX)) {
    basename = filename.slice(0, -BOUNDIFY_SUFFIX.length);
  }

  // sourceFile: reverse-calculate original source file path from basename
  const sourceFile = toHomeRelative(path.resolve(dir, basename + '.md'));
  const graphFile = toHomeRelative(path.resolve(dir, basename + '-GRAPH.json'));

  const steps = {};
  for (let i = MIN_STEP; i <= MAX_STEP; i++) {
    steps[String(i)] = STATUS_PENDING;
  }

  return {
    sourceFile,
    graphFile,
    currentStep: MIN_STEP,
    steps,
    generation: 0,
    runs: 0,
    runId: null,
    lastOutputDigest: null,
    coverage: null,
  };
}

/**
 * Validates that the step number is within the range 0-5
 *
 * @param {number} n — Step number to validate
 * @returns {boolean} true if the step number is valid
 */
function validateStepNumber(n) {
  return Number.isInteger(n) && n >= MIN_STEP && n <= MAX_STEP;
}

/**
 * start-step <N>: Sets Step N to running state
 *
 * @param {StatusData} status — Status data to update
 * @param {number} n — Step number to start
 */
// [::TICKET::] PX-366, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-366|PX-484) --for-spec --no-implementation-order`.
function assertStepOrder(status, n) {
  const missing = [];
  for (let i = MIN_STEP; i < n; i += 1) {
    if (status.steps[String(i)] !== STATUS_DONE) missing.push(String(i));
  }
  if (missing.length === 0) return;
  emitDiagnostic({
    code: 'GRAPHIFY_STEPS_INCOMPLETE',
    problem: `step ${n} cannot start: ${missing.join(', ')} are not done`,
    cause: `the earlier step transitions were not completed; currentStep=${String(status.currentStep ?? 'absent')}`,
    why: 'the stage acceptance requires every recorded step to be done before the stage may advance',
    remedy: `run reset-to-step ${missing[0]} and complete ${missing.join(', ')}, then rerun /graphify-rfc`,
    recheck: 'update-step-status.js status reports every step done and the final end-step exits 0',
  });
  process.exit(1);
}

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function executeStartStep(status, n) {
  assertStepOrder(status, n);
  status.steps[String(n)] = STATUS_RUNNING;
  status.currentStep = n;
  logLine(`Step ${n}  started. Status: ${STATUS_RUNNING}.`);
}

/**
 * end-step <N>: Sets Step N to completed state
 *
 * After completion, currentStep advances to N+1.
 * When Step 5 completes, currentStep becomes 6 (indicating all steps complete).
 *
 * @param {StatusData} status — Status data to update
 * @param {number} n — Step number to complete
 */
// [::TICKET::] PX-313, PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-313|PX-366) --for-spec --no-implementation-order`.
function executeBeginRun(status, runId) {
  const next = beginRun(status, runId ?? `${Date.now()}-${process.pid}`);
  Object.assign(status, next);
  if (require.main === module) recordRunHistory('start', RUN_HISTORY);
  logLine(JSON.stringify({ runs: status.runs, runId: status.runId }));
}

/**
 * end-step <N>: Sets Step N to done state
 *
 * After completion, currentStep advances to N+1.
 * When Step 5 completes, currentStep becomes 6 (indicating all steps complete).
 * A run that recorded a runId also completes its generation from the output digest.
 *
 * @param {StatusData} status — Status data to update
 * @param {number} n — Step number to complete
 * @param {{ audit?: boolean }} [options]
 */
// [::TICKET::] PX-313, PX-366, PX-377, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-313|PX-366|PX-377|PX-484) --for-spec --no-implementation-order`.
function executeEndStep(status, n, { audit = false } = {}) {
  assertStepOrder(status, n);
  status.steps[String(n)] = STATUS_DONE;
  status.currentStep = n + 1;
  if (n >= MAX_STEP && status.runId !== null && status.runId !== undefined) {
    const filePath = fromHomeRelative(status.graphFile);
    const graphDigest = outputDigest(filePath);
    const result = completeGeneration(status, {
      outputDigest: graphDigest,
      coverage: coverageFor('graphify', filePath),
      audit,
    });
    if (!result.ok) {
      throw new Error(`${result.code}: the stage generation was not written`);
    }
    Object.assign(status, result.status);
    if (!audit) {
      Object.assign(status, recordStageReceipt(status, {
        stage: 'graphify',
        rfcPath: fromHomeRelative(status.sourceFile),
        outputPath: filePath,
        outputDigest: graphDigest,
        gateVerdicts: collectStageGateVerdicts(status),
      }));
    }
  }
  if (n >= MAX_STEP) {
    if (require.main === module) recordRunHistory('finish', { ...RUN_HISTORY, status: 'COMPLETE' });
    logLine(`Step ${n}  completed. All steps completed.`);
  } else {
    logLine(`Step ${n}  completed. Status: ${STATUS_DONE}. Next: Step ${n + 1} .`);
  }
}

/**
 * fail-step <N>: Sets Step N to error state
 *
 * Does not change currentStep (keeps position to allow resumption).
 *
 * @param {StatusData} status — Status data to update
 * @param {number} n — Step number that encountered an error
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function executeFailStep(status, n) {
  status.steps[String(n)] = STATUS_ERROR;
  // Does not change currentStep
  logLine(`Step ${n}  terminated abnormally. Status: ${STATUS_ERROR}. currentStep is ${status.currentStep}. Check the error, fix the issue, then re-run with reset-to-step ${n}.`);
}

/**
 * reset-to-step <N>: Resets to Step N
 *
 * Sets all steps greater than N (N+1 to 5) back to pending.
 * Does not change the status of N itself (allows re-execution while preserving N's content).
 *
 * @param {StatusData} status — Status data to update
 * @param {number} n — Step number to reset to
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function executeResetToStep(status, n) {
  for (let i = n + 1; i <= MAX_STEP; i++) {
    status.steps[String(i)] = STATUS_PENDING;
  }
  status.currentStep = n;
  logLine(`Step ${n} . Reset to Step ${n}. Steps after Step ${n}. Re-run the command for Step `);
}

/**
 * status: Outputs current status data as formatted JSON to stdout
 *
 * @param {StatusData} status — Status data to output
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function executeStatus(status) {
  logLine(JSON.stringify(status, null, 2));
}

/**
 * cleanup: Removes all known temporary files (idempotent)
 *
 * Targets:
 * - $graphFile.bak (same directory as graphFile)
 * - CWD temp files: _temp_nodes.json / _temp_edges.json / _patch.json
 *   / _remove_edges.json / _add_edges.json / _fix_graph_hints.json
 *
 * This function is idempotent. It is safe to run multiple times; if files do not exist,
 * it completes normally without deleting anything.
 *
 * @param {StatusData} status — Status data (used to obtain graphFile)
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function executeCleanup(status) {
  const removed = [];

  // .bak file (same directory as graph file)
  const bakPath = status.graphFile + '.bak';
  try {
    if (fs.existsSync(bakPath)) {
      fs.unlinkSync(bakPath);
      removed.push(bakPath);
    }
  } catch (_) { /* Deletion race etc. — ignore and continue */ }

  // CWD temp files
  const cwd = process.cwd();
  const tempFiles = [
    '_temp_nodes.json',
    '_temp_edges.json',
    '_patch.json',
    '_remove_edges.json',
    '_add_edges.json',
    '_fix_graph_hints.json',
  ];
  for (const fileName of tempFiles) {
    const filePath = path.join(cwd, fileName);
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        removed.push(fileName);
      }
    } catch (_) { /* Same as above */ }
  }

  if (removed.length > 0) {
    logLine(`cleanup: ${removed.join(', ')} deleted.`);
  } else {
    logLine('cleanup: No temporary files to delete.');
  }
}

/**
 * backup: Creates a backup of graphFile (idempotent)
 *
 * Removes old .bak file if it exists, then copies graphFile to graphFile.bak.
 * Used by verify-graph-integrity.js with the --graph-before argument for regression checking.
 *
 * @param {StatusData} status — Status data (used for graphFile)
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function executeBackup(status) {
  const bakPath = status.graphFile + '.bak';
  try {
    if (fs.existsSync(bakPath)) {
      fs.unlinkSync(bakPath);
    }
    fs.copyFileSync(status.graphFile, bakPath);
    logLine(`backup: ${status.graphFile} → ${bakPath}`);
  } catch (err) {
    exitWithError(
      `Backup creation failed: ${err.message}`,
      `graphFile=${status.graphFile}`,
      'Check disk space and write permissions.'
    );
  }
}

// ============================================================
// File I/O
// ============================================================

/**
 * Write file atomically using temp file + rename
 *
 * Even if the process crashes mid-write, the .tmp file is left behind
 * but the original file remains uncorrupted, because rename is an OS-level atomic operation.
 *
 * @param {string} targetPath — Path to the target file
 * @param {string} data — Data to write (UTF-8 string)
 */
function atomicWrite(targetPath, data) {
  const tmpPath = targetPath + '.tmp.' + process.pid;
  fs.writeFileSync(tmpPath, data, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

// ============================================================
// Utilities
// ============================================================

/**
 * Outputs error info in 3-section template to stderr and exits the process
 *
 * @param {string} message — What happened
 * @param {string} reason — Why it happened
 * @param {string} action — Next action to take
 */
function exitWithError(message, reason, action) {
  console.error('[ERROR] ' + message);
  console.error('Cause: ' + reason);
  console.error('Action: ' + action);
  process.exit(1);
}

/**
 * Displays usage instructions
 */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function printUsage() {
  logLine(`
update-step-status.js — GRAPHIFY-Status.json / BOUNDIFY-Status.json management

Usage:
  node update-step-status.js --graphify-status=<path>|--status=<path> <subcommand> [N]
  node update-step-status.js --help

Flags:
  --graphify-status=<path>  Path to GRAPHIFY-Status.json (legacy format)
  --status=<path>           Alias for the above (used generically by boundify etc.)

Subcommands:
  start-step <N>    Start Step N (running, currentStep=N)
  end-step <N>      Finish Step N normally (done, currentStep=N+1)
  fail-step <N>     Fail Step N abnormally (error, currentStep unchanged)
  reset-to-step <N> Reset to Step N (set N+1 through 5 to pending)
  status            Output current state as formatted JSON
  cleanup           Delete all known temporary files (idempotent)
  backup            Create .bak file of graphFile (for regression checking)

Step numbers: ${MIN_STEP} to ${MAX_STEP}
`);
}

// ============================================================
// Entry Point
// ============================================================

/**
 * Main processing: parse arguments, dispatch subcommand, write file
 */
// [::TICKET::] PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-313 --for-spec --no-implementation-order`.
function main() {
  let parsed;

  // Step 1: Parse arguments
  try {
    parsed = parseArguments();
  } catch (parseError) {
    exitWithError(
      `Argument parse failed: ${parseError.message}`,
      'Command-line argument format is invalid.',
      'Use --help to check usage, then re-run with correct arguments.'
    );
  }

  const { statusPath, subcommand, stepNumber, audit, runId } = parsed;

  // Step 2: Read status file (or default state if not found)
  let status;
  try {
    status = readStatus(statusPath);
  } catch (readError) {
    exitWithError(
      `Failed to read status file: ${readError.message}`,
      `File path: ${statusPath}`,
      'Verify the file exists and is valid JSON.'
    );
  }

  // Step 3: Execute subcommand
  try {
    switch (subcommand) {
      case 'begin-run':
        executeBeginRun(status, runId);
        break;

      case 'start-step':
        if (!validateStepNumber(stepNumber)) {
          exitWithError(
            `Step number out of range: ${stepNumber}`,
            `Step number must be an integer between ${MIN_STEP} and ${MAX_STEP}. `,
            `Specify an integer in the range ${MIN_STEP} to ${MAX_STEP}.`
          );
        }
        executeStartStep(status, stepNumber);
        break;

      case 'end-step':
        if (!validateStepNumber(stepNumber)) {
          exitWithError(
            `Step number out of range: ${stepNumber}`,
            `Step number must be an integer between ${MIN_STEP} and ${MAX_STEP}. `,
            `Specify an integer in the range ${MIN_STEP} to ${MAX_STEP}.`
          );
        }
        executeEndStep(status, stepNumber, { audit });
        break;

      case 'fail-step':
        if (!validateStepNumber(stepNumber)) {
          exitWithError(
            `Step number out of range: ${stepNumber}`,
            `Step number must be an integer between ${MIN_STEP} and ${MAX_STEP}. `,
            `Specify an integer in the range ${MIN_STEP} to ${MAX_STEP}.`
          );
        }
        executeFailStep(status, stepNumber);
        break;

      case 'reset-to-step':
        if (!validateStepNumber(stepNumber)) {
          exitWithError(
            `Step number out of range: ${stepNumber}`,
            `Step number must be an integer between ${MIN_STEP} and ${MAX_STEP}. `,
            `Specify an integer in the range ${MIN_STEP} to ${MAX_STEP}.`
          );
        }
        executeResetToStep(status, stepNumber);
        break;

      case 'status':
        executeStatus(status);
        process.exit(0);
        // status exits without writing to file

      case 'backup':
        executeBackup(status);
        process.exit(0);
        // backup exits without writing to file

      case 'cleanup':
        executeCleanup(status);
        process.exit(0);
        // cleanup exits without writing to file

      default:
        // Already validated in parseArguments, so this path should never be reached
        exitWithError(
          `Unknown subcommand: ${subcommand}`,
          'start-step / end-step / fail-step / reset-to-step / status / cleanup . Specify one of: ',
          'Re-run with a valid subcommand name.'
        );
    }
  } catch (execError) {
    exitWithError(
      `Error occurred during subcommand execution: ${execError.message}`,
      'Subcommand arguments are invalid or an internal error occurred.',
      'Check the error message and re-run with correct arguments.'
    );
  }

  // Step 4: Atomic write
  // Only subcommands other than "status" update the file
  try {
    atomicWrite(statusPath, JSON.stringify(status, null, 2));
  } catch (writeError) {
    exitWithError(
      `Failed to write status file: ${writeError.message}`,
      `File path: ${statusPath}`,
      'Check disk space and write permissions.'
    );
  }
}

// Only call main() when executed directly
if (require.main === module) {
  main();
}

module.exports = {
  parseArguments,
  readStatus,
  createDefaultStatus,
  validateStepNumber,
  executeStartStep,
  executeEndStep,
  executeBeginRun,
  executeFailStep,
  executeResetToStep,
  executeStatus,
  executeCleanup,
  executeBackup,
  atomicWrite,
  MIN_STEP,
  MAX_STEP,
  ALLOWED_SUBCOMMANDS,
  FLAG_GRAPHIFY_STATUS,
  FLAG_ALIAS_STATUS,
  STATUS_PENDING,
  STATUS_RUNNING,
  STATUS_DONE,
  STATUS_ERROR,
};
