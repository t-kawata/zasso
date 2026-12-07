// One graceful stop. State is preserved. No purge.
//
// A GUI-side power-on can race the guest shutdown, so the stop is complete only
// when the managed VM paths are absent from Fusion's running list.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const home = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');
const vmrun = process.env.FIVEOS_VMRUN || '/Applications/VMware Fusion.app/Contents/Library/vmrun';
const DEFAULT_SETTLE_MS = 500;
const DEFAULT_DOWN_TIMEOUT_SECONDS = 900;
const DEFAULT_DOWN_MAX_SECONDS = 600;
const configuredSettle = Number(process.env.FIVEOS_DOWN_SETTLE_MS ?? DEFAULT_SETTLE_MS);
const settleMs = Number.isFinite(configuredSettle) ? configuredSettle : DEFAULT_SETTLE_MS;
const configuredTimeout = Number(process.env.FIVEOS_DOWN_TIMEOUT_SECONDS ?? DEFAULT_DOWN_TIMEOUT_SECONDS);
const downTimeoutMs = (Number.isFinite(configuredTimeout) ? configuredTimeout : DEFAULT_DOWN_TIMEOUT_SECONDS) * 1000;
const downMaxSeconds = process.env.FIVEOS_DOWN_MAX_SECONDS ?? String(DEFAULT_DOWN_MAX_SECONDS);

function run(args) {
  const result = spawnSync('bash', [join(assets, '5os-down.sh'), ...args], {
    encoding: 'utf8',
    timeout: downTimeoutMs,
    env: process.env,
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: (result.stderr ?? '').slice(-2000) };
}

function waitBeforeListing() {
  if (settleMs > 0) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, settleMs);
  }
}

function managedVmPaths() {
  const manifestPath = join(home, 'state', 'manifest.json');
  if (!existsSync(manifestPath)) return [];
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    return [manifest.vms?.windows?.path, manifest.vms?.ubuntu?.path].filter(Boolean);
  } catch {
    return [];
  }
}

function runningVms() {
  const result = spawnSync(vmrun, ['-T', 'fusion', 'list'], { encoding: 'utf8', timeout: 60000 });
  if (result.status !== 0) return null;
  return result.stdout.split('\n').slice(1).map((line) => line.trim()).filter(Boolean);
}

function residualVms(running, managed) {
  const canonical = (value) => value.normalize('NFC');
  const runningSet = new Set(running.map(canonical));
  return managed.filter((path) => runningSet.has(canonical(path)));
}

const stopArgs = ['--noninteractive', '--graceful-stop', '--max-seconds', downMaxSeconds];
const managed = managedVmPaths();

function measureResidual() {
  if (managed.length === 0) return { residual: [], verification: 'no-manifest' };
  waitBeforeListing();
  const running = runningVms();
  if (running === null) return { residual: [], verification: 'unavailable' };
  return { residual: residualVms(running, managed), verification: 'ok' };
}

let stop = run(stopArgs);
let recovered = false;
let measured = measureResidual();
let residual = measured.residual;
let verification = measured.verification;

if (stop.status === 0 && verification === 'ok' && residual.length > 0) {
  stop = run(stopArgs);
  measured = measureResidual();
  residual = measured.residual;
  verification = measured.verification;
  recovered = verification === 'ok' && residual.length === 0;
} else if (stop.status !== 0) {
  // The lifecycle timed out or failed; measure the truth instead of assuming
  // the residual is empty just because verification did not run.
  verification = stop.status === null ? 'timeout' : 'incomplete';
  if (measured.verification === 'unavailable' || measured.verification === 'no-manifest') {
    verification = measured.verification;
  }
}

const stopped = stop.status === 0 && residual.length === 0;
const action = stopped ? 'done' : stop.status === 7 ? 'wait' : 'incomplete';
const status = action === 'done' ? null : run(['--status']);

process.stdout.write(`${JSON.stringify({
  schema: 'fiveos-down-step/v1',
  action,
  exitCode: stop.status,
  residual,
  recovered,
  verification,
  stderr: stop.stderr,
  status,
})}\n`);
