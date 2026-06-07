/**
 * insertFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { insertFile } from "../../src/tools/insertFile.js";

const TEST_DIR = join(tmpdir(), `insertfile-test-${Date.now()}`);

function makeContext(initialContent: string) {
  const path = join(TEST_DIR, "test.ts");
  writeFileSync(path, initialContent, "utf8");
  return {
    path,
    ctx: {
      verifyUnchanged: () => undefined,
      backup: () => "",
      recordRead: () => undefined,
      readContent: () => initialContent,
    },
  };
}

describe("insertFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("inserts after an anchor", () => {
    const initial = "line1\nline2\nline3";
    const { path, ctx } = makeContext(initial);
    const result = insertFile(
      { path, mode: "after", anchor: "line1", content: "inserted" },
      ctx
    );
    expect(result.status).toBe("success");
    expect(readFileSync(path, "utf8")).toBe("line1\ninserted\nline2\nline3");
  });

  it("inserts before an anchor", () => {
    const initial = "line1\nline2\nline3";
    const { path, ctx } = makeContext(initial);
    insertFile(
      { path, mode: "before", anchor: "line3", content: "inserted" },
      ctx
    );
    expect(readFileSync(path, "utf8")).toBe("line1\nline2\ninserted\nline3");
  });

  it("inserts at specific line number", () => {
    const initial = "line1\nline2\nline3";
    const { path, ctx } = makeContext(initial);
    insertFile(
      { path, mode: "at_line", at_line: 2, content: "inserted" },
      ctx
    );
    expect(readFileSync(path, "utf8")).toBe("line1\ninserted\nline2\nline3");
  });

  it("inserts multi-line content", () => {
    const initial = "a\nb";
    const { path, ctx } = makeContext(initial);
    insertFile(
      { path, mode: "after", anchor: "a", content: "x\ny\nz" },
      ctx
    );
    expect(readFileSync(path, "utf8")).toBe("a\nx\ny\nz\nb");
  });

  it("throws when anchor mode missing anchor", () => {
    const { path, ctx } = makeContext("a\nb");
    expect(() =>
      insertFile({ path, mode: "after", content: "x" }, ctx)
    ).toThrow(/anchor/);
  });

  it("throws when at_line mode missing line", () => {
    const { path, ctx } = makeContext("a\nb");
    expect(() =>
      insertFile({ path, mode: "at_line", content: "x" }, ctx)
    ).toThrow(/at_line/);
  });
});
