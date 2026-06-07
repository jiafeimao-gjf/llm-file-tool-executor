/**
 * editFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { editFile } from "../../src/tools/editFile.js";
import { MatchNotFoundError, AmbiguousMatchError, NoOpEditError } from "../../src/errors.js";

const TEST_DIR = join(tmpdir(), `editfile-test-${Date.now()}`);

function makeContext(initialContent: string) {
  const path = join(TEST_DIR, "test.ts");
  writeFileSync(path, initialContent, "utf8");
  const ctx = {
    verifyUnchanged: () => undefined,
    backup: () => "",
    recordRead: () => undefined,
    readContent: () => initialContent,
  };
  return { path, ctx };
}

describe("editFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("replaces a single line", () => {
    const { path, ctx } = makeContext("let x = 1;\nlet y = 2;");
    const result = editFile(
      { path, edits: [{ old_text: "let x = 1;", new_text: "let x = 100;" }] },
      ctx
    );
    expect(result.status).toBe("success");
    expect(readFileSync(path, "utf8")).toBe("let x = 100;\nlet y = 2;");
    expect(result.data).toMatchObject({ applied: 1 });
  });

  it("applies multiple edits in order", () => {
    const initial = "aaa\nbbb\nccc\nddd";
    const { path, ctx } = makeContext(initial);
    const result = editFile(
      {
        path,
        edits: [
          { old_text: "aaa", new_text: "AAA" },
          { old_text: "ccc", new_text: "CCC" },
        ],
      },
      ctx
    );
    expect(result.status).toBe("success");
    expect(readFileSync(path, "utf8")).toBe("AAA\nbbb\nCCC\nddd");
    expect(result.data).toMatchObject({ applied: 2 });
  });

  it("computes diff summary", () => {
    const initial = "line1\nline2\nline3";
    const { path, ctx } = makeContext(initial);
    const result = editFile(
      {
        path,
        edits: [{ old_text: "line1\nline2", new_text: "newline1\nnewline2" }],
      },
      ctx
    );
    expect(result.data).toHaveProperty("diff_summary");
  });

  it("uses three-level matching (anchor fallback)", () => {
    const initial = `function foo() {
  // body line 1
  // body line 2
  // body line 3
}`;
    const { path, ctx } = makeContext(initial);
    // 头尾各 2 行匹配，中间 1 行模糊
    const pattern = `function foo() {
  // body line 1
  // body line 3
}`;
    const result = editFile(
      {
        path,
        edits: [
          {
            old_text: pattern,
            new_text: `function foo() {
  // replaced
}`,
          },
        ],
      },
      ctx
    );
    expect(result.status).toBe("success");
    expect(readFileSync(path, "utf8")).toBe(`function foo() {
  // replaced
}`);
  });

  it("throws MatchNotFoundError when pattern absent", () => {
    const { path, ctx } = makeContext("foo\nbar");
    expect(() =>
      editFile(
        {
          path,
          edits: [{ old_text: "nonexistent text here", new_text: "x" }],
        },
        ctx
      )
    ).toThrow(MatchNotFoundError);
  });

  it("throws AmbiguousMatchError for duplicate patterns", () => {
    const initial = "dup\nmiddle\ndup";
    const { path, ctx } = makeContext(initial);
    expect(() =>
      editFile(
        {
          path,
          edits: [{ old_text: "dup", new_text: "DUP" }],
        },
        ctx
      )
    ).toThrow(AmbiguousMatchError);
  });

  it("throws NoOpEditError when new_text equals old_text", () => {
    const { path, ctx } = makeContext("foo");
    expect(() =>
      editFile(
        { path, edits: [{ old_text: "foo", new_text: "foo" }] },
        ctx
      )
    ).toThrow(NoOpEditError);
  });

  it("returns success with no edits", () => {
    const { path, ctx } = makeContext("foo");
    const result = editFile({ path, edits: [] }, ctx);
    expect(result.status).toBe("success");
    expect(result.data).toMatchObject({ applied: 0 });
  });
});
