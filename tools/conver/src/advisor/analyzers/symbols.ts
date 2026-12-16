// analyzers/symbols.ts — outline, references and candidate impact findings.
//
// Observed syntax (definitions and matches in files) is separated from
// heuristic candidate relations such as tests, contracts and formulas.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { ticketKeyOf } from "../../ticket-status.js";
import {
  BACKUP_NAME_PATTERN,
  MAX_EXCERPT_CHARS,
  MAX_TEXT_FILE_BYTES,
  SKIP_DIRECTORIES,
  isDefinitionLine,
  isGeneratedFile,
  isSourceFile,
} from "../language.js";
import { formatScope, relativePackagePath, selectPackages } from "../scope-closure.js";
import type { AnalyzerContext, Finding } from "../types.js";

const MAX_SOURCE_FILES = 5_000;
const MAX_OUTLINE_FINDINGS = 160;
const MAX_SYMBOL_FINDINGS = 40;
const MAX_IMPACT_FINDINGS = 80;

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
interface DefinitionMatch {
  readonly name: string;
  readonly kind: string;
}

/** Readable Tickets.json path for one package id. */
function ticketsSource(
  index: AnalyzerContext["index"],
  packageId: string,
  pkg: AnalyzerContext["index"]["packages"][number] | undefined,
): string {
  const directory = pkg === undefined ? packageId : relativePackagePath(index, pkg);
  return directory === "." || directory === "" ? "Tickets.json" : `${directory}/Tickets.json`;
}

/** One finding with the common shape. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  angle: Finding["angle"],
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle,
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** Recognise one simple definition declaration line. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function parseDefinition(line: string): DefinitionMatch | null {
  const patterns: ReadonlyArray<readonly [RegExp, number, number]> = [
    [
      /\b(?:pub(?:\([^)]*\))?\s+)?(struct|enum|trait|fn|type|const|static|mod|union)\s+([A-Za-z_][A-Za-z0-9_]*)\b/,
      1,
      2,
    ],
    [
      /\b(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(function|class|interface|type|const|let|var|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
      1,
      2,
    ],
    [/\b(?:async\s+)?(def|class)\s+([A-Za-z_][A-Za-z0-9_]*)\b/, 1, 2],
    [/\bfunc\s+(?:\([^)]*\)\s*)?([A-Za-z_][A-Za-z0-9_]*)\b/, 0, 1],
    [/\b(type|var|const)\s+([A-Za-z_][A-Za-z0-9_]*)\b/, 1, 2],
    [
      /\b(class|interface|enum|struct|protocol|object|record|func|fun|val|extension|namespace|trait)\s+([A-Za-z_][A-Za-z0-9_]*)\b/,
      1,
      2,
    ],
    [/\b(def|module|function|trait)\s+([A-Za-z_][A-Za-z0-9_]*)\b/, 1, 2],
    [/\b(struct|class|enum|union|typedef)\s+([A-Za-z_][A-Za-z0-9_]*)\b/, 1, 2],
  ];
  for (const [pattern, kindGroup, nameGroup] of patterns) {
    const match = line.match(pattern);
    if (match === null) continue;
    const kind = kindGroup === 0 ? "func" : (match[kindGroup] ?? "definition");
    const name = match[nameGroup];
    if (name !== undefined && name !== "") return { kind, name };
  }
  return null;
}

/** Escape a symbol for a literal regular expression. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function escapeRegExp(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Collect source files in scope, relative to the workspace root. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function collectSourceFiles(context: AnalyzerContext): string[] {
  const root = context.index.root;
  const files: string[] = [];
  const seen = new Set<string>();

  const addFile = (full: string): void => {
    if (files.length >= MAX_SOURCE_FILES) return;
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (seen.has(relative)) return;
    if (isGeneratedFile(relative)) return;
    if (!isSourceFile(full)) return;
    try {
      if (statSync(full).size > MAX_TEXT_FILE_BYTES) return;
    } catch {
      return;
    }
    seen.add(relative);
    files.push(relative);
  };

  const walk = (directory: string): void => {
    if (files.length >= MAX_SOURCE_FILES || !existsSync(directory)) return;
    let entries: string[];
    try {
      entries = readdirSync(directory).sort();
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_SOURCE_FILES) return;
      if (SKIP_DIRECTORIES.has(entry) || BACKUP_NAME_PATTERN.test(entry)) continue;
      const full = path.join(directory, entry);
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
      addFile(full);
    }
  };

  if (context.request.scope.kind === "file") {
    addFile(path.resolve(root, context.request.scope.path));
    return files;
  }
  const packages = selectPackages(context.index, context.request.scope);
  const packageDirectories =
    packages.length > 0
      ? packages.map((pkg) => pkg.directory)
      : context.request.scope.kind === "workspace"
        ? [root]
        : [];
  for (const directory of packageDirectories) {
    walk(directory);
  }
  return files;
}

/** Read a source file without throwing. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function readSource(root: string, relative: string): string | null {
  try {
    return readFileSync(path.join(root, relative), "utf8");
  } catch {
    return null;
  }
}

/** Emit observed definitions for the selected source files. */
export function analyzeOutline(context: AnalyzerContext): Finding[] {
  const files = collectSourceFiles(context);
  const findings: Finding[] = [];
  let truncated = false;
  for (const relative of files) {
    if (truncated) break;
    const text = readSource(context.index.root, relative);
    if (text === null) continue;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      const definition = parseDefinition(line);
      if (definition === null) continue;
      if (findings.length >= MAX_OUTLINE_FINDINGS) {
        truncated = true;
        break;
      }
      const excerpt = line.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS);
      findings.push(
        createFinding(
          `outline-${relative}-${index + 1}`,
          "outline",
          "info",
          `${relative}:${index + 1} defines ${definition.name} (${definition.kind}) — observed syntax`,
          { evidence: [{ source: relative, pointer: String(index + 1), excerpt }] },
        ),
      );
    }
  }
  if (truncated) {
    findings.push(
      createFinding(
        "outline-truncated",
        "outline",
        "warn",
        `outline stopped at ${MAX_OUTLINE_FINDINGS} findings; later definitions are not determinable until --scope is narrowed`,
        { evidence: [{ source: "advisor", pointer: "outline cap" }] },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding(
        "outline-none",
        "outline",
        "info",
        `no definitions were observed in ${formatScope(context.request.scope)} (${files.length} source file(s) scanned)`,
        {
          evidence: [
            {
              source:
                files[0] ??
                (context.request.scope.kind === "file"
                  ? context.request.scope.path
                  : "WORKSPACIFY-TREE-MANIFEST.json"),
              pointer: "1",
            },
          ],
        },
      ),
    );
  }
  return findings;
}

