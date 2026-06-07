/**
 * llm-file-tool-executor
 *
 * 高可靠文件读写工具执行器：让 LLM 编辑文件时只输出最小变更。
 *
 * 核心特性：
 * - 6 个 CRUD 工具：read/write/edit/insert/delete/patch
 * - 三级渐进匹配：精确 → 模糊 → 锚点滑动窗口
 * - 先读后改锁：防止 LLM 基于陈旧内容覆盖文件
 * - 智能块删除：自动推断函数/类边界
 * - 原子操作：patch_file 失败自动回滚
 * - 结构化错误反馈：纠错候选 + 重读建议
 *
 * @example
 * ```ts
 * import { ToolExecutor, toolSchemas } from "llm-file-tool-executor";
 *
 * const executor = new ToolExecutor();
 *
 * // 1. 先读取文件
 * executor.call("read_file", { path: "src/utils.ts" });
 *
 * // 2. 编辑（LLM 只需要输出最小锚点）
 * executor.call("edit_file", {
 *   path: "src/utils.ts",
 *   edits: [
 *     {
 *       old_text: "let total = 0;",
 *       new_text: "return items.reduce((s, i) => s + i.price * i.qty, 0);",
 *     },
 *   ],
 * });
 * ```
 */

export { ToolExecutor } from "./executor.js";
export { MatchEngine } from "./matchEngine.js";
export { SnapshotManager } from "./snapshotManager.js";
export { EditGuard } from "./editGuard.js";
export { BlockDetector } from "./blockDetector.js";
export { toolSchemas } from "./schemas.js";

export type { ToolName } from "./schemas.js";

export type {
  ReadFileParams,
  WriteFileParams,
  EditFileParams,
  InsertFileParams,
  DeleteFileParams,
  PatchFileParams,
  ToolResult,
  ToolError,
  EditItem,
  EditOp,
  MatchResult,
  MatchCandidate,
  DiffSummary,
  MatcherLevel,
} from "./types.js";

export {
  ToolExecutorError,
  FileNotFoundError,
  FileExistsError,
  MatchNotFoundError,
  AmbiguousMatchError,
  ReadBeforeEditGuardError,
  NoOpEditError,
  LargeEditWarning,
  FileModifiedExternallyError,
  AtomicRollbackError,
} from "./errors.js";
