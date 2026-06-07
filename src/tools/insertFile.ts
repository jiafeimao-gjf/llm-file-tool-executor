/**
 * insert_file: 在指定位置插入新内容
 *
 * 三种模式：
 * - "before": 在锚点行之前插入
 * - "after": 在锚点行之后插入
 * - "at_line": 在指定行号处插入
 */

import { writeFileSync } from "node:fs";
import { MatchEngine } from "../matchEngine.js";
import type { InsertFileParams, ToolResult } from "../types.js";
import type { EditFileContext } from "./editFile.js";

export function insertFile(params: InsertFileParams, ctx: EditFileContext): ToolResult {
  const { path, mode, anchor, at_line, content } = params;

  ctx.verifyUnchanged(path);
  ctx.backup(path);

  const current = ctx.readContent(path);
  const lines = current.split("\n");

  let insertIdx: number;

  if (mode === "at_line") {
    if (at_line === undefined) {
      throw new Error("at_line mode requires at_line parameter");
    }
    insertIdx = at_line - 1; // 0-based
  } else {
    if (!anchor) {
      throw new Error(`${mode} mode requires anchor parameter`);
    }
    const engine = new MatchEngine(current);
    const match = engine.match(anchor);
    insertIdx = mode === "before" ? match.startLine - 1 : match.endLine;
  }

  // 插入：剥离 content 末尾的换行符以避免产生空行
  const insertLines = content.replace(/\n$/, "").split("\n");
  const before = lines.slice(0, insertIdx);
  const after = lines.slice(insertIdx);

  const newContent = [...before, ...insertLines, ...after].join("\n");
  writeFileSync(path, newContent, "utf8");
  ctx.recordRead(path, newContent);

  return {
    status: "success",
    file: path,
    data: {
      mode,
      inserted_at_line: insertIdx + 1,
      lines_inserted: insertLines.length,
    },
  };
}
