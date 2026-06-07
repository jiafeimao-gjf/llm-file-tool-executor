/**
 * delete_file: 删除文件或文件中的代码块
 *
 * 两种模式：
 * - "file": 删除整个文件
 * - "block": 删除文件中的代码块（使用 BlockDetector）
 */

import { unlinkSync, writeFileSync, existsSync } from "node:fs";
import { BlockDetector } from "../blockDetector.js";
import type { DeleteFileParams, ToolResult } from "../types.js";
import type { EditFileContext } from "./editFile.js";

export function deleteFile(params: DeleteFileParams, ctx: EditFileContext): ToolResult {
  const { path, mode, target } = params;

  if (mode === "file") {
    if (!existsSync(path)) {
      return { status: "success", file: path, data: { already_absent: true } };
    }
    unlinkSync(path);
    return { status: "success", file: path, data: { deleted: true } };
  }

  // mode === "block"
  if (!target) {
    throw new Error("block mode requires target parameter");
  }

  ctx.verifyUnchanged(path);
  ctx.backup(path);

  const current = ctx.readContent(path);
  const detector = new BlockDetector(current);
  const anchorLine = detector.findAnchorLine(target);

  if (anchorLine === -1) {
    throw new Error(`Block target not found: ${target}`);
  }

  const bounds = detector.detectBlockBounds(anchorLine);
  if (!bounds) {
    throw new Error(`Could not detect block bounds for: ${target}`);
  }

  const [startLine, endLine] = bounds;
  const lines = current.split("\n");
  const newContent = [...lines.slice(0, startLine - 1), ...lines.slice(endLine)].join("\n");

  writeFileSync(path, newContent, "utf8");
  ctx.recordRead(path, newContent);

  return {
    status: "success",
    file: path,
    data: {
      deleted_lines: endLine - startLine + 1,
      from_line: startLine,
      to_line: endLine,
    },
  };
}
