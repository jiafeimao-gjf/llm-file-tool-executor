/**
 * 工具执行器（Executor）
 *
 * 统一管理：
 * - SnapshotManager: 备份 / 回滚 / hash 校验
 * - EditGuard: 先读后改锁
 * - 所有 6 个工具的注册和分发
 */

import { readFileSync } from "node:fs";
import { SnapshotManager } from "./snapshotManager.js";
import { EditGuard } from "./editGuard.js";
import { readFile } from "./tools/readFile.js";
import { writeFile } from "./tools/writeFile.js";
import { editFile, type EditFileContext } from "./tools/editFile.js";
import { insertFile } from "./tools/insertFile.js";
import { deleteFile } from "./tools/deleteFile.js";
import { patchFile } from "./tools/patchFile.js";
import { FileModifiedExternallyError } from "./errors.js";
import type {
  ReadFileParams,
  WriteFileParams,
  EditFileParams,
  InsertFileParams,
  DeleteFileParams,
  PatchFileParams,
  ToolResult,
} from "./types.js";

export interface ExecutorOptions {
  /** EditGuard TTL（秒），默认 300 */
  readTtlSeconds?: number;
  /** 是否强制要求先读后改，默认 true */
  requireReadBeforeEdit?: boolean;
}

export class ToolExecutor {
  private snapshotManager: SnapshotManager;
  private editGuard: EditGuard;
  private requireReadBeforeEdit: boolean;

  constructor(options: ExecutorOptions = {}) {
    this.snapshotManager = new SnapshotManager();
    this.requireReadBeforeEdit = options.requireReadBeforeEdit ?? true;
    this.editGuard = new EditGuard(options.readTtlSeconds ?? 300);
  }

  /** 工具分发：按 name 调用对应工具 */
  public call(toolName: string, params: Record<string, unknown>): ToolResult {
    switch (toolName) {
      case "read_file":
        return this.readFile(params as unknown as ReadFileParams);
      case "write_file":
        return this.writeFile(params as unknown as WriteFileParams);
      case "edit_file":
        return this.editFile(params as unknown as EditFileParams);
      case "insert_file":
        return this.insertFile(params as unknown as InsertFileParams);
      case "delete_file":
        return this.deleteFile(params as unknown as DeleteFileParams);
      case "patch_file":
        return this.patchFile(params as unknown as PatchFileParams);
      default:
        throw new Error(`Unknown tool: ${toolName}`);
    }
  }

  public readFile(params: ReadFileParams): ToolResult {
    const result = readFile(params, (path, content) => {
      this.snapshotManager.recordRead(path, content);
      this.editGuard.markRead(path);
    });
    return result;
  }

  public writeFile(params: WriteFileParams): ToolResult {
    return writeFile(params);
  }

  public editFile(params: EditFileParams): ToolResult {
    if (this.requireReadBeforeEdit) {
      this.editGuard.check(params.path);
    }
    const ctx = this.buildContext();
    try {
      ctx.verifyUnchanged(params.path);
      return editFile(params, ctx);
    } catch (err) {
      if (err instanceof Error && err.message.includes("was modified")) {
        throw new FileModifiedExternallyError(params.path);
      }
      throw err;
    }
  }

  public insertFile(params: InsertFileParams): ToolResult {
    if (this.requireReadBeforeEdit) {
      this.editGuard.check(params.path);
    }
    const ctx = this.buildContext();
    return insertFile(params, ctx);
  }

  public deleteFile(params: DeleteFileParams): ToolResult {
    // file 模式不要求 read
    if (params.mode === "block" && this.requireReadBeforeEdit) {
      this.editGuard.check(params.path);
    }
    const ctx = this.buildContext();
    return deleteFile(params, ctx);
  }

  public patchFile(params: PatchFileParams): ToolResult {
    if (this.requireReadBeforeEdit) {
      this.editGuard.check(params.path);
    }
    const ctx = this.buildContext();
    return patchFile(params, ctx);
  }

  /** 让外部可以访问内部组件（用于测试和高级用法） */
  public getSnapshotManager(): SnapshotManager {
    return this.snapshotManager;
  }

  public getEditGuard(): EditGuard {
    return this.editGuard;
  }

  /** 清理所有快照和 read 记录 */
  public cleanup(): void {
    this.snapshotManager.cleanup();
    this.editGuard.clear();
  }

  /** 构造 EditFileContext */
  private buildContext(): EditFileContext {
    return {
      verifyUnchanged: (path) => {
        try {
          this.snapshotManager.verifyUnchanged(path);
        } catch (err) {
          if (err instanceof Error && err.message.includes("was modified")) {
            this.editGuard.invalidate(path);
            throw new FileModifiedExternallyError(path);
          }
          throw err;
        }
      },
      backup: (path) => this.snapshotManager.backup(path),
      recordRead: (path, content) => {
        this.snapshotManager.recordRead(path, content);
      },
      readContent: (path) => readFileSync(path, "utf8"),
    };
  }
}
