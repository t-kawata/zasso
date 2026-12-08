#!/usr/bin/env node

/**
 * resolve-by-heading.js — Locate positions in a file by heading level + token array
 *
 * Successor to embed-markers.js + query.js resolveCurrentLines.
 * Instead of embedding line number markers in the source file, dynamically
 * locates positions using heading levels and token arrays.
 *
 * CLI: resolve-by-heading.js --source=<path> --heading=<N> --texts="t1,t2,..."
 *   Or: resolve-by-heading.js --graph=<path> --source=<path> (batch resolve all nodes)
 *
 * Matching algorithm (4-phase fallback):
 *   1. ^#{N} + texts[0] → 1 line? → exact
 *   2. + texts[1] → 1 line? → exact
 *   3. + texts[2] → 1 line? → partial
 *   4. All texts → 1 line? → partial
 *   Multiple lines → prefer the one with larger heading. Same heading → grep with texts.join
 *   Still multiple/zero → error exit
 */

const fs = require('fs');
const path = require('path');
const { findFencedBlocks, isFencedLine } = require('./lib/markdown-headings.js');

/**
 * The level-2 heading `design-amendment.js` appends as the amendment container.
 *
 * The heading line itself is provenance, never a headingRef target: verify.js
 * excludes exactly that heading from the coverage obligations. The amendment
 * sections appended beneath it are design text, not provenance — the owner
 * rederive graphs them, so their headingRefs must resolve. Skipping only the
 * container line keeps a generic `## Design` section unambiguous through the
 * exact-title preference while leaving the amended design resoluble.
 */
const AMENDMENT_CONTAINER_PATTERN = /^##\s+Design Amendments\s*$/;

/** The 0-based line index of the amendment container heading, or the line count. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function findAmendmentContainerLine(sourceLines, blocks) {
  for (let index = 0; index < sourceLines.length; index += 1) {
    if (isFencedLine(blocks, index)) continue;
    if (AMENDMENT_CONTAINER_PATTERN.test(sourceLines[index])) return index;
  }
  return sourceLines.length;
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function exitWithError(summary, cause, action) {
  process.stderr.write(`[ERROR] ${summary}\nCause: ${cause}\nAction: ${action}\n`);
  process.exit(1);
}

/**
 * Identify the line from heading+tokens using 4-phase fallback
 *
 * @param {string[]} sourceLines — Array of file lines
 * @param {number} heading — Heading level (0 through 6)
 * @param {string[]} texts — Token array (e.g. ["6.1", "Crate", "responsibility-split"])
 * @returns {{ line: number, confidence: string } | null}
 *   line: 1-based line number. null if unresolvable
 *   confidence: "exact" | "partial" | null
 */
// [::TICKET::] PX-335, PX-487, PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-335|PX-487|PX-491)' --for-spec --no-implementation-order`.
function resolveByHeading(sourceLines, heading, texts) {
  if (!Array.isArray(texts) || texts.length === 0) return null;

  const { blocks } = findFencedBlocks(sourceLines);
  const amendmentContainerLine = findAmendmentContainerLine(sourceLines, blocks);

  // Build heading level pattern (heading=0 is special: near file top)
  let headingPattern;
  if (heading === 0) {
    headingPattern = /^/; // File top (within line 5 or until first blank line)
  } else {
    headingPattern = new RegExp(`^#{${heading}}\\s+`);
  }

  // 4-phase fallback
  for (let phase = 1; phase <= 4; phase++) {
    const searchTexts = texts.slice(0, phase);
    const matchingLines = [];

    for (let i = 0; i < sourceLines.length; i++) {
      // The container heading line is provenance; every line beneath it is design
      // input, so only that one line is skipped.
      if (i === amendmentContainerLine) continue;
      if (isFencedLine(blocks, i)) continue;
      const line = sourceLines[i];
      // Filter by heading level
      if (heading > 0 && !headingPattern.test(line)) continue;
      if (heading === 0 && i > 5 && line.trim() === '') continue; // Within first 5 lines or until first blank line

      // Check if all searchTexts appear in the line
      const allMatch = searchTexts.every(t => line.includes(t));
      if (allMatch) {
        matchingLines.push({ line: i + 1, text: line });
      }
    }

    if (matchingLines.length === 1) {
      return { line: matchingLines[0].line, confidence: phase <= 2 ? 'exact' : 'partial' };
    }

    if (matchingLines.length > 1) {
      // Multiple matches: prefer deeper heading (more specific)
      // Same heading → concatenate texts and re-grep
      const joined = texts.join('');
      const joinedMatches = matchingLines.filter(m => m.text.includes(joined));
      if (joinedMatches.length === 1) {
        return { line: joinedMatches[0].line, confidence: 'partial' };
      }
      // Same heading → prefer the line whose title is exactly the reference.
      // An amendment appends `## Design Amendments`, which a substring search for
      // `Design` also matches; only the exact title identifies the node's heading.
      const exactTitle = texts.join(' ');
      const exactMatches = matchingLines.filter(
        (match) => match.text.slice(heading + 1).trim() === exactTitle,
      );
      if (exactMatches.length === 1) {
        return { line: exactMatches[0].line, confidence: 'exact' };
      }
      // Still multiple → error
      return null;
    }
    // 0 matches → proceed to next phase
  }

  return null; // No match across all phases
}

