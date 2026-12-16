// language.ts — language profile registry for source scanning.
//
// The advisor does not compile a project. It recognises source files, skips
// generated or vendored directories, and identifies simple definition lines so
// the same search and omission rules apply to every language the conver ticket
// tooling supports. Extensions mirror ticket-config.js targetExtensions.
export const SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".rs",
  ".go",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".cjs",
  ".mjs",
  ".vue",
  ".py",
  ".java",
  ".kt",
  ".swift",
  ".c",
  ".cc",
  ".cpp",
  ".h",
  ".hpp",
  ".rb",
  ".php",
  ".cs",
]);

export const DOCUMENT_EXTENSIONS: ReadonlySet<string> = new Set([".md"]);

export const SEARCH_EXTENSIONS: ReadonlySet<string> = new Set([
  ...SOURCE_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
]);

/** Directories that never contain authored project source. */
export const SKIP_DIRECTORIES: ReadonlySet<string> = new Set([
  "node_modules",
  "target",
  ".git",
  "dist",
  "build",
  "coverage",
  "vendor",
  "__pycache__",
  ".venv",
  "venv",
  ".next",
  ".nuxt",
  ".turbo",
  ".gradle",
  ".conver",
  "archive",
  "backups",
]);

/** File names that are build outputs rather than authored source. */
const GENERATED_BUNDLE_NAMES: ReadonlySet<string> = new Set([
  "conver.js",
  "advisor.js",
  "scope-request.js",
]);

/** Backup and staged variants that duplicate current source state. */
export const BACKUP_NAME_PATTERN =
  /(?:\.(?:bak|old|orig|backup)$)|(?:\.\d{4}-\d{2}-\d{2}T)|(?:\.pre[-.])|(?:\.before\.)|(?:\.staging\.)|(?:\.delta\.)|(?:\.baseline\.)/i;

/** A 1 MiB ceiling for a single text asset; larger files are reported as skipped. */
export const MAX_TEXT_FILE_BYTES = 1024 * 1024;

const STUB_MARKER_IN_QUOTES = /['"`][^'"`]*\[::STUB::\][^'"`]*['"`]/;
const STUB_MARKER_STANDALONE = /^(?:\[::STUB::\]|(?:\/\/\/?|\/\*+|\*|#|--|;|<!--)[ \t]*\[::STUB::\])/;
const STUB_MARKER_INLINE = /(?:\/\/\/?|\/\*+|\*|#|--|;|<!--)[ \t]*\[::STUB::\]/;

/** True for an actual stub annotation marker, not a quoted reference or prose mention. */
export function isStubMarkerLine(line: string, allowInline = true): boolean {
// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
  if (!line.includes("[::STUB::]")) return false;
  if (STUB_MARKER_IN_QUOTES.test(line)) return false;
  const trimmed = line.trimStart();
  if (STUB_MARKER_STANDALONE.test(trimmed)) return true;
  if (/^(?:\/\/\/?|\/\*+|\*|#|--|;|<!--)/.test(trimmed)) return false;
  return allowInline && STUB_MARKER_INLINE.test(line);
}

/** Longest excerpt kept in a finding; Markdown and JSON share this bound. */
export const MAX_EXCERPT_CHARS = 240;

/** True when a path carries a language the advisor indexes as source. */
export function isSourceFile(file: string): boolean {
  return SOURCE_EXTENSIONS.has(file.slice(file.lastIndexOf(".")).toLowerCase());
}

/** True when a path is a source file or Markdown document. */
export function isSearchableFile(file: string): boolean {
  return SEARCH_EXTENSIONS.has(file.slice(file.lastIndexOf(".")).toLowerCase());
}

/**
 * True for generated bundles and minified files that should not be searched.
 *
 * The conver bundle itself is a build artifact under .claude/scripts/conver;
 * searching it produced multi-kilobyte single-line excerpts and noise.
 */
export function isGeneratedFile(relativePath: string, size?: number): boolean {
  const normalized = relativePath.split("\\").join("/").replace(/^\.\//, "");
  const basename = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (normalized.includes(".claude/scripts/conver/") && GENERATED_BUNDLE_NAMES.has(basename)) {
    return true;
  }
  if (/\.min\.(?:js|mjs|cjs|css)$/i.test(basename)) return true;
  if (normalized.startsWith("dist/") || normalized.includes("/dist/")) return true;
  if (size !== undefined && size > MAX_TEXT_FILE_BYTES) return true;
  return false;
}

/** Escape a literal for use inside a regular expression. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function escapeRegExp(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when a source line defines `term` in one of the supported languages.
 *
 * The check is deliberately conservative: a declaration keyword followed by the
 * identifier counts, while a call or prose mention does not.
 */
export function isDefinitionLine(line: string, term: string): boolean {
  const name = escapeRegExp(term);
  const patterns: readonly RegExp[] = [
    new RegExp(
      `\\b(?:pub(?:\\([^)]*\\))?\\s+)?(?:struct|enum|trait|fn|type|const|static|mod|union)\\s+${name}\\b`,
    ),
    new RegExp(
      `\\b(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?(?:function|class|interface|type|const|let|var|enum)\\s+${name}\\b`,
    ),
    new RegExp(`\\b(?:async\\s+)?(?:def|class)\\s+${name}\\b`),
    new RegExp(`\\bfunc\\s+(?:\\([^)]*\\)\\s*)?${name}\\b|\\b(?:type|var|const)\\s+${name}\\b`),
    new RegExp(
      `\\b(?:(?:public|private|protected|internal|open|final|abstract|static|sealed|partial|data|override|suspend|inline)\\s+)*(?:class|interface|enum|struct|protocol|object|record|func|fun|val|extension|namespace|trait)\\s+${name}\\b`,
    ),
    new RegExp(`\\b(?:def|module|function|trait)\\s+${name}\\b`),
    new RegExp(`\\b(?:struct|class|enum|union|typedef)\\s+${name}\\b`),
    new RegExp(`^\\s*#\\s*define\\s+${name}\\b`),
  ];
  return patterns.some((pattern) => pattern.test(line));
}
