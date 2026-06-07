/**
 * EditGuard 单元测试
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EditGuard } from "../src/editGuard.js";
import { ReadBeforeEditGuardError } from "../src/errors.js";

describe("EditGuard", () => {
  let guard: EditGuard;

  beforeEach(() => {
    vi.useFakeTimers();
    guard = new EditGuard(300); // 5 分钟 TTL
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks edit when file was never read", () => {
    expect(() => guard.check("/some/file.ts")).toThrow(ReadBeforeEditGuardError);
  });

  it("allows edit when file was just read", () => {
    guard.markRead("/some/file.ts");
    expect(() => guard.check("/some/file.ts")).not.toThrow();
  });

  it("blocks edit when read snapshot expired", () => {
    guard.markRead("/some/file.ts");
    vi.advanceTimersByTime(301 * 1000); // 超过 TTL
    expect(() => guard.check("/some/file.ts")).toThrow(/300s|301/);
  });

  it("uses custom TTL", () => {
    const shortGuard = new EditGuard(10);
    shortGuard.markRead("/file.ts");
    vi.advanceTimersByTime(11 * 1000);
    expect(() => shortGuard.check("/file.ts")).toThrow(ReadBeforeEditGuardError);
  });

  it("invalidate removes the read record", () => {
    guard.markRead("/some/file.ts");
    guard.invalidate("/some/file.ts");
    expect(() => guard.check("/some/file.ts")).toThrow(ReadBeforeEditGuardError);
  });

  it("clear removes all read records", () => {
    guard.markRead("/a.ts");
    guard.markRead("/b.ts");
    guard.clear();
    expect(() => guard.check("/a.ts")).toThrow();
    expect(() => guard.check("/b.ts")).toThrow();
  });

  it("getLastRead returns the timestamp", () => {
    const before = Date.now();
    guard.markRead("/file.ts");
    const after = Date.now();
    const lastRead = guard.getLastRead("/file.ts");
    expect(lastRead).toBeGreaterThanOrEqual(before);
    expect(lastRead).toBeLessThanOrEqual(after);
  });
});
