// cli.ts — the advisor's command line and its read-only output contract.
//
// The CLI is the portable surface any harness can call. It parses a small,
// explicit grammar, runs one request, and writes only stdout unless --write
// names the advice directory.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { runAdvisor } from "./adviser.js";
import { buildAssetIndex } from "./asset-index.js";
import { runCrossing } from "./crossing.js";
import { SUPPORTED_ANGLES, SUPPORTED_PURPOSES } from "./planner.js";
import { renderJson, renderMarkdown } from "./render.js";
import type { AdvisorRequest, Angle, CrossingRequest, Purpose, Scope } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
export type ParsedArgs =
  | { readonly kind: "advice"; readonly request: AdvisorRequest }
  | { readonly kind: "crossing"; readonly crossing: CrossingRequest }
  | { readonly kind: "self-check" };

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface CliOptions {
  readonly root?: string;
  readonly out?: (text: string) => void;
  readonly err?: (text: string) => void;
}

/** Parse one --scope value. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function parseScope(value: string): Scope {
  if (value === "workspace" || value === "") return { kind: "workspace" };
  if (value.startsWith("package:")) {
    const packageId = value.slice("package:".length).trim();
    if (packageId === "") {
      throw new AdvisorError("INVALID_SCOPE", "package scope needs a package id or name");
    }
    return { kind: "package", packageId };
  }
  if (value.startsWith("file:")) {
    const filePath = value.slice("file:".length).trim();
    if (filePath === "") {
      throw new AdvisorError("INVALID_SCOPE", "file scope needs a path");
    }
    return { kind: "file", path: filePath };
  }
  if (value.startsWith("glob:")) {
    const pattern = value.slice("glob:".length).trim();
    if (pattern === "") {
      throw new AdvisorError("INVALID_SCOPE", "glob scope needs a pattern");
    }
    return { kind: "glob", pattern };
  }
  throw new AdvisorError(
    "INVALID_SCOPE",
    `invalid scope "${value}"; use workspace, package:<id>, file:<path> or glob:<pattern>`,
  );
}

/** Parse one --purpose value. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function parsePurpose(value: string): Purpose {
  if (!SUPPORTED_PURPOSES.includes(value as Purpose)) {
    throw new AdvisorError(
      "UNSUPPORTED_PURPOSE",
      `unsupported purpose "${value}"; supported: ${SUPPORTED_PURPOSES.join(", ")}`,
    );
  }
  return value as Purpose;
}

/** Parse one --angle value (comma-separated). */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function parseAngles(value: string): Angle[] {
  const angles = value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  for (const angle of angles) {
    if (!SUPPORTED_ANGLES.includes(angle as Angle)) {
      throw new AdvisorError(
        "UNSUPPORTED_ANGLE",
        `unsupported angle "${angle}"; supported: ${SUPPORTED_ANGLES.join(", ")}`,
      );
    }
  }
  return angles as Angle[];
}

