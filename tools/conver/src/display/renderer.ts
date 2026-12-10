// renderer.ts — turn an ACP display event into console lines.
//
// Agent text is buffered per turn so a code fence or list split across chunks
// is rendered as one document. Rich mode uses marked + marked-terminal and
// chalk; plain mode (non-TTY) keeps the same lines without ANSI. A rendering
// failure is reported and the execution loop continues.
import { Marked } from "marked";
import { markedTerminal } from "marked-terminal";
import wrapAnsi from "wrap-ansi";
import chalk from "chalk";
import type { DisplayEvent, ToolContentSummary } from "./events.js";
import { sanitizeTerminalText } from "./terminal-text.js";
import { ThoughtLineWriter } from "./thought-line.js";

// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
export interface RendererOptions {
  width: number;
  color: boolean;
  write: (chunk: string) => void;
}

const MAX_DIFF_LINES = 20;

// Decoration chunks from the Meta proxy carry one dot per tick. They must be
// visible while the model is still thinking, so a dot-only chunk is written
// immediately instead of joining the per-turn markdown buffer.
const DECORATION_DOT = "●";

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function isDecorationChunk(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && new RegExp(`^${DECORATION_DOT}+$`, "u").test(trimmed);
}

// Token counts arrive as raw integers from the ACP usage_update. The
// dashboard shows one compact segment per update, with `???` where the
// agent reported no usable value.
function formatTokenCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "???";
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

function isKnownWindowSize(size: number): boolean {
  return Number.isFinite(size) && size > 0;
}

/** The `[TOKENS] used/size` segment, or null whenever used is 0. */
function formatTokensSegment(used: number, size: number): string | null {
  if (used === 0) return null;
  const sizeText = isKnownWindowSize(size) ? formatTokenCount(size) : "???";
  return `[TOKENS] ${formatTokenCount(used)}/${sizeText}`;
}

// [::TICKET::] PX-404, PX-408, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-404|PX-408|PX-500)' --for-spec --no-implementation-order`.
export class DisplayRenderer {
  #messageBuffer = "";
  #marked: Marked | null = null;
  readonly #thought: ThoughtLineWriter;
  readonly #options: RendererOptions;

// [::TICKET::] PX-404, PX-408 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-404|PX-408) --for-spec --no-implementation-order`.
  constructor(options: RendererOptions) {
    this.#options = options;
    this.#thought = new ThoughtLineWriter({
      width: options.width,
      color: options.color,
      write: options.write,
    });
    if (options.color) {
      const marked = new Marked();
      marked.use(markedTerminal({ reflowText: true, width: options.width }));
      this.#marked = marked;
    }
  }

  /** Render one event. Never throws into the execution loop. */
  handle(event: DisplayEvent): void {
    try {
      this.#handle(event);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.#writeLines([`[conver] renderer error: ${detail}`]);
    }
  }

  /** Flush the open thought line and the buffered agent message. */
  flush(): void {
    this.#thought.close();
    this.#flushMessageBuffer();
  }

  /** Adopt a new terminal width after SIGWINCH. */
  resize(width: number): void {
    this.#thought.resize(width);
  }

  /** Forward one child stderr chunk, one line at a time. */
  writeStderr(text: string): void {
    for (const line of text.split("\n")) {
      if (line.trim().length === 0) continue;
      this.#writeLines([this.#options.color ? chalk.dim(`[agent] ${line}`) : `[agent] ${line}`]);
    }
  }

  #handle(event: DisplayEvent): void {
    if (event.kind !== "thought") this.#thought.close();
    if (event.kind !== "message") this.#flushMessageBuffer();
    switch (event.kind) {
      case "message":
        if (isDecorationChunk(event.text)) {
          this.#flushMessageBuffer();
          this.#options.write(event.text);
          return;
        }
        this.#messageBuffer += event.text;
        return;
      case "thought":
        this.#thought.append(event.text);
        return;
      case "tool_call":
        this.#writeLines([
          `⏺ ${event.title} (${event.status})`,
          ...this.#toolContentLines(event.content),
        ]);
        return;
      case "tool_update": {
        const label = event.title === undefined ? event.toolCallId : `${event.toolCallId} ${event.title}`;
        const status = event.status === undefined ? "" : ` (${event.status})`;
        this.#writeLines([`⏺ ${label}${status}`, ...this.#toolContentLines(event.content)]);
        return;
      }
      case "plan":
        this.#writeLines([
          "Plan:",
          ...event.entries.map((entry) => `  [${entry.status}] ${entry.content}`),
        ]);
        return;
      case "notice":
        this.#writeLines([
          `! ${event.severity}: ${event.title}`,
          ...(event.description === undefined ? [] : [`  ${event.description}`]),
        ]);
        return;
      case "usage": {
        const segment = formatTokensSegment(event.used, event.size);
        if (segment !== null) {
          this.#writeLines([
            this.#options.color ? chalk.bold.cyan(segment) : segment,
          ]);
        }
        return;
      }
      case "subagent":
        this.#writeLines([
          `subagent ${event.title ?? event.sessionId}`,
          ...(event.description === undefined ? [] : [`  ${event.description}`]),
        ]);
        return;
      case "session_message":
        this.#writeLines([
          `session ${event.messageId}: ${this.#summariesToText(event.content)}`,
        ]);
        return;
      case "other":
        this.#writeLines([`update ${event.sessionUpdate}`]);
    }
  }

  #flushMessageBuffer(): void {
    const text = this.#messageBuffer;
    this.#messageBuffer = "";
    if (text.trim().length === 0) return;
    this.#writeLines(this.#renderMessage(text).split("\n"));
  }

  #renderMessage(text: string): string {
    if (this.#marked === null) {
      return wrapAnsi(text.trimEnd(), this.#options.width, { hard: true, trim: false });
    }
    try {
      const rendered = this.#marked.parse(text.trim()) as string;
      return wrapAnsi(rendered.trimEnd(), this.#options.width, { hard: true, trim: false });
    } catch {
      return wrapAnsi(text.trimEnd(), this.#options.width, { hard: true, trim: false });
    }
  }

  #summariesToText(content: ToolContentSummary[]): string {
    return content
      .map((item) => (item.type === "text" ? item.text : `[${item.type}]`))
      .join(" ");
  }

  #toolContentLines(content: ToolContentSummary[]): string[] {
    const lines: string[] = [];
    for (const item of content) {
      if (item.type === "text") {
        lines.push(...item.text.split("\n").map((line) => `  ${line}`));
      } else if (item.type === "terminal") {
        lines.push(`  terminal ${item.terminalId}`);
      } else if (item.type === "diff") {
        lines.push(`  ${item.path}`);
        if (item.oldText !== undefined) {
          lines.push(...this.#diffLines(item.oldText, "-"));
        }
        lines.push(...this.#diffLines(item.newText, "+"));
      } else {
        lines.push(`  [${item.typeName}]`);
      }
    }
    return lines;
  }

  #diffLines(text: string, prefix: string): string[] {
    const all = text.split("\n");
    const shown = all.slice(0, MAX_DIFF_LINES).map((line) => `  ${prefix}${line}`);
    if (all.length > MAX_DIFF_LINES) shown.push("  …");
    return shown;
  }

  #writeLines(lines: string[]): void {
    for (const line of lines) {
      // Tool results and child stderr are untrusted; strip anything that can
      // move the cursor above the fixed header before it reaches the screen.
      this.#options.write(`${sanitizeTerminalText(line)}\n`);
    }
  }
}
