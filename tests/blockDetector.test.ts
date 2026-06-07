/**
 * BlockDetector 单元测试
 */

import { describe, it, expect } from "vitest";
import { BlockDetector } from "../src/blockDetector.js";

describe("BlockDetector", () => {
  describe("Brace-based blocks (C/JS/TS/Java/Go/Rust)", () => {
    const ts = `function foo() {
  return 1;
}

function bar() {
  if (x) {
    return 2;
  }
  return 3;
}`;

    it("detects simple function block", () => {
      const detector = new BlockDetector(ts);
      const line = detector.findAnchorLine("function foo()");
      expect(line).toBe(1);
      const bounds = detector.detectBlockBounds(line);
      expect(bounds).toEqual([1, 3]);
    });

    it("detects nested function block", () => {
      const detector = new BlockDetector(ts);
      const line = detector.findAnchorLine("function bar()");
      const bounds = detector.detectBlockBounds(line);
      expect(bounds).toEqual([5, 10]);
    });
  });

  describe("Indent-based blocks (Python)", () => {
    const py = `class Foo:
    def method_one(self):
        return 1

    def method_two(self):
        return 2

class Bar:
    pass`;

    it("detects class block (indent-based)", () => {
      const detector = new BlockDetector(py);
      const line = detector.findAnchorLine("class Foo:");
      const bounds = detector.detectBlockBounds(line);
      // 整个 class Foo 块
      expect(bounds).not.toBeNull();
      expect(bounds![0]).toBe(1);
      // 块结束在 class Bar 之前
      expect(bounds![1]).toBeLessThan(8);
    });

    it("detects method block", () => {
      const detector = new BlockDetector(py);
      const line = detector.findAnchorLine("def method_one");
      const bounds = detector.detectBlockBounds(line);
      expect(bounds).toEqual([2, 3]);
    });
  });

  describe("Signature-based blocks (multi-function file)", () => {
    const code = `export function a() {
  return 1;
}

export function b() {
  return 2;
}

export function c() {
  return 3;
}`;

    it("detects a function bounded by next signature", () => {
      const detector = new BlockDetector(code);
      const line = detector.findAnchorLine("function b()");
      const bounds = detector.detectBlockBounds(line);
      expect(bounds).toEqual([5, 7]);
    });
  });

  describe("Edge cases", () => {
    it("returns -1 for missing anchor", () => {
      const detector = new BlockDetector("line1\nline2");
      expect(detector.findAnchorLine("nonexistent")).toBe(-1);
    });

    it("returns null when anchor is out of range", () => {
      const detector = new BlockDetector("line1\nline2");
      expect(detector.detectBlockBounds(0)).toBeNull();
      expect(detector.detectBlockBounds(100)).toBeNull();
    });

    it("finds anchor line even with leading whitespace", () => {
      const detector = new BlockDetector("  const x = 1;\n  const y = 2;");
      expect(detector.findAnchorLine("const y")).toBe(2);
    });
  });
});
