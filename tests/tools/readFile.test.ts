/**
 * readFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readFile } from "../../src/tools/readFile.js";
import { FileNotFoundError } from "../../src/errors.js";

const TEST_DIR = join(tmpdir(), `readfile-test-${Date.now()}`);

describe("readFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("reads entire file with line numbers", () => {
    const file = join(TEST_DIR, "a.txt");
    writeFileSync(file, "line1\nline2\nline3", "utf8");
    const result = readFile({ path: file });
    expect(result.status).toBe("success");
    expect(result.data).toMatchObject({ total_lines: 3, returned_lines: 3 });
    expect(result.data).toHaveProperty("content");
    expect((result.data as { content: string }).content).toContain("1 │ line1");
    expect((result.data as { content: string }).content).toContain("2 │ line2");
    expect((result.data as { content: string }).content).toContain("3 │ line3");
  });

  it("respects start_line and end_line", () => {
    const file = join(TEST_DIR, "a.txt");
    writeFileSync(file, "l1\nl2\nl3\nl4\nl5", "utf8");
    const result = readFile({ path: file, start_line: 2, end_line: 4 });
    expect(result.data).toMatchObject({ total_lines: 5, returned_lines: 3 });
    const content = (result.data as { content: string }).content;
    expect(content).toContain("2 │ l2");
    expect(content).toContain("3 │ l3");
    expect(content).toContain("4 │ l4");
    expect(content).not.toContain("1 │ l1");
    expect(content).not.toContain("5 │ l5");
  });

  it("filters by regex (grep)", () => {
    const file = join(TEST_DIR, "a.txt");
    writeFileSync(file, "apple\nbanana\napricot\ncherry", "utf8");
    const result = readFile({ path: file, grep: "^a" });
    expect(result.data).toMatchObject({ returned_lines: 2 });
    const content = (result.data as { content: string }).content;
    expect(content).toContain("apple");
    expect(content).toContain("apricot");
    expect(content).not.toContain("banana");
  });

  it("throws FileNotFoundError for missing file", () => {
    expect(() => readFile({ path: join(TEST_DIR, "nope.txt") })).toThrow(FileNotFoundError);
  });

  it("calls onRead callback with path and content", () => {
    const file = join(TEST_DIR, "a.txt");
    writeFileSync(file, "content", "utf8");
    let capturedPath = "";
    let capturedContent = "";
    readFile({ path: file }, (p, c) => {
      capturedPath = p;
      capturedContent = c;
    });
    expect(capturedPath).toBe(file);
    expect(capturedContent).toBe("content");
  });
});
