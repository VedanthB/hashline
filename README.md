# hashline

[![npm version](https://img.shields.io/npm/v/hashline.svg)](https://www.npmjs.com/package/hashline)
[![test coverage](https://img.shields.io/badge/coverage-95.89%25-brightgreen)](https://github.com/VedanthB/hashline)
[![license](https://img.shields.io/npm/l/hashline.svg)](https://github.com/VedanthB/hashline/blob/main/LICENSE)

Content-hash-tagged line references for safe, verifiable file edits by LLMs.

## The Problem

Every coding agent struggles with file editing. `str_replace` fails when the model can't reproduce exact whitespace. `apply_patch` requires format-specific training. Cursor literally trained a separate 70B model just to merge edits. The [harness problem](https://blog.can.ac/2026/02/12/the-harness-problem/) is real.

## The Concept

When a model reads a file, every line comes back tagged with a 2-character content hash:

```
1:a3|function hello() {
2:f1|  return "world";
3:0e|}
```

When editing, the model references those tags — no need to reproduce old content:

```json
[{"kind": "replace", "lineNum": 2, "hash": "f1", "newContent": "  return \"universe\";"}]
```

If the file changed since the last read, the hashes won't match → **edit safely rejected before anything gets corrupted**.

The model doesn't need to reproduce old content, whitespace, or context. It just needs a 2-char tag it already saw. If it can recall the tag, it knows what it's editing.

## Install

```bash
npm install hashline
```

## Library Usage

```typescript
import { readFileHashlined, applyEdits } from "hashline";

// Read a file with hashline tags
const result = await readFileHashlined("src/index.ts");
for (const line of result.lines) {
  console.log(line.formatted);
  // 1:a3|import { foo } from "./bar";
  // 2:f1|
  // 3:0e|export function main() {
}

// Apply edits using hash references
const editResult = await applyEdits("src/index.ts", [
  // Replace a single line
  { kind: "replace", lineNum: 3, hash: "0e", newContent: "export async function main() {" },

  // Insert after a line
  { kind: "insertAfter", lineNum: 1, hash: "a3", newContent: 'import { baz } from "./qux";' },

  // Delete a line
  { kind: "delete", lineNum: 5, hash: "c2" },

  // Replace a range of lines
  {
    kind: "replaceRange",
    startLineNum: 10, startHash: "ab",
    endLineNum: 15, endHash: "cd",
    newContent: "// simplified\nreturn result;",
  },

  // Delete a range
  {
    kind: "deleteRange",
    startLineNum: 20, startHash: "ef",
    endLineNum: 25, endHash: "12",
  },

  // Verify a line hasn't changed (no modification)
  { kind: "verify", lineNum: 1, hash: "a3" },
]);

if (editResult.errors.length > 0) {
  console.error("Edit failed:", editResult.errors);
} else {
  console.log(`Applied ${editResult.applied} operations`);
}
```

## CLI Usage

```bash
# Read a file with hashline tags
npx hashline read src/index.ts

# Apply edits
npx hashline edit src/index.ts '[{"kind":"replace","lineNum":2,"hash":"f1","newContent":"new content"}]'

# Verify current hashes
npx hashline verify src/index.ts
```

## Operations

| Kind | Description | Required Fields |
|------|-------------|-----------------|
| `replace` | Replace a single line | `lineNum`, `hash`, `newContent` |
| `replaceRange` | Replace a range of lines | `startLineNum`, `startHash`, `endLineNum`, `endHash`, `newContent` |
| `insertAfter` | Insert content after a line | `lineNum`, `hash`, `newContent` |
| `delete` | Delete a single line | `lineNum`, `hash` |
| `deleteRange` | Delete a range of lines | `startLineNum`, `startHash`, `endLineNum`, `endHash` |
| `verify` | Check a line's hash (no modification) | `lineNum`, `hash` |

## Safety Model

**Edits are atomic.** All hashes are verified before any changes are made. If *any* operation has a hash mismatch, the *entire* batch is rejected and the file remains untouched.

This means:
- If someone (or another agent) modifies the file between your `read` and `edit`, the edit fails safely
- No partial applies — it's all or nothing
- The model must have recently read the file to have valid hashes

## How It Works

1. **Hash function**: FNV-1a on the trimmed line content, folded to 1 byte (2 hex chars)
2. **Trimming**: Whitespace is stripped before hashing, so indentation changes don't break references
3. **Collision**: 256 possible values per line — collisions exist but are paired with line numbers for disambiguation
4. **Verification**: `lineNum:hash` together form the anchor — both must match

## Integrating with Your Agent

To add hashline to a coding agent:

1. Replace your `read_file` tool output with `readFileHashlined()` — lines come back tagged
2. Replace your `edit_file` tool with `applyEdits()` — model references tags instead of reproducing content
3. That's it. The model naturally adapts to using the tags it just saw.

## Inspired By

[The Harness Problem](https://blog.can.ac/2026/02/12/the-harness-problem/) by Can Balioglu — which showed that changing just the edit tool improved 15 LLMs at coding, with some models seeing 10x improvement.

## License

MIT
