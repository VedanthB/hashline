import { readFile, writeFile } from "node:fs/promises";
import { hashLine } from "./hash.js";

// ── Operation types ──────────────────────────────────────────────

export interface ReplaceOp {
  readonly kind: "replace";
  readonly lineNum: number;
  readonly hash: string;
  readonly newContent: string;
}

export interface ReplaceRangeOp {
  readonly kind: "replaceRange";
  readonly startLineNum: number;
  readonly startHash: string;
  readonly endLineNum: number;
  readonly endHash: string;
  readonly newContent: string;
}

export interface InsertAfterOp {
  readonly kind: "insertAfter";
  readonly lineNum: number;
  readonly hash: string;
  readonly newContent: string;
}

export interface DeleteOp {
  readonly kind: "delete";
  readonly lineNum: number;
  readonly hash: string;
}

export interface DeleteRangeOp {
  readonly kind: "deleteRange";
  readonly startLineNum: number;
  readonly startHash: string;
  readonly endLineNum: number;
  readonly endHash: string;
}

export interface VerifyOp {
  readonly kind: "verify";
  readonly lineNum: number;
  readonly hash: string;
}

export type EditOperation =
  | ReplaceOp
  | ReplaceRangeOp
  | InsertAfterOp
  | DeleteOp
  | DeleteRangeOp
  | VerifyOp;

// ── Result types ─────────────────────────────────────────────────

export interface EditError {
  readonly operation: EditOperation;
  readonly reason: string;
}

export interface EditResult {
  readonly applied: number;
  readonly errors: readonly EditError[];
}

// ── Verification ─────────────────────────────────────────────────

function verifyHash(lines: readonly string[], lineNum: number, expectedHash: string): string | null {
  const idx = lineNum - 1;
  if (idx < 0 || idx >= lines.length) {
    return `Line ${lineNum} out of range (file has ${lines.length} lines)`;
  }
  const actual = hashLine(lines[idx]!);
  if (actual !== expectedHash) {
    return `Hash mismatch at line ${lineNum}: expected ${expectedHash}, got ${actual}`;
  }
  return null;
}

// ── Sort key: we process operations bottom-up to keep indices stable ─

function opSortKey(op: EditOperation): number {
  switch (op.kind) {
    case "replace":
    case "insertAfter":
    case "delete":
    case "verify":
      return op.lineNum;
    case "replaceRange":
    case "deleteRange":
      return op.startLineNum;
  }
}

// ── Core ─────────────────────────────────────────────────────────

export async function applyEdits(
  filePath: string,
  operations: readonly EditOperation[],
): Promise<EditResult> {
  const raw = await readFile(filePath, "utf-8");
  const lines = raw.split("\n");

  // Phase 1: Validate ALL hashes before touching anything (atomic)
  const errors: EditError[] = [];
  for (const op of operations) {
    switch (op.kind) {
      case "replace":
      case "insertAfter":
      case "delete":
      case "verify": {
        const err = verifyHash(lines, op.lineNum, op.hash);
        if (err) errors.push({ operation: op, reason: err });
        break;
      }
      case "replaceRange":
      case "deleteRange": {
        const errStart = verifyHash(lines, op.startLineNum, op.startHash);
        if (errStart) errors.push({ operation: op, reason: errStart });
        const errEnd = verifyHash(lines, op.endLineNum, op.endHash);
        if (errEnd) errors.push({ operation: op, reason: errEnd });
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { applied: 0, errors };
  }

  // Phase 2: Sort by line number descending so splices don't shift indices
  const sorted = [...operations].sort((a, b) => opSortKey(b) - opSortKey(a));

  let applied = 0;
  for (const op of sorted) {
    switch (op.kind) {
      case "replace": {
        lines[op.lineNum - 1] = op.newContent;
        applied++;
        break;
      }
      case "replaceRange": {
        const newLines = op.newContent.split("\n");
        lines.splice(op.startLineNum - 1, op.endLineNum - op.startLineNum + 1, ...newLines);
        applied++;
        break;
      }
      case "insertAfter": {
        const newLines = op.newContent.split("\n");
        lines.splice(op.lineNum, 0, ...newLines);
        applied++;
        break;
      }
      case "delete": {
        lines.splice(op.lineNum - 1, 1);
        applied++;
        break;
      }
      case "deleteRange": {
        lines.splice(op.startLineNum - 1, op.endLineNum - op.startLineNum + 1);
        applied++;
        break;
      }
      case "verify": {
        // Already verified in phase 1
        applied++;
        break;
      }
    }
  }

  await writeFile(filePath, lines.join("\n"), "utf-8");
  return { applied, errors: [] };
}
