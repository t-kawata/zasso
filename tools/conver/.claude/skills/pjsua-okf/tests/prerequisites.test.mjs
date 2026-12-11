import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const PAGES = join(SKILL, 'okf/pages/pjsua-ops');
const CLI = join(SKILL, 'dist/skill.mjs');

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(match, 'frontmatter is absent');
  const fields = {};
  let key = null;
  for (const line of match[1].split('\n')) {
    const entry = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (entry) {
      key = entry[1];
      fields[key] = entry[2].trim();
    }
  }
  return fields;
}

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd: SKILL, encoding: 'utf8' });
}

test('every non-preamble concept declares a prerequisite', () => {
  for (const file of readdirSync(PAGES)) {
    if (!file.endsWith('.md') || file === 'index.md' || file === 'preamble.md') continue;
    const fields = frontmatter(readFileSync(join(PAGES, file), 'utf8'));
    assert.match(fields['x-requires'] ?? '', /pages\/pjsua-ops\//, file);
  }
});

test('the last concept closure is transitive and reaches the preamble', () => {
  const result = run(['required', '--entry', 'pages/pjsua-ops/9-ready-to-use-cfg-templates-execution-patterns', '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  const closure = JSON.parse(result.stdout);
  assert.ok(closure.required.includes('pages/pjsua-ops/preamble'));
  assert.ok(closure.required.includes('pages/pjsua-ops/1-environment-build-specs-permissions-macos-traps'));
  assert.ok(closure.required.length >= 10, `closure is too small: ${closure.required.length}`);
  assert.equal(closure.cycles.length, 0);
});
