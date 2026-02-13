import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { applyEdits } from "./edit.js";
import { readFileHashlined } from "./read.js";
import { writeFileSync, readFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const TEST_DIR = join(tmpdir(), "hashline-edit-test-" + process.pid);

beforeEach(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

function writeTmp(name: string, content: string): string {
  const p = join(TEST_DIR, name);
  writeFileSync(p, content, "utf-8");
  return p;
}

function readTmp(p: string): string {
  return readFileSync(p, "utf-8");
}

describe("applyEdits - replace", () => {
  it("replaces a single line by hash reference", async () => {
    const p = writeTmp("replace.ts", "const x = 1;\nconst y = 2;\nconst z = 3;\n");
    const { lines } = await readFileHashlined(p);
    const line2 = lines[1]!;

    const result = await applyEdits(p, [
      { kind: "replace", lineNum: line2.lineNum, hash: line2.hash, newContent: "const y = 999;" },
    ]);

    expect(result.applied).toBe(1);
    const content = readTmp(p);
    expect(content).toBe("const x = 1;\nconst y = 999;\nconst z = 3;\n");
  });

  it("rejects if hash does not match (file was modified)", async () => {
    const p = writeTmp("stale.ts", "const x = 1;\nconst y = 2;\n");
    const { lines } = await readFileHashlined(p);
    const line1 = lines[0]!;

    // Modify the file behind our back
    writeFileSync(p, "const x = 999;\nconst y = 2;\n");

    const result = await applyEdits(p, [
      { kind: "replace", lineNum: line1.lineNum, hash: line1.hash, newContent: "const x = 42;" },
    ]);

    expect(result.applied).toBe(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.reason).toContain("mismatch");
  });
});

describe("applyEdits - replaceRange", () => {
  it("replaces a range of lines", async () => {
    const p = writeTmp("range.ts", "a\nb\nc\nd\ne\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      {
        kind: "replaceRange",
        startLineNum: lines[1]!.lineNum,
        startHash: lines[1]!.hash,
        endLineNum: lines[3]!.lineNum,
        endHash: lines[3]!.hash,
        newContent: "X\nY",
      },
    ]);

    expect(result.applied).toBe(1);
    const content = readTmp(p);
    expect(content).toBe("a\nX\nY\ne\n");
  });
});

describe("applyEdits - insertAfter", () => {
  it("inserts content after a referenced line", async () => {
    const p = writeTmp("insert.ts", "line1\nline2\nline3\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      {
        kind: "insertAfter",
        lineNum: lines[1]!.lineNum,
        hash: lines[1]!.hash,
        newContent: "inserted_a\ninserted_b",
      },
    ]);

    expect(result.applied).toBe(1);
    const content = readTmp(p);
    expect(content).toBe("line1\nline2\ninserted_a\ninserted_b\nline3\n");
  });
});

describe("applyEdits - delete", () => {
  it("deletes a single line", async () => {
    const p = writeTmp("delete.ts", "keep\nremove\nkeep2\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      { kind: "delete", lineNum: lines[1]!.lineNum, hash: lines[1]!.hash },
    ]);

    expect(result.applied).toBe(1);
    const content = readTmp(p);
    expect(content).toBe("keep\nkeep2\n");
  });
});

describe("applyEdits - deleteRange", () => {
  it("deletes a range of lines", async () => {
    const p = writeTmp("delrange.ts", "a\nb\nc\nd\ne\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      {
        kind: "deleteRange",
        startLineNum: lines[1]!.lineNum,
        startHash: lines[1]!.hash,
        endLineNum: lines[3]!.lineNum,
        endHash: lines[3]!.hash,
      },
    ]);

    expect(result.applied).toBe(1);
    const content = readTmp(p);
    expect(content).toBe("a\ne\n");
  });
});

describe("applyEdits - multiple operations", () => {
  it("applies multiple non-overlapping edits (processed bottom-up)", async () => {
    const p = writeTmp("multi.ts", "a\nb\nc\nd\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      { kind: "replace", lineNum: lines[0]!.lineNum, hash: lines[0]!.hash, newContent: "A" },
      { kind: "replace", lineNum: lines[2]!.lineNum, hash: lines[2]!.hash, newContent: "C" },
    ]);

    expect(result.applied).toBe(2);
    const content = readTmp(p);
    expect(content).toBe("A\nb\nC\nd\n");
  });

  it("rejects all operations if any hash fails (atomic)", async () => {
    const p = writeTmp("atomic.ts", "a\nb\nc\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      { kind: "replace", lineNum: lines[0]!.lineNum, hash: lines[0]!.hash, newContent: "A" },
      { kind: "replace", lineNum: lines[1]!.lineNum, hash: "zz", newContent: "B" }, // bad hash
    ]);

    expect(result.applied).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);
    // File should be unchanged
    const content = readTmp(p);
    expect(content).toBe("a\nb\nc\n");
  });
});

describe("applyEdits - verify", () => {
  it("verify operation checks hash without modifying", async () => {
    const p = writeTmp("verify.ts", "hello\nworld\n");
    const { lines } = await readFileHashlined(p);

    const result = await applyEdits(p, [
      { kind: "verify", lineNum: lines[0]!.lineNum, hash: lines[0]!.hash },
    ]);

    expect(result.applied).toBe(1);
    expect(result.errors).toHaveLength(0);
    // File unchanged
    expect(readTmp(p)).toBe("hello\nworld\n");
  });
});
