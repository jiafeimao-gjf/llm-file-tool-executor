/**
 * 公共类型定义
 */

/** 编辑操作类型 */
export type EditOp =
  | { type: "replace"; old_text: string; new_text: string }
  | { type: "insert_after"; anchor: string; content: string }
  | { type: "insert_before"; anchor: string; content: string }
  | { type: "delete_block"; target: string };

/** edit_file 的 edits 数组 */
export interface EditItem {
  old_text: string;
  new_text: string;
}

/** 工具调用结果 */
export interface ToolResult {
  status: "success" | "error";
  file: string;
  data?: unknown;
  error?: ToolError;
}

/** 工具错误 */
export interface ToolError {
  code: string;
  message: string;
  suggestion?: string;
  candidates?: MatchCandidate[];
}

/** 匹配候选（用于纠错反馈） */
export interface MatchCandidate {
  line: number;
  content: string;
  similarity: number;
}

/** diff 摘要 */
export interface DiffSummary {
  lines_changed: number;
  lines_added: number;
  lines_removed: number;
}

/** 匹配结果（MatchEngine 内部使用） */
export interface MatchResult {
  startLine: number;
  endLine: number;
  matchType: "exact" | "fuzzy" | "anchor";
  similarity: number;
  originalText: string;
}

/** 匹配器类型 */
export type MatcherLevel = "exact" | "fuzzy" | "anchor";

/** 工具调用参数 */
export interface ReadFileParams {
  path: string;
  start_line?: number;
  end_line?: number;
  grep?: string;
}

export interface WriteFileParams {
  path: string;
  content: string;
  force?: boolean;
}

export interface EditFileParams {
  path: string;
  edits: EditItem[];
}

export interface InsertFileParams {
  path: string;
  mode: "before" | "after" | "at_line";
  anchor?: string;
  at_line?: number;
  content: string;
}

export interface DeleteFileParams {
  path: string;
  mode: "file" | "block";
  target?: string;
}

export interface PatchFileParams {
  path: string;
  edits: EditOp[];
  atomic?: boolean;
}
