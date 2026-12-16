// analyzers/build-test.ts — static discovery of build/test commands and test candidates.
//
// The adviser never runs Make, Cargo, npm, pytest or Go. It reads manifest files
// and reports candidate commands with evidence and cwd, leaving execution to the AI.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import {
  BACKUP_NAME_PATTERN,
  MAX_TEXT_FILE_BYTES,
  SKIP_DIRECTORIES,
  isGeneratedFile,
  isSourceFile,
} from "../language.js";
import { relativePackagePath, selectPackages } from "../scope-closure.js";
import type { AnalyzerContext, Finding, IndexedPackage } from "../types.js";

const MAX_MAKE_TARGETS = 40;
const MAX_TEST_FILES = 500;
const MAX_CANDIDATES = 40;
const MAKE_TARGET_PATTERN = /^([A-Za-z0-9_.-]+)\s*:(?!=)/;
const TEST_PATH_PATTERN = /(^|\/)(test|tests)\/|\.(test|spec)\.|_test\./i;

/** One finding with the common shape. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle: "build-test",
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** Read a UTF-8 file without throwing. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function readText(file: string): string | null {
  try {
    if (statSync(file).size > MAX_TEXT_FILE_BYTES) return null;
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** List Makefile targets with their line numbers. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function readMakeTargets(file: string): Array<{ target: string; line: number }> {
  const text = readText(file);
  if (text === null) return [];
  const targets: Array<{ target: string; line: number }> = [];
  const lines = text.split("\n");
  for (let index = 0; index < lines.length && targets.length < MAX_MAKE_TARGETS; index += 1) {
    const line = lines[index] ?? "";
    if (line.startsWith("\t") || line.startsWith(".")) continue;
    const match = line.match(MAKE_TARGET_PATTERN);
    if (match === null || match[1] === undefined) continue;
    targets.push({ target: match[1], line: index + 1 });
  }
  return targets;
}

/** Collect test-looking source files under a package directory. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function collectTestFiles(directory: string, root: string): string[] {
  const files: string[] = [];
  const walk = (current: string): void => {
    if (files.length >= MAX_TEST_FILES || !existsSync(current)) return;
    let entries: string[];
    try {
      entries = readdirSync(current).sort();
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_TEST_FILES) return;
      if (SKIP_DIRECTORIES.has(entry) || BACKUP_NAME_PATTERN.test(entry)) continue;
      const full = path.join(current, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        walk(full);
        continue;
      }
      const relative = path.relative(root, full).split(path.sep).join("/");
      if (isGeneratedFile(relative)) continue;
      if (!isSourceFile(full)) continue;
      if (TEST_PATH_PATTERN.test(relative)) files.push(relative);
    }
  };
  walk(directory);
  return files;
}

/** Discover static commands and candidate tests for one package. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function discoverPackage(context: AnalyzerContext, pkg: IndexedPackage): Finding[] {
  const findings: Finding[] = [];
  const root = context.index.root;
  const pkgPath = relativePackagePath(context.index, pkg);
  const directory = pkg.directory;
  const cwd = pkgPath === "." ? "." : pkgPath;
  const pushCommand = (id: string, command: string, source: string, pointer: string): void => {
    findings.push(
      createFinding(
        id,
        "info",
        `build/test candidate (confidence=candidate): (cd ${cwd} && ${command})`,
        {
          evidence: [{ source, pointer }],
          obligations: ["Run or verify this command manually; the advisor does not execute it"],
        },
      ),
    );
  };

  const makefile = path.join(directory, "Makefile");
  if (existsSync(makefile)) {
    const targets = readMakeTargets(makefile);
    for (const entry of targets) {
      pushCommand(
        `build-test-make-${pkg.id}-${entry.target}`,
        `make ${entry.target}`,
        `${pkgPath === "." ? "" : pkgPath + "/"}Makefile`,
        String(entry.line),
      );
    }
  }
  const packageJson = path.join(directory, "package.json");
  if (existsSync(packageJson)) {
    const text = readText(packageJson);
    if (text === null) {
      findings.push(
        createFinding(
          `build-test-package-json-unreadable-${pkg.id}`,
          "warn",
          `${pkg.name}: package.json could not be read; scripts are not determinable`,
          {
            evidence: [{ source: `${pkgPath === "." ? "" : pkgPath + "/"}package.json`, pointer: "/" }],
          },
        ),
      );
    } else {
      try {
        const parsed = JSON.parse(text) as unknown;
        const scripts =
          parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>).scripts
            : undefined;
        if (scripts !== null && typeof scripts === "object" && !Array.isArray(scripts)) {
          for (const key of Object.keys(scripts as Record<string, unknown>).sort()) {
            pushCommand(
              `build-test-npm-${pkg.id}-${key}`,
              key === "test" ? "npm test" : `npm run ${key}`,
              `${pkgPath === "." ? "" : pkgPath + "/"}package.json`,
              `/scripts/${key}`,
            );
          }
        }
      } catch (error) {
        findings.push(
          createFinding(
            `build-test-package-json-invalid-${pkg.id}`,
            "warn",
            `${pkg.name}: package.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
            {
              evidence: [{ source: `${pkgPath === "." ? "" : pkgPath + "/"}package.json`, pointer: "/" }],
            },
          ),
        );
      }
    }
  }
  if (existsSync(path.join(directory, "Cargo.toml"))) {
    pushCommand(`build-test-cargo-test-${pkg.id}`, "cargo test", `${pkgPath === "." ? "" : pkgPath + "/"}Cargo.toml`, "1");
    pushCommand(
      `build-test-cargo-check-${pkg.id}`,
      "cargo check --all-targets",
      `${pkgPath === "." ? "" : pkgPath + "/"}Cargo.toml`,
      "1",
    );
  }
  for (const pythonManifest of ["pyproject.toml", "setup.py", "requirements.txt"]) {
    if (!existsSync(path.join(directory, pythonManifest))) continue;
    pushCommand(
      `build-test-pytest-${pkg.id}-${pythonManifest}`,
      "pytest",
      `${pkgPath === "." ? "" : pkgPath + "/"}${pythonManifest}`,
      "1",
    );
    break;
  }
  if (existsSync(path.join(directory, "go.mod"))) {
    pushCommand(`build-test-go-${pkg.id}`, "go test ./...", `${pkgPath === "." ? "" : pkgPath + "/"}go.mod`, "1");
  }

  const testFiles = collectTestFiles(directory, root);
  const changedBasenames = new Set(
    context.index.git.changedFiles.map((relative) => path.basename(relative)),
  );
  const term = context.question.trim();
  let candidates = 0;
  for (const relative of testFiles) {
    if (candidates >= MAX_CANDIDATES) break;
    const text = readText(path.join(root, relative));
    if (text === null) continue;
    const mentionsTerm = term !== "" && text.includes(term);
    const mentionsChanged = [...changedBasenames].some((basename) => text.includes(basename));
    if (!mentionsTerm && !mentionsChanged) continue;
    candidates += 1;
    findings.push(
      createFinding(
        `build-test-candidate-${pkg.id}-${candidates}`,
        "info",
        `candidate test (confidence=candidate): ${relative} mentions ${
          mentionsTerm ? `"${term}"` : "a changed file"
        }; verify coverage before running`,
        {
          evidence: [{ source: relative, pointer: "1" }],
          obligations: ["Confirm this candidate test maps to the change before relying on it"],
        },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding(
        `build-test-none-${pkg.id}`,
        "info",
        `${pkg.name}: no static build/test manifests were observed; commands are not determinable`,
        {
          evidence: [{ source: `${pkgPath === "." ? "" : pkgPath + "/"}Tickets.json`, pointer: "phases" }],
        },
      ),
    );
  }
  return findings;
}

/** Build static build/test findings for the selected packages. */
export function analyzeBuildTest(context: AnalyzerContext): Finding[] {
  const packages = selectPackages(context.index, context.request.scope);
  if (packages.length === 0) {
    return [
      createFinding(
        "build-test-no-package",
        "info",
        `no package was selected by scope ${context.request.scope.kind}; build/test commands are not determinable`,
        { evidence: [{ source: "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }] },
      ),
    ];
  }
  return packages.flatMap((pkg) => discoverPackage(context, pkg));
}
