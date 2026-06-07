/**
 * 工具的 JSON Schema 定义
 *
 * 这些 schema 可以直接喂给 LLM（OpenAI / Anthropic tool_use 格式）
 * 任何 LLM 客户端通过这些 schema 来理解工具参数
 */

export const toolSchemas = [
  {
    name: "read_file",
    description:
      "读取文件内容并返回带行号的文本。start_line/end_line 用于限定范围，grep 用于正则过滤。",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "文件路径（相对或绝对）",
        },
        start_line: {
          type: "number",
          description: "起始行号（1-based），可选，默认 1",
        },
        end_line: {
          type: "number",
          description: "结束行号（1-based，闭区间），可选",
        },
        grep: {
          type: "string",
          description: "正则表达式，匹配的行会被保留",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description:
      "创建新文件。如果文件已存在需要 force=true（用于覆盖）。会自动创建父目录。",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "文件路径" },
        content: { type: "string", description: "完整文件内容" },
        force: {
          type: "boolean",
          description: "是否允许覆盖已存在的文件，默认 false",
          default: false,
        },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "edit_file",
    description:
      "修改现有文件。支持批量 edits。old_text 只需提供最小锚点（精确/模糊/锚点三级匹配），无需重复整段代码。",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "文件路径" },
        edits: {
          type: "array",
          description: "编辑项数组，按顺序应用",
          items: {
            type: "object",
            properties: {
              old_text: {
                type: "string",
                description: "要替换的文本（最小锚点即可）",
              },
              new_text: {
                type: "string",
                description: "替换后的新文本",
              },
            },
            required: ["old_text", "new_text"],
          },
        },
      },
      required: ["path", "edits"],
    },
  },
  {
    name: "insert_file",
    description:
      "在指定位置插入新内容。LLM 不需要输出任何原始内容，只需指定锚点和新增内容。",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "文件路径" },
        mode: {
          type: "string",
          enum: ["before", "after", "at_line"],
          description: "插入位置模式",
        },
        anchor: {
          type: "string",
          description: "锚点文本（before/after 模式必填）",
        },
        at_line: {
          type: "number",
          description: "行号（at_line 模式必填，1-based）",
        },
        content: { type: "string", description: "要插入的内容" },
      },
      required: ["path", "mode", "content"],
    },
  },
  {
    name: "delete_file",
    description:
      "删除文件或文件中的代码块。block 模式只需提供函数签名/锚点，自动推断块边界。",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "文件路径" },
        mode: {
          type: "string",
          enum: ["file", "block"],
          description: "file: 删除整个文件；block: 删除代码块",
        },
        target: {
          type: "string",
          description: "代码块锚点（block 模式必填，如函数签名）",
        },
      },
      required: ["path", "mode"],
    },
  },
  {
    name: "patch_file",
    description:
      "批量编辑。一次性提交多个 edit 块（replace/insert/delete），atomic=true 时任一失败全部回滚。",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "文件路径" },
        edits: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: ["replace", "insert_after", "insert_before", "delete_block"],
              },
              old_text: { type: "string" },
              new_text: { type: "string" },
              anchor: { type: "string" },
              content: { type: "string" },
              target: { type: "string" },
            },
            required: ["type"],
          },
        },
        atomic: {
          type: "boolean",
          description: "是否原子操作（任一失败则回滚），默认 true",
          default: true,
        },
      },
      required: ["path", "edits"],
    },
  },
] as const;

export type ToolName = (typeof toolSchemas)[number]["name"];
