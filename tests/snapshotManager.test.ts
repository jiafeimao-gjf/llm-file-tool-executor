/**
 * SnapshotManager 单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, unlinkSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SnapshotManager } from "../src/snapshotManager.js";

const TEST_DIR = join(tmpdir(), `snapshot-test-${Date.now()}`);

describe("SnapshotManager", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  describe("hash", () => {
    it("produces consistent hash for same content", () => {
      expect(SnapshotManager.hash("hello")).toBe(SnapshotManager.hash("hello"));
    });

    it("produces different hash for different content", () => {
      expect(SnapshotManager.hash("hello")).not.toBe(SnapshotManager.hash("world"));
    });
  });

  describe("recordRead & verifyUnchanged", () => {
    it("passes when file is unchanged", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "content", "utf8");
      const sm = new SnapshotManager();
      sm.recordRead(file, "content");
      expect(() => sm.verifyUnchanged(file)).not.toThrow();
    });

    it("throws when file is modified externally", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "content", "utf8");
      const sm = new SnapshotManager();
      sm.recordRead(file, "content");
      // 外部修改
      writeFileSync(file, "different content", "utf8");
      expect(() => sm.verifyUnchanged(file)).toThrow(/modified/);
    });

    it("throws when file is deleted", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "content", "utf8");
      const sm = new SnapshotManager();
      sm.recordRead(file, "content");
      unlinkSync(file);
      expect(() => sm.verifyUnchanged(file)).toThrow(/no longer exists/);
    });

    it("skips verification when no read record", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "content", "utf8");
      const sm = new SnapshotManager();
      expect(() => sm.verifyUnchanged(file)).not.toThrow();
    });
  });

  describe("backup & rollback", () => {
    it("creates a .bak file with original content", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "original", "utf8");
      const sm = new SnapshotManager();
      const backupPath = sm.backup(file);
      expect(existsSync(backupPath)).toBe(true);
      expect(readFileSync(backupPath, "utf8")).toBe("original");
    });

    it("numbers duplicate backups", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "v1", "utf8");
      const sm = new SnapshotManager();
      const b1 = sm.backup(file);
      writeFileSync(file, "v2", "utf8");
      const b2 = sm.backup(file);
      writeFileSync(file, "v3", "utf8");
      const b3 = sm.backup(file);
      expect(b1).toBe(`${file}.bak`);
      expect(b2).toBe(`${file}.bak.1`);
      expect(b3).toBe(`${file}.bak.2`);
    });

    it("returns empty string when backing up non-existent file", () => {
      const file = join(TEST_DIR, "nope.txt");
      const sm = new SnapshotManager();
      expect(sm.backup(file)).toBe("");
    });

    it("atomic restores content on failure", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "original", "utf8");
      const sm = new SnapshotManager();
      expect(() => {
        sm.atomic(file, () => {
          throw new Error("simulated failure");
        });
      }).toThrow("simulated failure");
      // 文件内容应该被恢复
      expect(readFileSync(file, "utf8")).toBe("original");
    });

    it("atomic cleans up backup on success", () => {
      const file = join(TEST_DIR, "test.txt");
      writeFileSync(file, "original", "utf8");
      const sm = new SnapshotManager();
      sm.atomic(file, () => "ok");
      const snapshotList = sm.list();
      expect(snapshotList.length).toBe(0);
    });
  });

  describe("cleanup", () => {
    it("removes all backup files", () => {
      const file1 = join(TEST_DIR, "a.txt");
      const file2 = join(TEST_DIR, "b.txt");
      writeFileSync(file1, "a", "utf8");
      writeFileSync(file2, "b", "utf8");
      const sm = new SnapshotManager();
      sm.backup(file1);
      sm.backup(file2);
      expect(sm.list().length).toBe(2);
      sm.cleanup();
      expect(sm.list().length).toBe(0);
    });
  });
});