/**
 * Resolve all headingRefs for all nodes in a graph JSON
 *
 * @param {Object} graph — Graph data
 * @param {string} sourcePath — Path to the source file
 * @returns {Array<{ refId: string, line: number, confidence: string } | { refId: string, error: string }>}
 */
function resolveAllHeadings(graph, sourcePath) {
  const sourceLines = fs.readFileSync(sourcePath, 'utf8').split('\n');
  const results = [];

  for (const node of graph.nodes) {
    if (!Array.isArray(node.headingRefs)) continue;
    for (const ref of node.headingRefs) {
      const resolved = resolveByHeading(sourceLines, ref.heading, ref.texts);
      if (resolved) {
        results.push({ refId: ref.refId, nodeId: node.id, line: resolved.line, confidence: resolved.confidence });
      } else {
        results.push({ refId: ref.refId, nodeId: node.id, error: 'Failed to identify heading' });
      }
    }
  }
  return results;
}

function parseArguments(argv) {
  const args = argv.slice(2);
  const result = {};

  for (const arg of args) {
    if (arg.startsWith('--source=')) result.sourcePath = arg.slice('--source='.length);
    else if (arg.startsWith('--graph=')) result.graphPath = arg.slice('--graph='.length);
    else if (arg.startsWith('--heading=')) result.heading = parseInt(arg.slice('--heading='.length), 10);
    else if (arg.startsWith('--texts=')) result.texts = arg.slice('--texts='.length).split(',');
  }

  if (!result.sourcePath) throw new Error('--source=<path> is required.');
  return result;
}

// [::TICKET::] PX-335 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-335 --for-spec --no-implementation-order`.
function main() {
  let parsed;
  try {
    parsed = parseArguments(process.argv);
  } catch (e) {
    exitWithError('Argument parse failed.', e.message, 'resolve-by-heading.js --source=<path> --heading=<N> --texts=t1,t2 or --graph=<path> --source=<path>');
  }

  const sourceLines = fs.readFileSync(parsed.sourcePath, 'utf8').split('\n');

  if (parsed.graphPath) {
    // Batch resolve all nodes in the graph
    const graph = JSON.parse(fs.readFileSync(parsed.graphPath, 'utf8'));
    const results = resolveAllHeadings(graph, parsed.sourcePath);
    process.stdout.write(JSON.stringify(results, null, 2) + '\n');
  } else if (parsed.heading !== undefined && parsed.texts) {
    // Single resolution
    const result = resolveByHeading(sourceLines, parsed.heading, parsed.texts);
    if (result) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      exitWithError('Failed to identify heading.', `heading=${parsed.heading}, texts=[${parsed.texts.join(', ')}]`, 'The corresponding heading in the source file may have been deleted or renamed.');
    }
  } else {
    exitWithError('Insufficient arguments.', 'Either --graph or --heading+--texts is required.', 'resolve-by-heading.js --source=<path> --heading=<N> --texts=t1,t2');
  }
}

module.exports = { resolveByHeading, resolveAllHeadings, parseArguments };

if (require.main === module) main();
