/**
 * write_file: 创建新文件
 *
 * 重要限制：
 * - 仅用于新文件（已存在则抛错，除非 force=true）
 * - 自动创建父目录
 * - 跳过先读后改检查（因为是创建）
 */

import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { FileExistsError } from "../errors.js";
import type { WriteFileParams, ToolResult } from "../types.js";

export function writeFile(params: WriteFileParams): ToolResult {
  const { path, content, force = false } = params;

  if (existsSync(path) && !force) {
    throw new FileExistsError(path);
  }

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");

  const lines = content.split("\n");
  return {
    status: "success",
    file: path,
    data: {
      created: !existsSync(path), // 已被 force 覆盖时为 false
      overwritten: force && existsSync(path),
      lines_written: lines.length,
      bytes_written: Buffer.byteLength(content, "utf8"),
    },
  };
}
