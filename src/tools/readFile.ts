/**
 * read_file: 读取文件内容
 *
 * 支持：
 * - start_line / end_line: 读取行范围（1-based）
 * - grep: 正则过滤
 * - 自动添加行号
 */

import { readFileSync, existsSync } from "node:fs";
import { FileNotFoundError } from "../errors.js";
import type { ReadFileParams, ToolResult } from "../types.js";

export function readFile(
  params: ReadFileParams,
  onRead?: (path: string, content: string) => void
): ToolResult {
  const { path, start_line, end_line, grep } = params;

  if (!existsSync(path)) {
    throw new FileNotFoundError(path);
  }

  const content = readFileSync(path, "utf8");
  const lines = content.split("\n");

  const startIdx = (start_line ?? 1) - 1;
  const endIdx = end_line ? Math.min(end_line, lines.length) : lines.length;

  let selectedLines: Array<{ line: number; content: string }>;
  if (grep) {
    const re = new RegExp(grep);
    selectedLines = [];
    for (let i = startIdx; i < endIdx; i++) {
      if (re.test(lines[i] ?? "")) {
        selectedLines.push({ line: i + 1, content: lines[i] ?? "" });
      }
    }
  } else {
    selectedLines = [];
    for (let i = startIdx; i < endIdx; i++) {
      selectedLines.push({ line: i + 1, content: lines[i] ?? "" });
    }
  }

  // 格式化带行号的输出
  const lineNumWidth = String(lines.length).length;
  const formatted = selectedLines
    .map((l) => `${String(l.line).padStart(lineNumWidth, " ")} │ ${l.content}`)
    .join("\n");

  // 通知调用方（用于 EditGuard + SnapshotManager）
  if (onRead) {
    onRead(path, content);
  }

  return {
    status: "success",
    file: path,
    data: {
      content: formatted,
      total_lines: lines.length,
      returned_lines: selectedLines.length,
    },
  };
}
