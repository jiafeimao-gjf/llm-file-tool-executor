/**
 * edit_file: 修改现有文件
 *
 * 核心工具：使用 MatchEngine 三级匹配
 * 支持批量 edits（按顺序应用）
 */

import { writeFileSync } from "node:fs";
import { MatchEngine } from "../matchEngine.js";
import { NoOpEditError, LargeEditWarning } from "../errors.js";
import type { EditFileParams, ToolResult, EditItem, DiffSummary } from "../types.js";

export interface EditFileContext {
  /** 验证文件自 read 后未被修改 */
  verifyUnchanged: (path: string) => void;
  /** 创建备份 */
  backup: (path: string) => string;
  /** 编辑后更新 hash 记录 */
  recordRead: (path: string, content: string) => void;
  /** 当前文件内容 */
  readContent: (path: string) => string;
}

export function editFile(params: EditFileParams, ctx: EditFileContext): ToolResult {
  const { path, edits } = params;

  if (!edits || edits.length === 0) {
    return {
      status: "success",
      file: path,
      data: { applied: 0 },
    };
  }

  // 1. 验证：先读后改 + 文件未被外部修改
  ctx.verifyUnchanged(path);

  // 2. 备份
  ctx.backup(path);

  // 3. 逐个应用 edit
  let currentContent = ctx.readContent(path);
  const totalLines = currentContent.split("\n").length;
  let totalAdded = 0;
  let totalRemoved = 0;

  for (let i = 0; i < edits.length; i++) {
    const edit = edits[i]!;
    const before = currentContent;
    const after = applyEdit(edit, currentContent);

    if (before === after) {
      throw new NoOpEditError();
    }

    currentContent = after;
    const beforeLines = before.split("\n").length;
    const afterLines = after.split("\n").length;
    totalAdded += Math.max(0, afterLines - beforeLines);
    totalRemoved += Math.max(0, beforeLines - afterLines);
  }

  // 4. 大块编辑警告（>50% 文件）
  const finalLines = currentContent.split("\n").length;
  const changeRatio = Math.abs(finalLines - totalLines) / Math.max(totalLines, 1);
  if (changeRatio > 0.5) {
    // 警告但不阻断（用 result 字段告知）
    const summary: DiffSummary = {
      lines_changed: totalAdded + totalRemoved,
      lines_added: totalAdded,
      lines_removed: totalRemoved,
    };
    writeFileSync(path, currentContent, "utf8");
    ctx.recordRead(path, currentContent);
    return {
      status: "success",
      file: path,
      data: {
        applied: edits.length,
        diff_summary: summary,
        large_edit_warning: new LargeEditWarning(changeRatio).message,
      },
    };
  }

  // 5. 写入文件
  const summary: DiffSummary = {
    lines_changed: totalAdded + totalRemoved,
    lines_added: totalAdded,
    lines_removed: totalRemoved,
  };
  writeFileSync(path, currentContent, "utf8");
  ctx.recordRead(path, currentContent);

  return {
    status: "success",
    file: path,
    data: {
      applied: edits.length,
      diff_summary: summary,
    },
  };
}

/**
 * 应用单个 edit
 */
function applyEdit(edit: EditItem, content: string): string {
  const engine = new MatchEngine(content);
  const match = engine.match(edit.old_text);

  // 替换：保持行号前缀对齐（如果 old_text 有行号前缀）
  const lines = content.split("\n");
  const before = lines.slice(0, match.startLine - 1);
  const after = lines.slice(match.endLine);

  // new_text 可能带尾随换行符，需要剥离以保持行结构
  const newText = edit.new_text.replace(/\n$/, "");

  return [...before, ...newText.split("\n"), ...after].join("\n");
}
