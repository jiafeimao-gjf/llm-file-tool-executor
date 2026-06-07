/**
 * 智能块删除：基于锚点自动推断代码块边界
 *
 * 支持的语言特征：
 * - C 系花括号 {...}
 * - Python 缩进块
 * - 函数签名（以 `function` / `def` / `class` 开头）
 */

export class BlockDetector {
  private lines: string[];

  constructor(content: string) {
    this.lines = content.split("\n");
  }

  /**
   * 找到包含 target 的行号（1-based），未找到返回 -1
   */
  public findAnchorLine(target: string): number {
    const normalizedTarget = target.trim();
    if (!normalizedTarget) return -1;

    for (let i = 0; i < this.lines.length; i++) {
      if (this.lines[i]!.includes(normalizedTarget)) {
        return i + 1;
      }
    }
    return -1;
  }

  /**
   * 从锚点行向下探测块的结束行（1-based，闭区间）
   * @returns [start, end]；未找到返回 null
   */
  public detectBlockBounds(anchorLine: number): [number, number] | null {
    if (anchorLine < 1 || anchorLine > this.lines.length) return null;

    const startIdx = anchorLine - 1;
    const startLine = this.lines[startIdx]!;

    // 策略 1: 探测花括号块
    const braceEnd = this.detectBraceBlock(startIdx);
    if (braceEnd !== null) {
      return [startIdx + 1, braceEnd + 1];
    }

    // 策略 2: 探测缩进块（Python 风格）
    const indentEnd = this.detectIndentBlock(startIdx);
    if (indentEnd !== null) {
      return [startIdx + 1, indentEnd + 1];
    }

    // 策略 3: 函数/类签名 + 直到下一个同层级的签名或文件末尾
    if (this.isSignatureLine(startLine)) {
      const sigEnd = this.detectSignatureBlock(startIdx);
      return [startIdx + 1, sigEnd + 1];
    }

    return null;
  }

  /**
   * 探测花括号块：找到与起始花括号匹配的结束花括号
   */
  private detectBraceBlock(startIdx: number): number | null {
    let depth = 0;
    let foundOpen = false;
    for (let i = startIdx; i < this.lines.length; i++) {
      const line = this.lines[i]!;
      for (const ch of line) {
        if (ch === "{") {
          depth++;
          foundOpen = true;
        } else if (ch === "}") {
          depth--;
          if (foundOpen && depth === 0) {
            return i;
          }
        }
      }
    }
    return null;
  }

  /**
   * 探测缩进块（Python 风格）：起始行有非空内容且后继行无缩进或为空
   * 返回最后非空行的 0-based 索引
   */
  private detectIndentBlock(startIdx: number): number | null {
    const startLine = this.lines[startIdx]!;
    const startIndent = this.getIndent(startLine);
    if (startIndent === 0) return null; // 顶层行，不是块

    let lastNonEmptyIdx = startIdx;
    for (let i = startIdx + 1; i < this.lines.length; i++) {
      const line = this.lines[i]!;
      if (line.trim() === "") continue; // 空行跳过，不更新 lastNonEmptyIdx
      const indent = this.getIndent(line);
      if (indent <= startIndent) {
        return lastNonEmptyIdx; // 返回最后一个非空行的索引
      }
      lastNonEmptyIdx = i;
    }
    return lastNonEmptyIdx; // 块延伸到文件末尾
  }

  /**
   * 探测函数/类签名块：直到下一个顶层签名或文件末尾
   */
  private detectSignatureBlock(startIdx: number): number {
    const startLine = this.lines[startIdx]!;
    const startIndent = this.getIndent(startLine);
    const startSig = this.sigKeyword(startLine);

    for (let i = startIdx + 1; i < this.lines.length; i++) {
      const line = this.lines[i]!;
      if (line.trim() === "") continue;
      const indent = this.getIndent(line);
      if (indent === startIndent && this.sigKeyword(line) === startSig && i !== startIdx) {
        return i - 1;
      }
    }
    return this.lines.length - 1;
  }

  private isSignatureLine(line: string): boolean {
    const trimmed = line.trim();
    return /^(export\s+)?(async\s+)?(function|def|class|interface|type|const|let|var|fn|pub\s+fn|pub\s+struct)\b/.test(
      trimmed
    );
  }

  private sigKeyword(line: string): string {
    const m = line.trim().match(/^(export\s+)?(async\s+)?(function|def|class|interface|type|const|let|var|fn|pub\s+fn|pub\s+struct)\b/);
    return m ? m[3] ?? "" : "";
  }

  private getIndent(line: string): number {
    const m = line.match(/^(\s*)/);
    return m ? m[1]!.length : 0;
  }
}
