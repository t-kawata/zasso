#!/usr/bin/env node
// repair-stage-counter.js — safe CLI for reconciling a completed stage counter.
// Dry-run by default; --apply uses the documented begin-run writer with backup,
// verification and rollback.
import path from "node:path";
import { fileURLToPath } from "node:url";

import { reconcileStageCounter } from "./stage-counter-repair.mjs";

export function parseArgs(argv = process.argv.slice(2)) {
  const options = { root: undefined, package: undefined, stage: undefined, round: undefined, apply: false };
  for (const argument of argv) {
    if (argument.startsWith("--root=")) options.root = argument.slice("--root=".length);
    else if (argument.startsWith("--package=")) options.package = argument.slice("--package=".length);
    else if (argument.startsWith("--stage=")) options.stage = argument.slice("--stage=".length);
    else if (argument.startsWith("--round=")) options.round = Number.parseInt(argument.slice("--round=".length), 10);
    else if (argument === "--apply") options.apply = true;
  }
  return options;
}

function render(result) {
  const lines = [
    "# repair-stage-counter",
    `- stage: ${result.stage ?? "-"}`,
    `- round: ${result.round ?? "-"}`,
    `- package: ${result.packageDirectory ?? "-"}`,
    `- status: ${result.statusPath ?? "-"}`,
    `- counter: ${result.before ?? "-"} -> ${result.after ?? "-"}`,
    `- applicable: ${result.applicable ? "yes" : "no"}`,
    `- applied: ${result.applied ? "yes" : "no"}`,
    `- result: ${result.reason}`,
  ];
  if (result.command !== undefined) lines.push(`- command: ${result.command}`);
  if (result.backupPath !== null && result.backupPath !== undefined) lines.push(`- backup: ${result.backupPath}`);
  if (!result.applicable && result.reason.includes("dry-run") === false) {
    lines.push("- action: stop; fix the named cause instead of editing a counter directly");
  }
  return lines.join("\n") + "\n";
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.package === undefined || options.stage === undefined || options.round === undefined) {
    process.stderr.write(
      "Usage: repair-stage-counter.js --package=<dir> --stage=<grill|graphify|boundify|split> --round=<n> [--root=<workspace>] [--apply]\n",
    );
    return 2;
  }
  const result = reconcileStageCounter({
    root: options.root,
    packageDirectory: options.package,
    stage: options.stage,
    round: options.round,
    apply: options.apply,
  });
  process.stdout.write(render(result));
  return result.ok && result.applicable ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  process.exit(main());
}
