/**
 * 自定义错误类
 */

import type { MatchCandidate } from "./types.js";

/** 工具执行器基础错误 */
export class ToolExecutorError extends Error {
  public readonly code: string;
  public readonly suggestion?: string;
  public readonly candidates?: MatchCandidate[];

  constructor(
    code: string,
    message: string,
    suggestion?: string,
    candidates?: MatchCandidate[]
  ) {
    super(message);
    this.name = "ToolExecutorError";
    this.code = code;
    this.suggestion = suggestion;
    this.candidates = candidates;
  }
}

/** 文件未找到 */
export class FileNotFoundError extends ToolExecutorError {
  constructor(path: string) {
    super("FILE_NOT_FOUND", `File not found: ${path}`, `请检查路径 ${path} 是否存在`);
    this.name = "FileNotFoundError";
  }
}

/** 文件已存在（write_file 触发） */
export class FileExistsError extends ToolExecutorError {
  constructor(path: string) {
    super(
      "FILE_EXISTS",
      `File already exists: ${path}`,
      `如需覆盖请设置 force=true，或使用 edit_file`
    );
    this.name = "FileExistsError";
  }
}

/** 未找到匹配 */
export class MatchNotFoundError extends ToolExecutorError {
  constructor(
    public readonly pattern: string,
    candidates: MatchCandidate[] = []
  ) {
    super(
      "MATCH_NOT_FOUND",
      `No match found for pattern (length=${pattern.length})`,
      "请使用 read_file 重新获取最新内容，或修正 old_text",
      candidates
    );
    this.name = "MatchNotFoundError";
  }
}

/** 多处匹配（歧义） */
export class AmbiguousMatchError extends ToolExecutorError {
  constructor(
    public readonly pattern: string,
    public readonly matchCount: number,
    public readonly locations: number[]
  ) {
    super(
      "AMBIGUOUS_MATCH",
      `Found ${matchCount} matches for pattern, requires more context`,
      `请提供更多上下文行以精确定位（当前匹配位置: ${locations.join(", ")})`
    );
    this.name = "AmbiguousMatchError";
  }
}

/** 先读后改拦截 */
export class ReadBeforeEditGuardError extends ToolExecutorError {
  constructor(public readonly path: string, public readonly reason: string) {
    super(
      "READ_BEFORE_EDIT_REQUIRED",
      `Read-before-edit guard failed for ${path}: ${reason}`,
      "请先调用 read_file 获取最新内容，5 分钟内有效"
    );
    this.name = "ReadBeforeEditGuardError";
  }
}

/** 无意义编辑（new_text === old_text） */
export class NoOpEditError extends ToolExecutorError {
  constructor() {
    super("NO_OP_EDIT", "old_text and new_text are identical", "请检查是否提供了正确的修改");
    this.name = "NoOpEditError";
  }
}

/** 编辑块过大警告（仍可执行） */
export class LargeEditWarning extends ToolExecutorError {
  constructor(public readonly ratio: number) {
    super(
      "LARGE_EDIT_WARNING",
      `Edit block is ${(ratio * 100).toFixed(1)}% of file, consider write_file instead`,
      "如果确实需要大幅重写，请改用 write_file"
    );
    this.name = "LargeEditWarning";
  }
}

/** 文件被外部修改 */
export class FileModifiedExternallyError extends ToolExecutorError {
  constructor(path: string) {
    super(
      "FILE_MODIFIED_EXTERNALLY",
      `File ${path} was modified after last read`,
      "请重新 read_file 获取最新内容"
    );
    this.name = "FileModifiedExternallyError";
  }
}

/** 原子操作回滚 */
export class AtomicRollbackError extends ToolExecutorError {
  constructor(public readonly failedEditIndex: number, cause: Error) {
    super(
      "ATOMIC_ROLLBACK",
      `Patch failed at edit #${failedEditIndex}, all changes rolled back: ${cause.message}`,
      "请修正失败的 edit 后重试"
    );
    this.name = "AtomicRollbackError";
  }
}
