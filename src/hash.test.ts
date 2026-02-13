import { describe, it, expect } from "vitest";
import { hashLine } from "./hash.js";

describe("hashLine", () => {
  it("returns a 2-character hex string", () => {
    const h = hashLine("function hello() {");
    expect(h).toMatch(/^[0-9a-f]{2}$/);
  });

  it("produces the same hash for the same content", () => {
    expect(hashLine("return 42;")).toBe(hashLine("return 42;"));
  });

  it("produces different hashes for different content", () => {
    expect(hashLine("return 42;")).not.toBe(hashLine("return 43;"));
  });

  it("trims whitespace before hashing", () => {
    expect(hashLine("  hello  ")).toBe(hashLine("hello"));
  });

  it("handles empty strings", () => {
    const h = hashLine("");
    expect(h).toMatch(/^[0-9a-f]{2}$/);
  });

  it("handles only-whitespace strings as empty", () => {
    expect(hashLine("   ")).toBe(hashLine(""));
  });

  it("is case-sensitive", () => {
    expect(hashLine("Hello")).not.toBe(hashLine("hello"));
  });
});
