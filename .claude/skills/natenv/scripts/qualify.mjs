// NAT qualification profiles and finite fixtures.

import { join } from 'node:path';

const AXES = ['mapping', 'filtering', 'lifetime', 'port', 'hairpin', 'tcp'];

export function qualifyProfile({ profile, observations = {} }) {
  const axes = Object.fromEntries(AXES.map((axis) => [axis, observations[axis] ?? null]));
  return { schema: 'natenv-qualify/v1', profile, axes };
}

export function applyFixture({ runner, skillRoot, fixture }) {
  const script = join(skillRoot, 'natenv', 'tests', 'nat-qualification.sh');
  return runner(script, [
    '--namespace', fixture.namespace,
    '--fixture', fixture.file,
    '--source', fixture.source,
    '--wan-ip', fixture.wanIp,
    'apply',
  ]);
}

export function resetFixture({ runner, skillRoot, namespace }) {
  const script = join(skillRoot, 'natenv', 'tests', 'nat-qualification.sh');
  return runner(script, ['--namespace', namespace, 'reset']);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const profileIndex = process.argv.indexOf('--profile');
  const profile = profileIndex === -1 ? null : process.argv[profileIndex + 1];
  if (!profile) {
    process.stderr.write('usage: qualify.mjs --profile ID\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(`${JSON.stringify(qualifyProfile({ profile }))}\n`);
    process.exitCode = 0;
  }
}
