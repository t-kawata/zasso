'use strict';

/**
 * Owner metadata preflight for condensation.
 *
 * A workflow may refresh only metadata that an owner proves is mechanically
 * derived: the formula ledger digests when every row matches the current spec
 * and RFC, and the smooth status/receipt when the frozen chain is intact.
 * Semantic formula drift and a broken chain are reported without a write.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const SCRIPTS_ROOT = path.resolve(__dirname, '..', '..');
const FORMULA_SIDECAR_NAME = 'RFC-FORMULAS.json';

let smoothVerdictModule = null;
let refreshModule = null;

function modulePath(relative) {
  return pathToFileURL(path.join(SCRIPTS_ROOT, relative)).href;
}

async function loadSmoothVerdict() {
  if (smoothVerdictModule === null) {
    smoothVerdictModule = await import(modulePath('sequences-slice/lib/smooth-verdict.mjs'));
  }
  return smoothVerdictModule;
}

async function loadRefreshLedgerDigests() {
  if (refreshModule === null) {
    refreshModule = await import(modulePath('spec-formula/refresh-ledger-digests.mjs'));
  }
  return refreshModule;
}

async function defaultVerifyChain(workspaceRoot) {
  const { verifyChain } = await import(modulePath('regeneration/lib/chain.mjs'));
  return verifyChain(workspaceRoot);
}

async function defaultRefreshLedgerDigests(input) {
  const { refreshLedgerDigests } = await loadRefreshLedgerDigests();
  return refreshLedgerDigests(input);
}

async function defaultVerifySmoothReceipt(packageDir) {
  const { verifySmoothReceipt } = await loadSmoothVerdict();
  return verifySmoothReceipt(packageDir);
}

async function defaultWriteSmoothVerdict(packageDir) {
  const { verifySmoothVerdict } = await loadSmoothVerdict();
  return verifySmoothVerdict({ packageDir, writeReceipt: true });
}

function defaultRunSmoothOwner(workspaceRoot) {
  const script = path.join(SCRIPTS_ROOT, 'smooth-sequences', 'run.mjs');
  const result = spawnSync(process.execPath, [script, workspaceRoot], {
    cwd: workspaceRoot,
    encoding: 'utf8',
  });
  if (result.status === 0) return { ok: true, exitCode: 0, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  const detail = (result.stderr || result.stdout || '').trim();
  return {
    ok: false,
    exitCode: result.status,
    findings: detail.length > 0 ? detail.split('\n').map((line) => line.trim()).filter(Boolean) : ['smooth-sequences/run.mjs failed'],
  };
}

function failingChainLinks(chain) {
  return (chain?.links ?? [])
    .filter((link) => link && link.ok === false)
    .map((link) => `${link.link ?? 'chain'}:${link.code ?? 'CHAIN_MISMATCH'}`);
}

/**
 * Refresh owner metadata for the given package directories before condensation.
 *
 * @param {{ workspaceRoot: string, targets: string[], services?: object }} options
 * @returns {Promise<{ ok: boolean, code?: string, findings?: string[],
 *   failures: Array<object>, report: object, chain: object|null }>}
 */
async function refreshOwnerMetadata(options) {
  const { workspaceRoot, targets, services = {} } = options;
  const verifyChain = services.verifyChain ?? defaultVerifyChain;
  const refreshLedgerDigests = services.refreshLedgerDigests ?? defaultRefreshLedgerDigests;
  const verifySmoothReceipt = services.verifySmoothReceipt ?? defaultVerifySmoothReceipt;
  const writeSmoothVerdict = services.writeSmoothVerdict ?? defaultWriteSmoothVerdict;
  const runSmoothOwner = services.runSmoothOwner ?? defaultRunSmoothOwner;

  const report = {
    formulaRefreshed: [],
    smoothRun: false,
    receiptWritten: false,
  };
  const failures = [];
  const chain = await verifyChain(workspaceRoot);

  if (chain.declared === true && chain.ok === false) {
    return {
      ok: false,
      code: 'SMOOTH_CHAIN_BROKEN',
      findings: failingChainLinks(chain),
      failures,
      report,
      chain,
    };
  }

  for (const directory of targets) {
    const sidecarPath = path.join(directory, FORMULA_SIDECAR_NAME);
    if (!fs.existsSync(sidecarPath)) continue;
    if (skipEmptySidecarWithoutLedger(directory, sidecarPath)) continue;
    const dry = await refreshLedgerDigests({ packageDir: directory, write: false });
    if (dry.ok !== true) {
      failures.push({
        directory,
        code: dry.findings?.[0]?.code ?? 'FORMULA_METADATA_FAILED',
        findings: dry.findings ?? [],
      });
      continue;
    }
    if (dry.changed === true) {
      const written = await refreshLedgerDigests({ packageDir: directory, write: true });
      if (written.ok !== true) {
        failures.push({
          directory,
          code: written.findings?.[0]?.code ?? 'FORMULA_METADATA_FAILED',
          findings: written.findings ?? [],
        });
        continue;
      }
      report.formulaRefreshed.push(directory);
    }
  }

  if (chain.declared !== true || targets.length === 0) {
    return { ok: failures.length === 0, failures, report, chain };
  }

  let staleTargets = [];
  for (const directory of targets) {
    const findings = await verifySmoothReceipt(directory);
    if (Array.isArray(findings) && findings.length > 0) staleTargets.push(directory);
  }
  if (staleTargets.length === 0) {
    return { ok: failures.length === 0, failures, report, chain };
  }

  let verdict = await writeSmoothVerdict(staleTargets[0]);
  if (verdict?.ok !== true) {
    const smooth = await runSmoothOwner(workspaceRoot);
    report.smoothRun = true;
    if (smooth?.ok !== true) {
      return {
        ok: false,
        code: 'SMOOTH_OWNER_FAILED',
        findings: smooth?.findings ?? ['smooth-sequences/run.mjs failed'],
        failures,
        report,
        chain,
      };
    }
    verdict = await writeSmoothVerdict(staleTargets[0]);
  }
  if (verdict?.ok !== true) {
    return {
      ok: false,
      code: 'SMOOTH_VERDICT_FAILED',
      findings: (verdict?.findings ?? []).map((finding) => `${finding.code} ${finding.subject ?? ''} ${finding.message ?? ''}`.trim()),
      failures,
      report,
      chain,
    };
  }
  report.receiptWritten = true;

  const remaining = [];
  for (const directory of targets) {
    const findings = await verifySmoothReceipt(directory);
    if (Array.isArray(findings) && findings.length > 0) remaining.push(...findings);
  }
  if (remaining.length > 0) {
    return {
      ok: false,
      code: 'SMOOTH_VERDICT_FAILED',
      findings: remaining.map((finding) => `${finding.code} ${finding.subject ?? ''} ${finding.message ?? ''}`.trim()),
      failures,
      report,
      chain,
    };
  }
  return { ok: failures.length === 0, failures, report, chain };
}

function skipEmptySidecarWithoutLedger(directory, sidecarPath) {
  let sidecar;
  try {
    sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
  } catch {
    return false;
  }
  if (Array.isArray(sidecar?.formulas) && sidecar.formulas.length > 0) return false;
  const rfcPath = path.join(directory, 'RFC.md');
  if (!fs.existsSync(rfcPath)) return false;
  const rfcText = fs.readFileSync(rfcPath, 'utf8');
  return !/^#{1,6}\s+Formula ledger\s*$/m.test(rfcText);
}

module.exports = {
  refreshOwnerMetadata,
  defaultRunSmoothOwner,
};
