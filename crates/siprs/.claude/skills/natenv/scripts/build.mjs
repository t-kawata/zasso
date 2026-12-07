// Build orchestration. One target, one product; native only.

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export function buildArgs({ target, product, revision }) {
  return ['--target', target, '--product', product, '--revision', revision];
}

export function recordProvenance({ target, emulation, provenance, artifact }) {
  return {
    schema: 'natenv-build/v1',
    target,
    emulation,
    source_sha: provenance.sourceSha,
    lock_hash: provenance.lockHash,
    toolchain: provenance.toolchain,
    artifact_path: artifact.path,
    artifact_hash: artifact.hash,
  };
}

export function buildTarget({ target, product, revision, runner, skillRoot = null }) {
  if (!target?.running) return { action: 'block', reason: 'TARGET_STOPPED' };
  const script = skillRoot ? join(skillRoot, 'natenv', 'build', 'build-product.sh') : 'build-product.sh';
  return { action: 'continue', result: runner(script, buildArgs({ target: target.id, product, revision })) };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const option = (name) => {
    const index = process.argv.indexOf(name);
    return index === -1 ? null : process.argv[index + 1];
  };
  const target = option('--target');
  const product = option('--product');
  if (!target || !product) {
    process.stderr.write('usage: build.mjs --target ID --product NAME [--revision REV]\n');
    process.exitCode = 2;
  } else {
    const configured = process.env.NATENV_BUILD_COMMAND;
    const runner = configured
      ? (script, args) => {
        const result = spawnSync(configured, [...args, script], { encoding: 'utf8' });
        return { exitCode: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
      }
      : () => ({ exitCode: 4, stdout: '', stderr: 'NOT_RUN: NATENV_BUILD_COMMAND' });
    const result = buildTarget({
      target: { id: target, running: option('--running') !== 'false' },
      product,
      revision: option('--revision') ?? 'HEAD',
      runner,
    });
    process.stdout.write(`${JSON.stringify({ schema: 'natenv-build/v1', ...result })}\n`);
    process.exitCode = result.action === 'block' || result.result?.exitCode !== 0 ? 4 : 0;
  }
}