/** Parse the argv into one request, a crossing, or self-check. */
export function parseAdvisorArgs(argv: readonly string[]): ParsedArgs {
  const knownFlags: ReadonlySet<string> = new Set([
    "--angle",
    "--purpose",
    "--scope",
    "--question",
    "--preset",
    "--from",
    "--to",
    "--reason",
    "--evidence",
    "--files",
  ]);
  const flags = new Map<string, string>();
  const evidence: string[] = [];
  const files: string[] = [];
  let selfCheck = false;
  let json = false;
  let write = false;
  for (const argument of argv) {
    if (argument === "--self-check") {
      selfCheck = true;
      continue;
    }
    if (argument === "--json") {
      json = true;
      continue;
    }
    if (argument === "--write") {
      write = true;
      continue;
    }
    const separator = argument.indexOf("=");
    if (separator < 0) {
      throw new AdvisorError("INVALID_ARGUMENT", `argument must be --name=value: ${argument}`);
    }
    const name = argument.slice(0, separator);
    const value = argument.slice(separator + 1);
    if (!knownFlags.has(name)) {
      throw new AdvisorError("INVALID_ARGUMENT", `unknown argument "${name}"`);
    }
    if (name === "--evidence") {
      evidence.push(value);
      continue;
    }
    if (name === "--files") {
      files.push(value);
      continue;
    }
    flags.set(name, value);
  }
  if (selfCheck) return { kind: "self-check" };
  if (flags.get("--preset") === "crossing") {
    const from = flags.get("--from");
    const to = flags.get("--to");
    const reason = flags.get("--reason");
    if (from === undefined || to === undefined || reason === undefined) {
      throw new AdvisorError(
        "INVALID_REQUEST",
        "crossing requires --from, --to and --reason",
      );
    }
    return {
      kind: "crossing",
      crossing: {
        from,
        to,
        reason,
        evidence,
        ...(files.length > 0 ? { files } : {}),
      },
    };
  }
  if (flags.has("--preset")) {
    throw new AdvisorError("UNSUPPORTED_PRESET", `unsupported preset "${flags.get("--preset") ?? ""}"`);
  }
  const angles = flags.has("--angle") ? parseAngles(flags.get("--angle") ?? "") : [];
  const purpose = parsePurpose(flags.get("--purpose") ?? "understand");
  const scope = parseScope(flags.get("--scope") ?? "workspace");
  const question = flags.get("--question");
  return {
    kind: "advice",
    request: {
      angles,
      purpose,
      scope,
      ...(question === undefined ? {} : { question }),
      json,
      write,
    },
  };
}

/** Run the parsed request and write its report. */
export function main(argv: readonly string[], options: CliOptions = {}): number {
  const out = options.out ?? ((text: string) => process.stdout.write(text));
  const err = options.err ?? ((text: string) => process.stderr.write(text));
  const root = options.root ?? process.cwd();
  try {
    const parsed = parseAdvisorArgs(argv);
    if (parsed.kind === "self-check") {
      const index = buildAssetIndex(root);
      const tickets = index.packages.reduce((sum, pkg) => sum + pkg.total, 0);
      const terminal = index.packages.reduce((sum, pkg) => sum + pkg.reviewed, 0);
      const packageStubs = index.stubs.filter((stub) => stub.area === "package").length;
      out(
        `self-check: packages=${index.packages.length} tickets=${tickets} terminal=${terminal} ` +
          `pending=${tickets - terminal} contracts=${index.contracts.length} ` +
          `boundary_units=${index.boundaryUnits.length} formulas=${index.formulas.length} ` +
          `stubs=${index.stubs.length} package_stubs=${packageStubs} ` +
          `analyzed=${index.analyzed.length} not_analyzed=${index.notAnalyzed.length} ` +
          `truncated=${index.truncations.length}\n`,
      );
      return index.notAnalyzed.length === 0 && index.truncations.length === 0 ? 0 : 2;
    }
    if (parsed.kind === "crossing") {
      const index = buildAssetIndex(root);
      const report = runCrossing(parsed.crossing, index);
      const text = argv.includes("--json") ? renderJson(report) : renderMarkdown(report);
      out(text);
      if (argv.includes("--write")) writeReport(root, text, report);
      return 0;
    }
    const report = runAdvisor(parsed.request, { root });
    const text = parsed.request.json === true ? renderJson(report) : renderMarkdown(report);
    out(text);
    if (parsed.request.write === true) writeReport(root, text, report);
    return 0;
  } catch (error) {
    if (error instanceof AdvisorError) {
      err(`[advisor] ${error.code}: ${error.message}\n`);
      return error.code === "MISSING_MANIFEST" ? 2 : error.code.startsWith("UNSUPPORTED_") ? 3 : 1;
    }
    err(`[advisor] INTERNAL: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

/** Write the advice under .conver/advisories only. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function writeReport(root: string, markdown: string, report: unknown): void {
  const directory = path.join(root, ".conver", "advisories");
  mkdirSync(directory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(path.join(directory, `${stamp}.md`), markdown, "utf8");
  writeFileSync(path.join(directory, `${stamp}.json`), JSON.stringify(report, null, 2) + "\n", "utf8");
}
