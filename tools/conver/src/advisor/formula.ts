// formula.ts — resolve a formula's declared implementation target.
//
// The distribution records sometimes name the declaring file in
// implementation.path and the real cross-package target in
// implementation.symbol as "path#symbol". Both spellings must be considered;
// otherwise a core formula implemented in a sibling package looks internal.
import path from "node:path";

import { resolveScopePath } from "./scope-closure.js";
import type { AssetIndex, FormulaRecord } from "./types.js";

/** The human-readable implementation target. */
export function formulaDisplayTarget(formula: FormulaRecord): string {
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
  if (formula.implementationSymbol.includes("#")) return formula.implementationSymbol;
  if (formula.implementationPath === "") return formula.implementationSymbol;
  if (formula.implementationSymbol === "") return formula.implementationPath;
  return `${formula.implementationPath}#${formula.implementationSymbol}`;
}

/** Absolute candidate paths for the formula target, in declaration order. */
export function formulaTargetPaths(index: AssetIndex, formula: FormulaRecord): string[] {
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
  const declaring = index.packages.find((pkg) => pkg.id === formula.packageId);
  const declared: string[] = [];
  if (formula.implementationPath !== "") declared.push(formula.implementationPath);
  if (formula.implementationSymbol.includes("#")) {
    const symbolPath = formula.implementationSymbol.split("#")[0] ?? "";
    if (symbolPath !== "") declared.push(symbolPath);
  }
  return declared.flatMap((candidate) => [
    resolveScopePath(index.root, candidate),
    ...(declaring === undefined ? [] : [path.resolve(declaring.directory, candidate)]),
  ]);
}
