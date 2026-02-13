import { readFile } from "node:fs/promises";
import { hashLine } from "./hash.js";

/** A single tagged line. */
export interface TaggedLine {
  /** 1-based line number */
  readonly lineNum: number;
  /** 2-char content hash */
  readonly hash: string;
  /** Original line content (unchanged) */
  readonly content: string;
  /** Formatted string: `lineNum:hash|content` */
  readonly formatted: string;
}

/** Result of reading a file with hashline tags. */
export interface ReadResult {
  readonly filePath: string;
  readonly lines: readonly TaggedLine[];
}

/** Tag an array of raw lines, returning TaggedLine objects. */
export function formatHashlined(lines: readonly string[]): TaggedLine[] {
  return lines.map((content, i) => {
    const lineNum = i + 1;
    const hash = hashLine(content);
    return {
      lineNum,
      hash,
      content,
      formatted: `${lineNum}:${hash}|${content}`,
    };
  });
}

/** Parse hashline-formatted text back into structured data. */
export function parseHashlined(text: string): TaggedLine[] {
  return text.split("\n").filter(Boolean).map((line) => {
    const pipeIdx = line.indexOf("|");
    if (pipeIdx === -1) throw new Error(`Invalid hashline format: ${line}`);
    const prefix = line.slice(0, pipeIdx);
    const content = line.slice(pipeIdx + 1);
    const colonIdx = prefix.indexOf(":");
    if (colonIdx === -1) throw new Error(`Invalid hashline prefix: ${prefix}`);
    const lineNum = parseInt(prefix.slice(0, colonIdx), 10);
    const hash = prefix.slice(colonIdx + 1);
    return {
      lineNum,
      hash,
      content,
      formatted: line,
    };
  });
}

/** Read a file and return its content with hashline tags. */
export async function readFileHashlined(filePath: string): Promise<ReadResult> {
  const raw = await readFile(filePath, "utf-8");
  const rawLines = raw.split("\n");
  const lines = formatHashlined(rawLines);
  return { filePath, lines };
}
