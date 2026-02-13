import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileHashlined, formatHashlined, parseHashlined } from "./read.js";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const TEST_DIR = join(tmpdir(), "hashline-test-" + process.pid);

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

describe("formatHashlined", () => {
  it("tags each line with lineNumber:hash|content", () => {
    const lines = ["function hello() {", '  return "world";', "}"];
    const result = formatHashlined(lines);
    expect(result).toHaveLength(3);
    for (const tagged of result) {
      expect(tagged.formatted).toMatch(/^\d+:[0-9a-f]{2}\|.*/);
    }
  });

  it("includes correct line numbers starting at 1", () => {
    const lines = ["a", "b", "c"];
    const result = formatHashlined(lines);
    expect(result[0]!.lineNum).toBe(1);
    expect(result[1]!.lineNum).toBe(2);
    expect(result[2]!.lineNum).toBe(3);
  });

  it("preserves original content after the pipe", () => {
    const lines = ["  indented line"];
    const result = formatHashlined(lines);
    expect(result[0]!.formatted).toContain("|  indented line");
  });

  it("handles empty lines", () => {
    const lines = ["hello", "", "world"];
    const result = formatHashlined(lines);
    expect(result).toHaveLength(3);
    expect(result[1]!.formatted).toMatch(/^2:[0-9a-f]{2}\|$/);
  });
});

describe("parseHashlined", () => {
  it("roundtrips with formatHashlined", () => {
    const original = ["function hello() {", '  return "world";', "}"];
    const formatted = formatHashlined(original);
    const text = formatted.map((t) => t.formatted).join("\n");
    const parsed = parseHashlined(text);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]!.lineNum).toBe(1);
    expect(parsed[0]!.content).toBe("function hello() {");
  });

  it("extracts hash correctly", () => {
    const original = ["hello"];
    const formatted = formatHashlined(original);
    const parsed = parseHashlined(formatted[0]!.formatted);
    expect(parsed[0]!.hash).toBe(formatted[0]!.hash);
  });
});

describe("readFileHashlined", () => {
  it("reads a file and returns hashlined content", async () => {
    const p = writeTmp("test.ts", 'const x = 1;\nconst y = 2;\nconsole.log(x + y);\n');
    const result = await readFileHashlined(p);
    expect(result.lines).toHaveLength(4); // trailing newline = empty last line
    expect(result.lines[0]!.formatted).toMatch(/^1:[0-9a-f]{2}\|const x = 1;$/);
  });

  it("returns file path in result", async () => {
    const p = writeTmp("hello.txt", "hello\n");
    const result = await readFileHashlined(p);
    expect(result.filePath).toBe(p);
  });

  it("throws on non-existent file", async () => {
    await expect(readFileHashlined("/tmp/nonexistent-hashline-xyz")).rejects.toThrow();
  });
});
