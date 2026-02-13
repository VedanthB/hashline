/**
 * FNV-1a hash producing a 2-character hex tag.
 *
 * We hash the trimmed line content so that indentation changes
 * don't silently invalidate references (the original content is
 * preserved — only the tag is computed from trimmed text).
 */
export function hashLine(line: string): string {
  const trimmed = line.trim();
  // FNV-1a 32-bit
  let h = 0x811c9dc5;
  for (let i = 0; i < trimmed.length; i++) {
    h ^= trimmed.charCodeAt(i);
    // Math.imul handles 32-bit multiply correctly
    h = Math.imul(h, 0x01000193);
  }
  // Take the low byte XOR'd with the high byte for 2 hex chars
  const folded = ((h >>> 0) ^ ((h >>> 8) & 0xff) ^ ((h >>> 16) & 0xff) ^ ((h >>> 24) & 0xff)) & 0xff;
  return folded.toString(16).padStart(2, "0");
}
