/**
 * deleteFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { deleteFile } from "../../src/tools/deleteFile.js";

const TEST_DIR = join(tmpdir(), `deletefile-test-${Date.now()}`);

describe("deleteFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe("file mode", () => {
    it("deletes the file", () => {
      const file = join(TEST_DIR, "del.txt");
      writeFileSync(file, "content");
      const result = deleteFile({ path: file, mode: "file" }, {} as never);
      expect(result.status).toBe("success");
      expect(existsSync(file)).toBe(false);
    });

    it("returns already_absent when file doesn't exist", () => {
      const file = join(TEST_DIR, "nope.txt");
      const result = deleteFile({ path: file, mode: "file" }, {} as never);
      expect(result.status).toBe("success");
      expect(result.data).toMatchObject({ already_absent: true });
    });
  });

  describe("block mode", () => {
    function makeContext(initialContent: string) {
      const path = join(TEST_DIR, "code.ts");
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

    it("deletes a function block (C-style braces)", () => {
      const initial = `function keep() {
  return 1;
}

function remove() {
  return 2;
}

function after() {
  return 3;
}`;
      const { path, ctx } = makeContext(initial);
      const result = deleteFile(
        { path, mode: "block", target: "function remove" },
        ctx
      );
      expect(result.status).toBe("success");
      const result_content = readFileSync(path, "utf8");
      expect(result_content).toContain("function keep");
      expect(result_content).toContain("function after");
      expect(result_content).not.toContain("function remove");
      expect(result_content).not.toContain("return 2;");
    });

    it("throws when target not found", () => {
      const { path, ctx } = makeContext("foo\nbar");
      expect(() =>
        deleteFile({ path, mode: "block", target: "nonexistent" }, ctx)
      ).toThrow(/not found/);
    });
  });
});
