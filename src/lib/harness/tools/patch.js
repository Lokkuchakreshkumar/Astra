/**
 * Unified-diff parser + applier for patch-based editing (Phase 09).
 * The agent proposes a diff; the harness applies it inside the workspace
 * with context verification — never uncontrolled whole-file replacement.
 */

export class PatchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Parse a unified diff into per-file patches:
 * [{ oldPath, newPath, hunks: [{ oldStart, oldCount, newStart, newCount, lines }], isNew, isDelete }]
 */
export function parseUnifiedDiff(diffText) {
  if (typeof diffText !== "string" || !diffText.trim()) {
    throw new PatchError("PATCH_EMPTY", "empty diff");
  }
  // A trailing newline is the diff's own terminator, not a hunk line.
  const lines = (diffText.endsWith("\n") ? diffText.slice(0, -1) : diffText).split("\n");
  const patches = [];
  let current = null;
  let hunk = null;

  const flushHunk = () => {
    if (current && hunk) current.hunks.push(hunk);
    hunk = null;
  };
  const flushPatch = () => {
    flushHunk();
    if (current) patches.push(current);
    current = null;
  };

  for (const line of lines) {
    if (line.startsWith("diff --git") || line.startsWith("Index:")) {
      flushPatch();
      continue;
    }
    if (line.startsWith("--- ")) {
      flushPatch();
      current = { oldPath: normalizePatchPath(line.slice(4)), newPath: null, hunks: [], isNew: false, isDelete: false };
      if (current.oldPath === "/dev/null") current.isNew = true;
      continue;
    }
    if (!current) continue;
    if (line.startsWith("+++ ")) {
      current.newPath = normalizePatchPath(line.slice(4));
      if (current.newPath === "/dev/null") current.isDelete = true;
      continue;
    }
    const hunkMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunkMatch) {
      flushHunk();
      hunk = {
        oldStart: Number(hunkMatch[1]),
        oldCount: hunkMatch[2] === undefined ? 1 : Number(hunkMatch[2]),
        newStart: Number(hunkMatch[3]),
        newCount: hunkMatch[4] === undefined ? 1 : Number(hunkMatch[4]),
        lines: [],
      };
      continue;
    }
    if (hunk && (line.startsWith(" ") || line.startsWith("+") || line.startsWith("-") || line === "")) {
      hunk.lines.push(line);
      continue;
    }
    if (hunk && line.startsWith("\\")) {
      // "\ No newline at end of file" — tolerated, newline handling is normalized.
      continue;
    }
  }
  flushPatch();

  if (!patches.length || patches.some((p) => !p.newPath && !p.isDelete)) {
    throw new PatchError("PATCH_INVALID", "could not parse a valid unified diff");
  }
  return patches;
}

function normalizePatchPath(p) {
  const trimmed = p.trim().split(/\s+/)[0];
  if (trimmed === "/dev/null") return trimmed;
  return trimmed.replace(/^[ab]\//, ""); // strip git a/ b/ prefixes
}

/**
 * Apply one parsed patch to file content (string). Returns new content.
 * Context lines must match exactly — otherwise the patch is stale and we
 * fail closed rather than producing a corrupt file.
 */
export function applyFilePatch(original, patch) {
  const oldLines = original === null ? [] : original.split("\n");
  const result = [...oldLines];
  let offset = 0;

  for (const hunk of patch.hunks) {
    const at = hunk.oldStart - 1 + offset;
    const expected = hunk.lines.filter((l) => l.startsWith(" ") || l.startsWith("-")).map((l) => l.slice(1));
    const actual = result.slice(at, at + expected.length);
    if (actual.length !== expected.length || !expected.every((l, i) => actual[i] === l)) {
      throw new PatchError(
        "PATCH_CONTEXT_MISMATCH",
        `context mismatch at hunk @@ -${hunk.oldStart},${hunk.oldCount} — file changed since the patch was made`
      );
    }
    const replacement = hunk.lines
      .filter((l) => l.startsWith(" ") || l.startsWith("+"))
      .map((l) => l.slice(1));
    result.splice(at, expected.length, ...replacement);
    offset += replacement.length - expected.length;
  }
  return result.join("\n");
}
