/**
 * 完整使用示例：模拟 LLM 通过工具修改文件
 */

import { ToolExecutor, toolSchemas } from "../src/index.js";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";

async function main() {
  const executor = new ToolExecutor();

  // 准备测试文件
  const file = join(process.cwd(), "examples", "sample.ts");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    `import express from 'express';

const app = express();

app.get('/', (req, res) => {
  res.send('Hello');
});

app.listen(3000);`,
    "utf8"
  );

  console.log("=== 1. 读取文件 ===");
  const readResult = executor.call("read_file", { path: file });
  console.log((readResult.data as { content: string }).content);

  console.log("\n=== 2. LLM 决定：把 / 端点改为返回 JSON ===");
  const editResult = executor.call("edit_file", {
    path: file,
    edits: [
      {
        // LLM 只需要输出最小锚点
        old_text: "  res.send('Hello');",
        new_text: "  res.json({ message: 'Hello' });",
      },
    ],
  });
  console.log("Applied:", editResult.data);

  console.log("\n=== 3. LLM 决定：添加 JSON middleware（在 app 创建后）===");
  const insertResult = executor.call("insert_file", {
    path: file,
    mode: "after",
    anchor: "const app = express();",
    content: "app.use(express.json());",
  });
  console.log("Inserted:", insertResult.data);

  console.log("\n=== 4. LLM 决定：用 patch_file 一次性做两个修改 ===");
  // 先 read 一次（因为前面的 edit/insert 已经更新了 hash，但仍建议显式 read）
  executor.call("read_file", { path: file });
  const patchResult = executor.call("patch_file", {
    path: file,
    edits: [
      {
        type: "replace",
        old_text: "app.listen(3000);",
        new_text: "app.listen(3000, () => console.log('Server on 3000'));",
      },
    ],
    atomic: true,
  });
  console.log("Patched:", patchResult.data);

  console.log("\n=== 5. 工具的 JSON Schema ===");
  console.log("可用工具:", toolSchemas.map((s) => s.name).join(", "));
  console.log("\nread_file schema:");
  console.log(JSON.stringify(toolSchemas.find((s) => s.name === "read_file"), null, 2));
}

main().catch(console.error);
