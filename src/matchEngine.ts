/**
 * 三级渐进匹配引擎
 *
 * Level 1: 精确匹配（Exact Match）—— 逐字符比对
 * Level 2: 模糊匹配（Fuzzy Match）—— Levenshtein 距离
 * Level 3: 锚点匹配（Anchor Match）—— 首尾各 2 行作为锚点滑动窗口
 */

import type { MatchResult, MatchCandidate } from "./types.js";
import { AmbiguousMatchError, MatchNotFoundError } from "./errors.js";

/** 模糊匹配阈值（编辑距离比例） */
const FUZZY_THRESHOLD = 0.15;
/** 锚点行数 */
const ANCHOR_LINES = 2;

export class MatchEngine {
  private content: string;
  private lines: string[];

  constructor(content: string) {
    this.content = content;
    this.lines = content.split("\n");
  }

  /**
   * 三级渐进匹配
   * @returns 匹配结果
   * @throws MatchNotFoundError 0 处匹配
   * @throws AmbiguousMatchError 多处匹配
   */
  public match(pattern: string): MatchResult {
    if (!pattern) {
      throw new MatchNotFoundError(pattern);
    }

    // Level 1: 精确匹配
    const exact = this.exactMatch(pattern);
    if (exact.length === 1) {
      return { ...exact[0]!, matchType: "exact", similarity: 1 };
    }
    if (exact.length > 1) {
      throw new AmbiguousMatchError(pattern, exact.length, exact.map((e) => e.startLine));
    }

    // Level 2: 模糊匹配
    const fuzzy = this.fuzzyMatch(pattern, FUZZY_THRESHOLD);
    if (fuzzy.length === 1) {
      return { ...fuzzy[0]!, matchType: "fuzzy", similarity: fuzzy[0]!.similarity };
    }
    if (fuzzy.length > 1) {
      throw new AmbiguousMatchError(pattern, fuzzy.length, fuzzy.map((f) => f.startLine));
    }

    // Level 3: 锚点匹配
    const anchor = this.anchorMatch(pattern);
    if (anchor) {
      return anchor;
    }

    // 全部失败：返回纠错候选
    const candidates = this.getCandidates(pattern);
    throw new MatchNotFoundError(pattern, candidates);
  }

  /**
   * Level 1: 精确匹配
   * pattern 必须作为连续行出现（按行精确比对，允许尾部空白差异）
   */
  private exactMatch(pattern: string): Omit<MatchResult, "matchType" | "similarity">[] {
    const patternLines = this.normalizeLines(pattern);
    if (patternLines.length === 0) return [];

    const results: Omit<MatchResult, "matchType" | "similarity">[] = [];
    for (let i = 0; i <= this.lines.length - patternLines.length; i++) {
      if (this.linesMatchAt(i, patternLines)) {
        const startLine = i + 1; // 1-based
        const endLine = i + patternLines.length;
        results.push({
          startLine,
          endLine,
          originalText: this.lines.slice(i, i + patternLines.length).join("\n"),
        });
      }
    }
    return results;
  }

  /**
   * Level 2: 模糊匹配
   * 使用 Levenshtein 距离，每行独立计算，要求整段 pattern 的平均距离比例 ≤ 阈值
   */
  private fuzzyMatch(
    pattern: string,
    threshold: number
  ): Omit<MatchResult, "matchType">[] {
    const patternLines = this.normalizeLines(pattern);
    if (patternLines.length === 0) return [];

    const results: Omit<MatchResult, "matchType">[] = [];
    for (let i = 0; i <= this.lines.length - patternLines.length; i++) {
      const totalDistance = patternLines.reduce(
        (sum, pl, j) => sum + this.levenshtein(pl, this.lines[i + j] ?? ""),
        0
      );
      const maxLen = patternLines.reduce((sum, pl) => sum + pl.length, 0);
      const ratio = maxLen === 0 ? 0 : totalDistance / maxLen;

      if (ratio <= threshold) {
        const startLine = i + 1;
        const endLine = i + patternLines.length;
        results.push({
          startLine,
          endLine,
          similarity: 1 - ratio,
          originalText: this.lines.slice(i, i + patternLines.length).join("\n"),
        });
      }
    }
    return results;
  }

