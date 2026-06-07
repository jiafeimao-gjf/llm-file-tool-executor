# llm-file-tool-executor

> **让 LLM 编辑文件时只输出最小变更** —— 高可靠文件读写工具执行器

一套面向 LLM Agent 的文件 CRUD 工具集：锚点定位 + 三级渐进匹配，配合先读后改锁、智能块删除、结构化纠错反馈，让 LLM 编辑文件时**仅输出最小锚点+新内容**（相比全量覆写可减少 90-95% 的 Token 消耗），同时通过多级匹配和防御机制保持高可靠性。

## ✨ 核心特性

- **🎯 三级渐进匹配**：精确 → 模糊（Levenshtein）→ 锚点滑动窗口，最大程度容忍 LLM 的微小偏差
- **🔒 先读后改锁**：强制 LLM 在编辑前必须 `read_file`，5 分钟内有效，防止基于陈旧内容覆盖
- **🛡️ 唯一性校验**：多处匹配时拒绝执行并要求更多上下文，避免误伤
- **📦 智能块删除**：通过函数签名/锚点自动推断代码块边界（C-style 花括号 / Python 缩进 / 函数签名）
- **⚛️ 原子操作**：`patch_file` 失败自动回滚到原始内容
- **📊 结构化错误反馈**：匹配失败时返回纠错候选（候选行 + 相似度）+ 建议
- **🔍 文件变更检测**：read 后文件被外部修改会拒绝编辑

## 🛠️ 工具集

| 工具 | 用途 | LLM 输出 Token 优化 |
|---|---|---|
| `read_file` | 读取文件（支持行号范围、grep 过滤） | 零文件内容输出 |
| `write_file` | 创建新文件 | -（新文件必须输出完整内容） |
| `edit_file` | 修改现有文件（批量 edits） | 🔥 节省 90%+ Token |
| `insert_file` | 在锚点前后插入新内容 | 🔥 节省 95%+ Token |
| `delete_file` | 删除文件或代码块 | 🔥 节省 95%+ Token |
| `patch_file` | 批量编辑（replace/insert/delete） | 🔥 节省 90%+ Token |

## 📦 安装

```bash
npm install llm-file-tool-executor
# 或
pnpm add llm-file-tool-executor
```

## 🚀 快速开始

```typescript
import { ToolExecutor, toolSchemas } from "llm-file-tool-executor";

const executor = new ToolExecutor();

// 1. LLM 先读取文件
executor.call("read_file", { path: "src/utils.ts" });

// 2. LLM 用最小锚点编辑
executor.call("edit_file", {
  path: "src/utils.ts",
  edits: [
    {
      old_text: "let total = 0;",  // 只需一行锚点
      new_text: "return items.reduce((s, i) => s + i.price * i.qty, 0);",
    },
  ],
});

// 3. 配合 LLM tool_use（OpenAI / Anthropic）
const tools = toolSchemas; // 直接传给 LLM 客户端
```

## 🔌 与 LLM 集成

`toolSchemas` 是符合 OpenAI function calling / Anthropic tool_use 标准的 JSON Schema：

```typescript
import OpenAI from "openai";
import { ToolExecutor, toolSchemas } from "llm-file-tool-executor";

const openai = new OpenAI();
const executor = new ToolExecutor();

const response = await openai.chat.completions.create({
  model: "gpt-4o",
  messages: [
    { role: "user", content: "Add a discount function to src/utils.ts" },
  ],
  tools: toolSchemas.map((s) => ({ type: "function", function: s })),
});

// 当 LLM 决定调用工具时
const toolCall = response.choices[0].message.tool_calls![0];
const result = executor.call(
  toolCall.function.name,
  JSON.parse(toolCall.function.arguments)
);
```

## 🧪 完整示例

参见 [`examples/usage.ts`](./examples/usage.ts)。

## 🏗️ 架构

```
ToolExecutor
├── SnapshotManager  (备份/回滚/hash 校验)
├── EditGuard        (先读后改锁)
└── Tools
    ├── read_file
    ├── write_file
    ├── edit_file  →  MatchEngine (三级匹配)
    ├── insert_file → MatchEngine
    ├── delete_file → BlockDetector
    └── patch_file  → MatchEngine + BlockDetector
```

详细设计见配套文章《[高可靠文件读写工具实现方案]》。

## 🔬 测试

```bash
pnpm test                 # 跑一次
pnpm test:watch           # watch 模式
pnpm test:coverage        # 覆盖率
```

测试覆盖：
- `MatchEngine`: 精确/模糊/锚点三级匹配 + 错误候选
- `SnapshotManager`: hash 校验 + 备份/回滚/原子操作
- `EditGuard`: TTL 过期检测
- `BlockDetector`: C-style 块 + Python 缩进块 + 函数签名块
- 6 个工具: CRUD 全流程 + 错误处理
- `ToolExecutor`: 端到端集成测试

## 📝 协议

MIT

## 🙏 致谢

设计灵感来自 Claude Code、Cursor、Aider 等 LLM 编辑工具的最佳实践。
