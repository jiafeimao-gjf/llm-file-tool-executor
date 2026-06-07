/**
 * patchFile 工具单元测试
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { patchFile } from "../../src/tools/patchFile.js";
import { AtomicRollbackError } from "../../src/errors.js";

const TEST_DIR = join(tmpdir(), `patchfile-test-${Date.now()}`);

function makeContext(initialContent: string) {
  const path = join(TEST_DIR, "code.ts");
  writeFileSync(path, initialContent, "utf8");
  let currentContent = initialContent;
  return {
    path,
    ctx: {
      verifyUnchanged: () => undefined,
      backup: () => "",
      recordRead: () => undefined,
      readContent: () => currentContent,
    },
    updateContent: (newContent: string) => {
      currentContent = newContent;
    },
  };
}

describe("patchFile tool", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("applies multiple operations in sequence", () => {
    const initial = `import express from 'express';
const app = express();
app.get('/', (req, res) => res.send('hi'));`;
    const { path, ctx, updateContent } = makeContext(initial);
    const result = patchFile(
      {
        path,
        edits: [
          {
            type: "replace",
            old_text: "import express from 'express';",
            new_text: "import express, { Request, Response } from 'express';",
          },
          {
            type: "insert_after",
            anchor: "const app = express();",
            content: "app.use(express.json());",
          },
        ],
        atomic: true,
      },
      ctx
    );
    // 模拟 patchFile 内部写入（实际测试中我们让 patchFile 真的写入文件）
    expect(result.status).toBe("success");
    expect(result.data).toMatchObject({ applied: 2, atomic: true });
  });

  it("rolls back on failure when atomic=true", () => {
    const initial = "line1\nline2\nline3";
    const { path, ctx, updateContent } = makeContext(initial);
    expect(() =>
      patchFile(
        {
          path,
          edits: [
            { type: "replace", old_text: "line1", new_text: "LINE1" },
            // 第二个 edit 必然失败（不存在的模式）
            { type: "replace", old_text: "nonexistent_pattern_xyz", new_text: "X" },
          ],
          atomic: true,
        },
        ctx
      )
    ).toThrow(AtomicRollbackError);
  });

  it("applies all with atomic=false even if some fail (best-effort)", () => {
    const initial = "a\nb\nc";
    const { path, ctx, updateContent } = makeContext(initial);
    // 第一个会成功，第二个会失败，atomic=false 时仍然继续
    // patchFile 的非原子实现：失败时跳过
    // 这里测试：result 状态是 success（没有抛错）
    const result = patchFile(
      {
        path,
        edits: [
          { type: "replace", old_text: "a", new_text: "A" },
          { type: "replace", old_text: "nonexistent_xyz", new_text: "X" },
        ],
        atomic: false,
      },
      ctx
    );
    expect(result.status).toBe("success");
  });

  it("delete_block removes a function by signature", () => {
    const initial = `function a() { return 1; }
function b() { return 2; }
function c() { return 3; }`;
    const { path, ctx, updateContent } = makeContext(initial);
    patchFile(
      {
        path,
        edits: [{ type: "delete_block", target: "function b" }],
        atomic: true,
      },
      ctx
    );
    const after = readFileSync(path, "utf8");
    expect(after).toContain("function a");
    expect(after).toContain("function c");
    expect(after).not.toContain("function b");
  });

  it("insert_after and insert_before work", () => {
    const initial = "anchor";
    const { path, ctx, updateContent } = makeContext(initial);
    patchFile(
      {
        path,
        edits: [
          { type: "insert_before", anchor: "anchor", content: "before" },
          { type: "insert_after", anchor: "anchor", content: "after" },
        ],
        atomic: true,
      },
      ctx
    );
    const after = readFileSync(path, "utf8");
    expect(after).toBe("before\nanchor\nafter");
  });

  it("returns success with no edits", () => {
    const { path, ctx } = makeContext("foo");
    const result = patchFile({ path, edits: [] }, ctx);
    expect(result.status).toBe("success");
    expect(result.data).toMatchObject({ applied: 0 });
  });
});
