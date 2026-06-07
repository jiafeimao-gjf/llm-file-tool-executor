/**
 * 文件快照管理器
 *
 * - 每次编辑前创建 .bak 备份
 * - 记录文件 hash，检测外部修改
 * - 支持 atomic 回滚
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

export class SnapshotManager {
  /** 路径 -> 备份文件路径 */
  private snapshots = new Map<string, string>();
  /** 路径 -> 最近一次读取时的 hash */
  private hashes = new Map<string, string>();

  /**
   * 计算文件内容的 SHA-256 哈希
   */
  public static hash(content: string): string {
    return createHash("sha256").update(content, "utf8").digest("hex");
  }

  /**
   * 记录已读取文件的 hash
   */
  public recordRead(path: string, content: string): void {
    this.hashes.set(path, SnapshotManager.hash(content));
  }

  /**
   * 验证文件自读取后未被外部修改
   * @throws 如果文件已变更
   */
  public verifyUnchanged(path: string): void {
    const recorded = this.hashes.get(path);
    if (!recorded) return; // 没有 read 记录，跳过

    if (!existsSync(path)) {
      throw new Error(`File ${path} no longer exists`);
    }
    const currentContent = readFileSync(path, "utf8");
    const currentHash = SnapshotManager.hash(currentContent);
    if (currentHash !== recorded) {
      throw new Error(`File ${path} was modified after last read`);
    }
  }

  /**
   * 创建 .bak 备份（如果备份已存在，编号递增）
   */
  public backup(path: string): string {
    if (!existsSync(path)) {
      // 文件不存在，无需备份
      return "";
    }
    const dir = dirname(path);
    mkdirSync(dir, { recursive: true });
    const backupPath = this.uniqueBackupPath(path);
    const content = readFileSync(path, "utf8");
    writeFileSync(backupPath, content, "utf8");
    this.snapshots.set(path, backupPath);
    return backupPath;
  }

  /**
   * 回滚到最近的备份
   */
  public rollback(path: string): void {
    const backupPath = this.snapshots.get(path);
    if (!backupPath || !existsSync(backupPath)) {
      throw new Error(`No snapshot available for ${path}`);
    }
    const content = readFileSync(backupPath, "utf8");
    writeFileSync(path, content, "utf8");
  }

  /**
   * 原子化操作：先备份，失败时回滚
   */
  public atomic<T>(path: string, fn: () => T): T {
    const backupPath = this.backup(path);
    try {
      const result = fn();
      // 成功：清理备份
      if (backupPath && existsSync(backupPath)) {
        unlinkSync(backupPath);
        this.snapshots.delete(path);
      }
      return result;
    } catch (err) {
      // 失败：回滚
      if (backupPath && existsSync(backupPath)) {
        const content = readFileSync(backupPath, "utf8");
        writeFileSync(path, content, "utf8");
        unlinkSync(backupPath);
        this.snapshots.delete(path);
      }
      throw err;
    }
  }

  /**
   * 清理过期快照
   */
  public cleanup(): void {
    for (const [path, backupPath] of this.snapshots) {
      if (existsSync(backupPath)) {
        unlinkSync(backupPath);
      }
      this.snapshots.delete(path);
    }
  }

  /**
   * 生成唯一的备份路径（同名 .bak 已存在则追加 .1, .2, ...）
   */
  private uniqueBackupPath(path: string): string {
    let candidate = `${path}.bak`;
    if (!existsSync(candidate)) return candidate;
    let i = 1;
    while (existsSync(`${path}.bak.${i}`)) i++;
    return `${path}.bak.${i}`;
  }

  /**
   * 获取当前所有快照（用于调试）
   */
  public list(): Array<{ path: string; backupPath: string }> {
    return Array.from(this.snapshots.entries()).map(([path, backupPath]) => ({
      path,
      backupPath,
    }));
  }
}
