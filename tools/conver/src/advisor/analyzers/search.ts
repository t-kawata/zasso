// analyzers/search.ts — document-section and graph-node search helpers.
//
// These helpers are pure read-only scans over already scoped roots. They add
// section anchors and structured graph-node evidence to the text/JSON search.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import {
  BACKUP_NAME_PATTERN,
  MAX_EXCERPT_CHARS,
  MAX_TEXT_FILE_BYTES,
  SKIP_DIRECTORIES,
  isGeneratedFile,
} from "../language.js";

const MAX_SECTION_RESULTS = 30;
const MAX_SECTION_FILES = 5_000;
const HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*#*\s*$/;

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface SectionHit {
  readonly file: string;
  readonly line: number;
  readonly heading: string;
  readonly excerpt: string;
}

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface GraphNodeHit {
  readonly file: string;
  readonly pointer: string;
  readonly id: string;
  readonly title: string;
  readonly excerpt: string;
}

/** Extract a node id from `N0001` or `node:N0001`, or null. */
export function parseNodeTerm(term: string): string | null {
  const match = term.trim().match(/^(?:node:)?(N\d{3,})$/i);
  return match === null ? null : (match[1]?.toUpperCase() ?? null);
}

/** Find Markdown heading sections whose heading or body mentions a term. */
export function searchDocumentSections(
  root: string,
  term: string,
  roots: readonly string[],
): SectionHit[] {
  const needle = term.toLowerCase();
  const hits: SectionHit[] = [];
  const seen = new Set<string>();
  let files = 0;

  const scanFile = (full: string): void => {
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (isGeneratedFile(relative)) return;
    if (path.extname(full).toLowerCase() !== ".md") return;
    if (BACKUP_NAME_PATTERN.test(path.basename(full))) return;
    try {
      if (statSync(full).size > MAX_TEXT_FILE_BYTES) return;
    } catch {
      return;
    }
    let text: string;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      return;
    }
    let currentHeading: string | null = null;
    let headingLine = 0;
    let emittedForHeading = false;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      if (hits.length >= MAX_SECTION_RESULTS) return;
      const line = lines[index] ?? "";
      const headingMatch = line.match(HEADING_PATTERN);
      if (headingMatch !== null) {
        currentHeading = (headingMatch[2] ?? "").trim();
        headingLine = index + 1;
        emittedForHeading = false;
        if (currentHeading.toLowerCase().includes(needle)) {
          const key = `${relative}\u0000${headingLine}\u0000${currentHeading}`;
          if (!seen.has(key)) {
            seen.add(key);
            hits.push({
              file: relative,
              line: headingLine,
              heading: currentHeading,
              excerpt: line.trim().slice(0, MAX_EXCERPT_CHARS),
            });
            emittedForHeading = true;
          }
        }
        continue;
      }
      if (currentHeading === null || emittedForHeading) continue;
      if (!line.toLowerCase().includes(needle)) continue;
      const key = `${relative}\u0000${headingLine}\u0000${currentHeading}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({
        file: relative,
        line: index + 1,
        heading: currentHeading,
        excerpt: line.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS),
      });
      emittedForHeading = true;
    }
  };

  const walk = (target: string): void => {
    if (!existsSync(target) || files >= MAX_SECTION_FILES || hits.length >= MAX_SECTION_RESULTS) return;
    let isFile = false;
    try {
      isFile = !statSync(target).isDirectory();
    } catch {
      return;
    }
    if (isFile) {
      files += 1;
      scanFile(target);
      return;
    }
    let entries: string[];
    try {
      entries = readdirSync(target).sort();
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files >= MAX_SECTION_FILES || hits.length >= MAX_SECTION_RESULTS) return;
      if (SKIP_DIRECTORIES.has(entry) || BACKUP_NAME_PATTERN.test(entry)) continue;
      const full = path.join(target, entry);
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
      files += 1;
      scanFile(full);
    }
  };
  for (const target of roots) walk(target);
  return hits;
}

/** Find one node in a graph JSON file by node id, without executing scripts. */
export function findGraphNode(
  root: string,
  graphFile: string,
  nodeId: string,
): GraphNodeHit | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(graphFile, "utf8")) as unknown;
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const nodes = (parsed as Record<string, unknown>).nodes;
  if (!Array.isArray(nodes)) return null;
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node === null || typeof node !== "object" || Array.isArray(node)) continue;
    const record = node as Record<string, unknown>;
    if (String(record.id ?? "").toUpperCase() !== nodeId.toUpperCase()) continue;
    const title = typeof record.title === "string" ? record.title : "";
    return {
      file: path.relative(root, graphFile).split(path.sep).join("/"),
      pointer: `/nodes/${index}`,
      id: String(record.id),
      title,
      excerpt: `${String(record.id)} ${title}`.trim().slice(0, MAX_EXCERPT_CHARS),
    };
  }
  return null;
}
