'use strict';

/**
 * The hook runner must prefer the hook that lives beside it.
 *
 * A project runs its own `.claude/scripts/hooks` tree. When another plugin is active,
 * CLAUDE_PLUGIN_ROOT names that plugin. Resolving the project's hook against the foreign
 * root reports the hook missing and silently fails open, so a local script must win.
 *
 * @verifies C001
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const RUNNER = path.resolve(__dirname, '../../scripts/hooks/run-with-flags.js');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function withProject(run) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-root-'));
  try {
    return run(project);
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function installHook(root, body) {
  const scriptsDir = path.join(root, '.claude', 'scripts');
  const hookDir = path.join(scriptsDir, 'hooks');
  fs.mkdirSync(hookDir, { recursive: true });
  fs.cpSync(path.resolve(__dirname, '../../scripts/lib'), path.join(scriptsDir, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(hookDir, 'probe.js'), body);
  return hookDir;
}

describe('run-with-flags root resolution', () => {
  test('a local hook wins over a foreign CLAUDE_PLUGIN_ROOT', () => {
    withProject((project) => {
      const hookDir = installHook(project, "require('fs').writeFileSync(process.env.PROBE, 'local')\n");
      fs.copyFileSync(RUNNER, path.join(hookDir, 'run-with-flags.js'));
      const foreign = path.join(project, 'foreign');
      installHook(foreign, "require('fs').writeFileSync(process.env.PROBE, 'plugin')\n");
      const marker = path.join(project, 'marker.txt');

      const run = spawnSync(
        process.execPath,
        [path.join(hookDir, 'run-with-flags.js'), 'probe', '.claude/scripts/hooks/probe.js', ''],
        {
          env: { ...process.env, CLAUDE_PLUGIN_ROOT: foreign, PROBE: marker },
          input: '{}',
          encoding: 'utf8',
        },
      );

      assert.equal(run.status, 0, run.stderr);
      assert.equal(fs.readFileSync(marker, 'utf8'), 'local');
    });
  });

  test('an absent local hook still resolves against CLAUDE_PLUGIN_ROOT', () => {
    withProject((project) => {
      const hookDir = installHook(project, '// placeholder\n');
      fs.copyFileSync(RUNNER, path.join(hookDir, 'run-with-flags.js'));
      // The project runner exists, but this hook does not; the plugin copy must win.
      fs.rmSync(path.join(hookDir, 'probe.js'));
      const foreign = path.join(project, 'foreign');
      installHook(foreign, "require('fs').writeFileSync(process.env.PROBE, 'plugin')\n");
      const marker = path.join(project, 'marker.txt');

      const run = spawnSync(
        process.execPath,
        [path.join(hookDir, 'run-with-flags.js'), 'probe', '.claude/scripts/hooks/probe.js', ''],
        {
          env: { ...process.env, CLAUDE_PLUGIN_ROOT: foreign, PROBE: marker },
          input: '{}',
          encoding: 'utf8',
        },
      );

      assert.equal(run.status, 0, run.stderr);
      assert.equal(fs.readFileSync(marker, 'utf8'), 'plugin');
    });
  });
});
