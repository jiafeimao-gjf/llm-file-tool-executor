/**
 * ToolExecutor 集成测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ToolExecutor } from "../src/executor.js";
import { ReadBeforeEditGuardError, FileModifiedExternallyError } from "../src/errors.js";

const TEST_DIR = join(tmpdir(), `executor-test-${Date.now()}`);

describe("ToolExecutor", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe("call() dispatcher", () => {
    it("routes to correct tool by name", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "a.txt");
      const result = executor.call("write_file", { path: file, content: "x" });
      expect(result.status).toBe("success");
      expect(readFileSync(file, "utf8")).toBe("x");
    });

    it("throws on unknown tool", () => {
      const executor = new ToolExecutor();
      expect(() => executor.call("unknown_tool", {})).toThrow(/Unknown tool/);
    });
  });

  describe("read_file → edit_file flow", () => {
    it("blocks edit_file when file was not read first", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "a.txt");
      writeFileSync(file, "original", "utf8");
      expect(() =>
        executor.call("edit_file", {
          path: file,
          edits: [{ old_text: "original", new_text: "modified" }],
        })
      ).toThrow(ReadBeforeEditGuardError);
    });

    it("allows edit_file after read_file", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "a.txt");
      writeFileSync(file, "original", "utf8");
      executor.call("read_file", { path: file });
      const result = executor.call("edit_file", {
        path: file,
        edits: [{ old_text: "original", new_text: "modified" }],
      });
      expect(result.status).toBe("success");
      expect(readFileSync(file, "utf8")).toBe("modified");
    });

    it("detects external modification between read and edit", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "a.txt");
      writeFileSync(file, "original", "utf8");
      executor.call("read_file", { path: file });
      // 外部修改
      writeFileSync(file, "external change", "utf8");
      expect(() =>
        executor.call("edit_file", {
          path: file,
          edits: [{ old_text: "original", new_text: "modified" }],
        })
      ).toThrow(FileModifiedExternallyError);
    });
  });

  describe("write_file bypasses read guard", () => {
    it("allows write_file even without prior read", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "new.txt");
      const result = executor.call("write_file", { path: file, content: "hello" });
      expect(result.status).toBe("success");
      expect(readFileSync(file, "utf8")).toBe("hello");
    });
  });

  describe("requireReadBeforeEdit option", () => {
    it("disables read guard when set to false", () => {
      const executor = new ToolExecutor({ requireReadBeforeEdit: false });
      const file = join(TEST_DIR, "a.txt");
      writeFileSync(file, "original", "utf8");
      // 不读，直接编辑 - 应该不抛错
      const result = executor.call("edit_file", {
        path: file,
        edits: [{ old_text: "original", new_text: "modified" }],
      });
      expect(result.status).toBe("success");
    });
  });

  describe("full CRUD lifecycle", () => {
    it("supports create → read → edit → delete", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "code.ts");

      // 1. Create
      executor.call("write_file", { path: file, content: "let x = 1;\nlet y = 2;" });

      // 2. Read
      const readResult = executor.call("read_file", { path: file });
      expect((readResult.data as { content: string }).content).toContain("let x = 1;");

      // 3. Edit
      executor.call("edit_file", {
        path: file,
        edits: [{ old_text: "let x = 1;", new_text: "let x = 100;" }],
      });
      expect(readFileSync(file, "utf8")).toBe("let x = 100;\nlet y = 2;");

      // 4. Delete file
      executor.call("delete_file", { path: file, mode: "file" });
      expect(existsSync(file)).toBe(false);
    });
  });

  describe("cleanup", () => {
    it("clears all internal state", () => {
      const executor = new ToolExecutor();
      const file = join(TEST_DIR, "a.txt");
      writeFileSync(file, "x", "utf8");
      executor.call("read_file", { path: file });
      executor.cleanup();
      expect(() => executor.call("edit_file", {
        path: file,
        edits: [{ old_text: "x", new_text: "y" }],
      })).toThrow(ReadBeforeEditGuardError);
    });
  });
});
