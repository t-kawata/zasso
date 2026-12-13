#!/usr/bin/env node
/**
 * workspacify-order — the implementation order of a workspacify workspace, in the terminal.
 *
 * The stage-1 dependency DAG is the build order, not the implementation order. The
 * artifact-derived implementation order (sequences, step contracts and boundary contracts)
 * is shown when the sidecar is fresh, or when the artifact and views yield an unambiguous
 * derivation. When neither exists the display is the build order and says so; an
 * ambiguous derivation is refused rather than shown. The two are separate concepts and
 * the build order is preserved beside the implementation order.
 *
 * Usage:
 *   node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-order/run.mjs"
 *   node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-order/run.mjs" <path-to-RFC-SEED.md>
 *
 * Run from the workspace root. With no argument the root is found by walking up from the
 * current directory; with one argument it is found by walking up from that seed, and the
 * package the seed belongs to is marked in the plan and expanded below it.
 *
 * `--record` is the only flag: a command that executes this view passes it to record the run
 * in the fitness layer. A human viewing the order omits it, so looking at the plan leaves no
 * trace. Otherwise one input says what to show and where, and the workspace says everything
 * else. stdout is the picture and nothing else; a failure writes one line to stderr and exits
 * non-zero without having printed a partial plan.
 */
// [::TICKET::] PX-327 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-327 --for-spec --no-implementation-order`.
import { dirname, resolve } from 'node:path';

import { ERROR_PREFIX, WorkspacifyOrderError } from './lib/errors.mjs';
import { loadWorkspace, resolveWorkspaceRoot } from './lib/workspace.mjs';
import { buildModel, focusPackage } from './lib/levels.mjs';
import { render } from './lib/render.mjs';
import { recordFinish, recordStart } from '../conver/run-history.js';
import { GUARD_MODES, resolveGuardMode, runStageContract } from '../conver/assist/lib/cycle-contract.mjs';

const EXIT_OK = 0;
const EXIT_FAILURE = 1;

/** At most one seed path, because a plan can mark one directory at a time. */
const MAXIMUM_ARGUMENTS = 1;

/** The one flag: a command execution opts in to history, a human view stays silent. */
const RECORD_FLAG = '--record';

/**
 * Resolve the workspace, derive the order, and write the picture.
 *
 * @param {string[]} argv — zero arguments or one seed path
 * @returns {number} the process exit code
 */
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
// [::TICKET::] PX-323, PX-366, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-323|PX-366|PX-506)' --for-spec --no-implementation-order`.
function renderImplementationOrder(argv) {
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
  if (argv.length > MAXIMUM_ARGUMENTS) {
    throw new WorkspacifyOrderError(
      `this command takes no argument or one seed path, and received ${argv.length}`,
      { artefact: 'argument' },
    );
  }

  const startDirectory = argv.length === 0 ? process.cwd() : dirname(resolve(argv[0]));
  const root = resolveWorkspaceRoot(startDirectory);
  const loaded = loadWorkspace(root);

  // The cycle contract runs before the plan is rendered or recorded. Off is the
  // default and reads nothing; enforce refuses before any partial plan reaches stdout.
  const guardMode = resolveGuardMode();
  if (guardMode !== GUARD_MODES.OFF) {
    const contract = runStageContract({
      workspaceRoot: root,
      stage: 'workspacify',
      mode: guardMode,
      writeReport: true,
    });
    if (guardMode === GUARD_MODES.ENFORCE && contract.verdict === 'blocked') {
      const detail = contract.findings[0]?.why ?? 'the workspace graph has a cycle';
      throw new WorkspacifyOrderError(`cycle guard blocked the workspace order: ${detail}`, { artefact: 'cycle' });
    }
  }

  // The focus is settled before the model is built, so a seed that names nothing fails
  // before any work is spent and long before anything could reach stdout.
  const focusPackageId =
    argv.length === 0
      ? null
      : focusPackage({ root, seedPath: argv[0], packages: loaded.treeManifest.workspace.packages }).id;

  const model = buildModel({ root, ...loaded });
  process.stdout.write(render(model, focusPackageId));
  return EXIT_OK;
}

const ARGUMENTS = process.argv.slice(2).filter((argument) => argument !== RECORD_FLAG);
const RECORDS_RUN = process.argv.slice(2).includes(RECORD_FLAG);
const HISTORY = {
  cwd: ARGUMENTS.length === 0 ? process.cwd() : dirname(resolve(ARGUMENTS[0])),
  command: 'workspacify-order',
  stage: 'educe',
};

if (RECORDS_RUN) recordStart(HISTORY);
try {
  process.exitCode = renderImplementationOrder(ARGUMENTS);
  if (RECORDS_RUN) recordFinish({ ...HISTORY, status: 'COMPLETE' });
} catch (error) {
  if (RECORDS_RUN) recordFinish({ ...HISTORY, status: 'BLOCKED_PREREQUISITE' });
  if (error instanceof WorkspacifyOrderError) {
    process.stderr.write(`${ERROR_PREFIX} ${error.message}\n`);
    process.exitCode = EXIT_FAILURE;
  } else {
    throw error;
  }
}