/** Emit observed definitions and references for a symbol question. */
export function analyzeReferences(context: AnalyzerContext): Finding[] {
  const term = context.question.trim();
  const files = collectSourceFiles(context);
  if (term === "") {
    return [
      createFinding(
        "references-no-symbol",
        "references",
        "info",
        `no symbol was supplied for references analysis; observed ${files.length} source file(s) in ${formatScope(context.request.scope)}`,
        {
          evidence: [{ source: files[0] ?? "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }],
          obligations: ["Pass --question=<symbol> to inspect references"],
        },
      ),
    ];
  }
  const word = new RegExp(`\\b${escapeRegExp(term)}\\b`);
  const findings: Finding[] = [];
  let truncated = false;
  for (const relative of files) {
    if (truncated) break;
    const text = readSource(context.index.root, relative);
    if (text === null) continue;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!word.test(line) && !line.includes(term)) continue;
      if (findings.length >= MAX_SYMBOL_FINDINGS) {
        truncated = true;
        break;
      }
      const definition = isDefinitionLine(line, term) || parseDefinition(line)?.name === term;
      const excerpt = line.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS);
      findings.push(
        createFinding(
          `references-${relative}-${index + 1}`,
          "references",
          "info",
          `${relative}:${index + 1} ${definition ? "defines" : "references"} ${term} — observed syntax`,
          { evidence: [{ source: relative, pointer: String(index + 1), excerpt }] },
        ),
      );
    }
  }
  if (truncated) {
    findings.push(
      createFinding(
        "references-truncated",
        "references",
        "warn",
        `references stopped at ${MAX_SYMBOL_FINDINGS} findings; later matches are not determinable until --scope is narrowed`,
        { evidence: [{ source: "advisor", pointer: "references cap" }] },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding(
        `references-${term}`,
        "references",
        "warn",
        `no definition or reference was observed for ${term} in ${formatScope(context.request.scope)}`,
        {
          evidence: [{ source: files[0] ?? "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }],
          obligations: ["Verify the symbol name or widen --scope"],
        },
      ),
    );
  }
  return findings;
}

/** Build candidate impact relations for a symbol or scope target. */
export function analyzeImpact(context: AnalyzerContext): Finding[] {
  const term = context.question.trim();
  if (term === "") {
    const scopeText = formatScope(context.request.scope);
    const source = context.request.scope.kind === "file"
      ? context.request.scope.path
      : "WORKSPACIFY-TREE-MANIFEST.json";
    return [
      createFinding(
        "impact-target",
        "impact",
        "info",
        `candidate impact target: ${scopeText} (confidence=candidate; pass --question=<symbol|file|ticket> for a narrower candidate set)`,
        {
          evidence: [{ source, pointer: context.request.scope.kind === "file" ? "1" : "workspace.packages" }],
          obligations: ["Verify candidate scope against the actual diff before editing"],
        },
      ),
    ];
  }
  const files = collectSourceFiles(context);
  const findings: Finding[] = [];
  const word = new RegExp(`\\b${escapeRegExp(term)}\\b`);
  let truncated = false;
  const push = (finding: Finding): void => {
    if (findings.length < MAX_IMPACT_FINDINGS) {
      findings.push(finding);
    } else {
      truncated = true;
    }
  };

  for (const relative of files) {
    if (truncated) break;
    const text = readSource(context.index.root, relative);
    if (text === null) continue;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!word.test(line) && !line.includes(term)) continue;
      if (findings.length >= MAX_IMPACT_FINDINGS) {
        truncated = true;
        break;
      }
      const isTestFile = /(^|\/)(test|tests)\/|\.(test|spec)\.|_test\./i.test(relative);
      const excerpt = line.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS);
      push(
        createFinding(
          `impact-${isTestFile ? "test" : "ref"}-${relative}-${index + 1}`,
          "impact",
          "info",
          isTestFile
            ? `candidate test (confidence=candidate/medium): ${relative}:${index + 1} mentions ${term} — verify whether it covers the change`
            : `candidate reference (confidence=candidate/medium): ${relative}:${index + 1} mentions ${term}`,
          { evidence: [{ source: relative, pointer: String(index + 1), excerpt }] },
        ),
      );
      break;
    }
  }

  const selectedPackageIds = new Set(selectPackages(context.index, context.request.scope).map((pkg) => pkg.id));
  const scopeIsWorkspace = context.request.scope.kind === "workspace";
  for (const contract of context.index.contracts) {
    if (!scopeIsWorkspace && !selectedPackageIds.has(contract.packageId)) continue;
    const haystack = `${contract.id} ${contract.precondition} ${contract.postcondition} ${contract.invariant}`.toLowerCase();
    if (!haystack.includes(term.toLowerCase())) continue;
    const pkg = context.index.packages.find((candidate) => candidate.id === contract.packageId);
    const source = ticketsSource(context.index, contract.packageId, pkg);
    push(
      createFinding(
        `impact-contract-${contract.packageId}-${contract.ticketKey}-${contract.id}`,
        "impact",
        "info",
        `candidate contract (confidence=candidate/high): ${contract.ticketKey}/${contract.id} mentions ${term}`,
        { evidence: [{ source, pointer: `${contract.ticketKey}.contracts` }] },
      ),
    );
  }
  for (const formula of context.index.formulas) {
    if (!scopeIsWorkspace && !selectedPackageIds.has(formula.packageId)) continue;
    const haystack = `${formula.id} ${formula.body} ${formula.implementationPath} ${formula.implementationSymbol}`.toLowerCase();
    if (!haystack.includes(term.toLowerCase())) continue;
    const pkg = context.index.packages.find((candidate) => candidate.id === formula.packageId);
    push(
      createFinding(
        `impact-formula-${formula.packageId}-${formula.id}`,
        "impact",
        "info",
        `candidate formula (confidence=candidate/high): ${formula.id} targets ${formula.implementationSymbol || formula.implementationPath}`,
        { evidence: [{ source: ticketsSource(context.index, formula.packageId, pkg), pointer: `${formula.ticketKey}.formulaObligations.${formula.id}` }] },
      ),
    );
  }
  for (const unit of context.index.boundaryUnits) {
    if (!scopeIsWorkspace && !selectedPackageIds.has(unit.packageId)) continue;
    const haystack = `${unit.unitId} ${unit.subject ?? ""} ${unit.counterpart ?? ""} ${unit.paths.join(" ")}`.toLowerCase();
    if (!haystack.includes(term.toLowerCase())) continue;
    const unitPkg = context.index.packages.find((candidate) => candidate.id === unit.packageId);
    push(
      createFinding(
        `impact-boundary-${unit.packageId}-${unit.unitId}`,
        "impact",
        "info",
        `candidate boundary unit (confidence=candidate/high): ${unit.unitId} mentions ${term}`,
        { evidence: [{ source: ticketsSource(context.index, unit.packageId, unitPkg), pointer: `${unit.ticketKey}.distribution.${unit.unitId}` }] },
      ),
    );
  }
  if (truncated) {
    findings.push(
      createFinding(
        "impact-truncated",
        "impact",
        "warn",
        `impact stopped at ${MAX_IMPACT_FINDINGS} findings; remaining candidates are not determinable until --scope or --question is narrowed`,
        { evidence: [{ source: "advisor", pointer: "impact cap" }] },
      ),
    );
  }

  if (findings.length === 0) {
    findings.push(
      createFinding(
        `impact-none-${term}`,
        "impact",
        "info",
        `no candidate references, tests, contracts, formulas or boundary units were observed for ${term} in ${formatScope(context.request.scope)}`,
        {
          evidence: [{ source: files[0] ?? "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }],
          obligations: ["Verify the symbol or file name and widen --scope if needed"],
        },
      ),
    );
  }
  return findings;
}
