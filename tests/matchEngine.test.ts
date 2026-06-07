/**
 * MatchEngine 单元测试
 */

import { describe, it, expect } from "vitest";
import { MatchEngine } from "../src/matchEngine.js";
import { AmbiguousMatchError, MatchNotFoundError } from "../src/errors.js";

const SAMPLE = `import { Config } from './config';

export function calculateTotal(items) {
  let total = 0;
  for (const item of items) {
    total += item.price * item.quantity;
  }
  return total;
}

export function formatCurrency(amount) {
  return \`$\${amount.toFixed(2)}\`;
}

export function calculateTotal(items) {
  return 42;
}`;

describe("MatchEngine", () => {
  describe("Level 1: Exact Match", () => {
    it("matches a unique single line", () => {
      const engine = new MatchEngine(SAMPLE);
      const result = engine.match("  let total = 0;");
      expect(result.matchType).toBe("exact");
      expect(result.similarity).toBe(1);
      expect(result.startLine).toBe(4);
    });

    it("matches multiple lines", () => {
      const engine = new MatchEngine(SAMPLE);
      const result = engine.match("  let total = 0;\n  for (const item of items) {");
      expect(result.startLine).toBe(4);
      expect(result.endLine).toBe(5);
    });

    it("tolerates trailing whitespace differences", () => {
      const engine = new MatchEngine(SAMPLE);
      // 文件中是 "  let total = 0;"，pattern 中多了尾部空格
      const result = engine.match("  let total = 0;   ");
      expect(result.matchType).toBe("exact");
    });

    it("strips line number prefix from pattern (LLM error correction)", () => {
      const engine = new MatchEngine(SAMPLE);
      // LLM 错误地包含了行号前缀
      const result = engine.match("  4 │ let total = 0;");
      expect(result.matchType).toBe("exact");
      expect(result.startLine).toBe(4);
    });
  });

  describe("Level 2: Fuzzy Match", () => {
    it("matches with minor typo (Levenshtein ≤ threshold)", () => {
      const engine = new MatchEngine(SAMPLE);
      // "let total" → "let totaal" (1 char extra, ratio=1/18≈0.056 < 0.15)
      const result = engine.match("  let totaal = 0;");
      expect(result.matchType).toBe("fuzzy");
      expect(result.similarity).toBeGreaterThan(0.8);
    });

    it("matches with indentation difference", () => {
      const engine = new MatchEngine(SAMPLE);
      const result = engine.match("    let total = 0;"); // 4 spaces instead of 2
      expect(["fuzzy", "exact"]).toContain(result.matchType);
    });
  });

  describe("Level 3: Anchor Match", () => {
    it("matches when head and tail anchors align but middle differs", () => {
      const engine = new MatchEngine(SAMPLE);
      // 函数体完全变了，但首尾两行（{ 和 }）相同
      const pattern = `export function calculateTotal(items) {
  TOTALLY_DIFFERENT_BODY
  ANOTHER_DIFFERENT_LINE
}`;
      const result = engine.match(pattern);
      expect(result.matchType).toBe("anchor");
      // 应该匹配第一个 calculateTotal（行 3-8）
      expect(result.startLine).toBe(3);
    });

    it("returns null if pattern is too short for anchor matching", () => {
      const engine = new MatchEngine(SAMPLE);
      // pattern 只有 1 行，无法做锚点搜索
      // 但因为 Level 1 已经会精确匹配，所以走不到 Level 3
      // 这里测试：pattern 2 行，但文件里没有头尾 1 行的匹配
      const short = new MatchEngine("line1\nline2");
      expect(() => short.match("a\nb")).toThrow(MatchNotFoundError);
    });
  });

  describe("Error handling", () => {
    it("throws MatchNotFoundError with candidates when nothing matches", () => {
      const engine = new MatchEngine(SAMPLE);
      try {
        engine.match("this text does not exist anywhere\n  some other text\n  more text\n  more");
        expect.fail("Should have thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(MatchNotFoundError);
        const e = err as MatchNotFoundError;
        expect(e.code).toBe("MATCH_NOT_FOUND");
        expect(e.candidates).toBeDefined();
        expect(e.candidates!.length).toBeGreaterThan(0);
        // 候选应该按相似度排序
        if (e.candidates!.length > 1) {
          expect(e.candidates![0]!.similarity).toBeGreaterThanOrEqual(
            e.candidates![1]!.similarity
          );
        }
      }
    });

    it("throws AmbiguousMatchError when multiple exact matches", () => {
      const engine = new MatchEngine(SAMPLE);
      // calculateTotal 函数定义了两次
      try {
        engine.match("export function calculateTotal(items) {");
        expect.fail("Should have thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(AmbiguousMatchError);
        const e = err as AmbiguousMatchError;
        expect(e.matchCount).toBe(2);
        // 第一个 calculateTotal 在第 3 行，第二个在第 15 行
        expect(e.locations).toEqual([3, 15]);
      }
    });

    it("throws on empty pattern", () => {
      const engine = new MatchEngine(SAMPLE);
      expect(() => engine.match("")).toThrow(MatchNotFoundError);
    });
  });
});
