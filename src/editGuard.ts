/**
 * 先读后改锁（EditGuard）
 *
 * 强制 LLM 在编辑文件前必须先调用 read_file
 * 5 分钟内有效，超时需重新 read
 */

import { ReadBeforeEditGuardError } from "./errors.js";

const DEFAULT_TTL_SECONDS = 300;

export class EditGuard {
  /** 路径 -> 最后一次 read 的时间戳（ms） */
  private readHistory = new Map<string, number>();

  constructor(private ttlSeconds: number = DEFAULT_TTL_SECONDS) {}

  /**
   * 标记一个文件已被 read_file 读取
   */
  public markRead(path: string): void {
    this.readHistory.set(path, Date.now());
  }

  /**
   * 检查文件是否可编辑（必须在 TTL 内 read 过）
   * @throws ReadBeforeEditGuardError
   */
  public check(path: string): void {
    const lastRead = this.readHistory.get(path);

    if (lastRead === undefined) {
      throw new ReadBeforeEditGuardError(path, "file has not been read");
    }

    const ageSeconds = (Date.now() - lastRead) / 1000;
    if (ageSeconds > this.ttlSeconds) {
      throw new ReadBeforeEditGuardError(
        path,
        `read snapshot is ${ageSeconds.toFixed(0)}s old (TTL=${this.ttlSeconds}s)`
      );
    }
  }

  /**
   * 清除指定文件的 read 记录（如文件被外部修改后）
   */
  public invalidate(path: string): void {
    this.readHistory.delete(path);
  }

  /**
   * 清除所有 read 记录
   */
  public clear(): void {
    this.readHistory.clear();
  }

  /**
   * 获取文件的最后 read 时间
   */
  public getLastRead(path: string): number | undefined {
    return this.readHistory.get(path);
  }
}