  /**
   * Level 3: 锚点匹配
   * 取 pattern 的首尾各 k 行作为锚点（k 从 1..ANCHOR_LINES），在文件中搜索
   * 找到 head 后向后搜索 tail，匹配区域为 head→tail 之间的所有行
   * 优先使用较大的 k（更精确），允许回退到 k=1
   */
  private anchorMatch(pattern: string): MatchResult | null {
    const patternLines = this.normalizeLines(pattern);
    if (patternLines.length < 2) {
      return null;
    }

    const maxK = Math.min(ANCHOR_LINES, Math.floor(patternLines.length / 2));

    for (let k = maxK; k >= 1; k--) {
      const head = patternLines.slice(0, k)!;
      const tail = patternLines.slice(-k)!;

      // 找到所有 head 位置
      const headPositions: number[] = [];
      for (let i = 0; i <= this.lines.length - k; i++) {
        if (this.linesMatchAt(i, head)) {
          headPositions.push(i);
        }
      }
      if (headPositions.length === 0) continue;

      // 对每个 head 位置，找其后最近的 tail
      for (const headPos of headPositions) {
        for (let j = headPos + k; j <= this.lines.length - k; j++) {
          if (!this.linesMatchAt(j, tail)) continue;

          const startLine = headPos + 1;
          const endLine = j + k;
          const originalText = this.lines.slice(headPos, endLine).join("\n");
          const similarity = this.calcSimilarity(pattern, originalText);
          return {
            startLine,
            endLine,
            matchType: "anchor",
            similarity,
            originalText,
          };
        }
      }
    }
    return null;
  }

  /**
   * 在 i 行处检查是否匹配 patternLines（按行精确比对，忽略行尾空白）
   */
  private linesMatchAt(startIdx: number, patternLines: string[]): boolean {
    for (let j = 0; j < patternLines.length; j++) {
      const fileLine = (this.lines[startIdx + j] ?? "").trimEnd();
      const patternLine = patternLines[j]!.trimEnd();
      if (fileLine !== patternLine) return false;
    }
    return true;
  }

  /**
   * 计算两段文本的相似度（1 - 编辑距离 / max长度）
   */
  private calcSimilarity(a: string, b: string): number {
    const maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return 1;
    const distance = this.levenshtein(a, b);
    return 1 - distance / maxLen;
  }

  /**
   * Levenshtein 距离（动态规划，空间优化版）
   */
  private levenshtein(a: string, b: string): number {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;

    let prev = new Array<number>(n + 1);
    let curr = new Array<number>(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(
          (curr[j - 1] ?? 0) + 1,
          (prev[j] ?? 0) + 1,
          (prev[j - 1] ?? 0) + cost
        );
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n]!;
  }

  /**
   * 标准化 pattern 的行：剥离 LLM 常见的行号前缀（`数字:` 或 `数字 │`）
   * 使用 replace 原地删除前缀，保留后续所有空白和内容
   */
  private normalizeLines(text: string): string[] {
    return text.split("\n").map((line) => {
      // 剥离 "  1 │ " 这样的行号前缀
      const stripped = line.replace(/^(\s*)\d+\s*[│:]\s?/, "$1");
      // 只有在确实存在行号前缀时才认为发生了剥离
      return stripped !== line ? stripped : line;
    });
  }

  /**
   * 生成纠错候选（按行相似度排序，取前 N）
   * 阈值为 0.15 以保证总是返回一些候选（避免空数组无法提示 LLM）
   */
  private getCandidates(pattern: string, limit = 3): MatchCandidate[] {
    const patternLines = this.normalizeLines(pattern);
    if (patternLines.length === 0) return [];

    const firstLine = patternLines[0]!;
    const candidates: MatchCandidate[] = [];

    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i]!;
      const similarity = this.calcSimilarity(firstLine, line.trimEnd());
      if (similarity > 0.15) {
        candidates.push({
          line: i + 1,
          content: line,
          similarity,
        });
      }
    }

    candidates.sort((a, b) => b.similarity - a.similarity);
    return candidates.slice(0, limit);
  }
}
