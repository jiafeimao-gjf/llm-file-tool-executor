/**
 * writeFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, readFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeFile } from "../../src/tools/writeFile.js";
import { FileExistsError } from "../../src/errors.js";

const TEST_DIR = join(tmpdir(), `writefile-test-${Date.now()}`);

describe("writeFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("creates a new file with content", () => {
    const file = join(TEST_DIR, "new.txt");
    const result = writeFile({ path: file, content: "hello" });
    expect(result.status).toBe("success");
    expect(readFileSync(file, "utf8")).toBe("hello");
    expect(result.data).toMatchObject({
      lines_written: 1,
      bytes_written: 5,
    });
  });

  it("auto-creates parent directories", () => {
    const file = join(TEST_DIR, "deep", "nested", "path", "file.txt");
    const result = writeFile({ path: file, content: "x" });
    expect(result.status).toBe("success");
    expect(existsSync(file)).toBe(true);
  });

  it("throws FileExistsError when file exists and force=false", () => {
    const file = join(TEST_DIR, "exists.txt");
    writeFileSync(file, "old");
    expect(() => writeFile({ path: file, content: "new" })).toThrow(FileExistsError);
  });

  it("overwrites with force=true", () => {
    const file = join(TEST_DIR, "exists.txt");
    writeFileSync(file, "old");
    const result = writeFile({ path: file, content: "new", force: true });
    expect(result.status).toBe("success");
    expect(readFileSync(file, "utf8")).toBe("new");
    expect(result.data).toMatchObject({ overwritten: true });
  });
});
