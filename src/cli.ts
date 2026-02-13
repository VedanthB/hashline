#!/usr/bin/env node

import { readFileHashlined } from "./read.js";
import { applyEdits, type EditOperation } from "./edit.js";

const [, , command, ...args] = process.argv;

async function main(): Promise<void> {
  switch (command) {
    case "read": {
      const filePath = args[0];
      if (!filePath) {
        console.error("Usage: hashline read <file>");
        process.exit(1);
      }
      const result = await readFileHashlined(filePath);
      for (const line of result.lines) {
        console.log(line.formatted);
      }
      break;
    }

    case "edit": {
      const filePath = args[0];
      const opsJson = args[1];
      if (!filePath || !opsJson) {
        console.error("Usage: hashline edit <file> '<json operations>'");
        console.error("");
        console.error("Operations JSON is an array of edit operations:");
        console.error('  [{"kind":"replace","lineNum":2,"hash":"f1","newContent":"new line"}]');
        console.error("");
        console.error("Kinds: replace, replaceRange, insertAfter, delete, deleteRange, verify");
        process.exit(1);
      }

      let operations: EditOperation[];
      try {
        operations = JSON.parse(opsJson) as EditOperation[];
      } catch {
        console.error("Invalid JSON for operations");
        process.exit(1);
      }

      const result = await applyEdits(filePath, operations);
      if (result.errors.length > 0) {
        console.error(`Edit failed. ${result.errors.length} error(s):`);
        for (const err of result.errors) {
          console.error(`  - ${err.reason}`);
        }
        process.exit(1);
      }
      console.log(`Applied ${result.applied} operation(s) successfully.`);
      break;
    }

    case "verify": {
      const filePath = args[0];
      if (!filePath) {
        console.error("Usage: hashline verify <file>");
        console.error("Reads file and outputs hashlined content (same as read).");
        process.exit(1);
      }
      const result = await readFileHashlined(filePath);
      for (const line of result.lines) {
        console.log(line.formatted);
      }
      break;
    }

    default:
      console.error("hashline - Content-hash-tagged line references for safe file edits");
      console.error("");
      console.error("Commands:");
      console.error("  hashline read <file>                    Read file with hashline tags");
      console.error("  hashline edit <file> '<operations>'     Apply edits using hash references");
      console.error("  hashline verify <file>                  Verify/display current hashes");
      console.error("");
      console.error("Example:");
      console.error("  hashline read src/index.ts");
      console.error('  hashline edit src/index.ts \'[{"kind":"replace","lineNum":2,"hash":"f1","newContent":"new"}]\'');
      process.exit(command === undefined ? 0 : 1);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
