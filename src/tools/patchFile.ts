/**
 * patch_file: 批量编辑
 *
 * 一次提交多个 edit 块，支持原子操作（任一失败则全部回滚）
 * 三种 edit 类型：
 * - replace: 替换
 * - insert_after / insert_before: 插入
 * - delete_block: 删除块
 */

import { writeFileSync } from "node:fs";
import { MatchEngine } from "../matchEngine.js";
import { BlockDetector } from "../blockDetector.js";
import { AtomicRollbackError, NoOpEditError } from "../errors.js";
import type { PatchFileParams, ToolResult, EditOp } from "../types.js";
import type { EditFileContext } from "./editFile.js";

export function patchFile(params: PatchFileParams, ctx: EditFileContext): ToolResult {
  const { path, edits, atomic = true } = params;

  if (!edits || edits.length === 0) {
    return { status: "success", file: path, data: { applied: 0 } };
  }

  ctx.verifyUnchanged(path);
  ctx.backup(path);

  let currentContent = ctx.readContent(path);

  for (let i = 0; i < edits.length; i++) {
    try {
      currentContent = applyOp(edits[i]!, currentContent);
    } catch (err) {
      if (atomic) {
        // 回滚到最初内容
        const original = ctx.readContent(path); // 注意：readContent 此时还是原始的，因为还没写入
        writeFileSync(path, original, "utf8");
        throw new AtomicRollbackError(i, err as Error);
      } else {
        // 非原子：跳过失败的 edit，继续
        continue;
      }
    }
  }

  writeFileSync(path, currentContent, "utf8");
  ctx.recordRead(path, currentContent);

  return {
    status: "success",
    file: path,
    data: {
      applied: edits.length,
      atomic,
    },
  };
}

function applyOp(op: EditOp, content: string): string {
  const lines = content.split("\n");

  if (op.type === "replace") {
    if (op.old_text === op.new_text) {
      throw new NoOpEditError();
    }
    const engine = new MatchEngine(content);
    const match = engine.match(op.old_text);
    const newText = op.new_text.replace(/\n$/, "");
    return [
      ...lines.slice(0, match.startLine - 1),
      ...newText.split("\n"),
      ...lines.slice(match.endLine),
    ].join("\n");
  }

  if (op.type === "insert_after" || op.type === "insert_before") {
    const engine = new MatchEngine(content);
    const match = engine.match(op.anchor);
    const insertIdx = op.type === "insert_after" ? match.endLine : match.startLine - 1;
    const insertLines = op.content.replace(/\n$/, "").split("\n");
    return [
      ...lines.slice(0, insertIdx),
      ...insertLines,
      ...lines.slice(insertIdx),
    ].join("\n");
  }

  if (op.type === "delete_block") {
    const detector = new BlockDetector(content);
    const anchorLine = detector.findAnchorLine(op.target);
    if (anchorLine === -1) {
      throw new Error(`Block target not found: ${op.target}`);
    }
    const bounds = detector.detectBlockBounds(anchorLine);
    if (!bounds) {
      throw new Error(`Could not detect block bounds for: ${op.target}`);
    }
    const [startLine, endLine] = bounds;
    return [...lines.slice(0, startLine - 1), ...lines.slice(endLine)].join("\n");
  }

  throw new Error(`Unknown op type: ${(op as { type: string }).type}`);
}
