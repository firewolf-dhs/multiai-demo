# multiai-demo

一个最小的待办清单核心库，用来演示多个 AI 工具协作开发：规格冻结、写范围隔离、交叉审查、自动验收。

## 命令

- 安装依赖：`npm install`
- 全量测试：`npm test`
- 单个测试目录：`npx vitest run tests/core`
- 类型检查：`npm run typecheck`

## CLI 命令

交互模式：`npm run demo`；执行单条命令：`npm run demo -- <命令>`。

| 命令 | 作用 |
|---|---|
| `add <标题>` | 添加待办 |
| `list [--json] [--filter done\|todo] [--sort title] [--limit <n>]` | 列出待办 |
| `search <关键字>` | 按标题搜索，不区分大小写，支持 `--json` |
| `done <id>...` / `rm <id>...` | 批量标记完成 / 删除 |
| `export <文件> [--filter ...] [--sort ...]` | 导出 CSV |
| `import <文件> [--append]` | 从 CSV 导入（默认替换，`--append` 追加） |
| `lists` | 列出命名列表 |
| `rename-list <旧> <新>` | 重命名列表 |
| `delete-list <名字>` | 删除列表 |
| `--file <路径>` | 指定存储文件（默认 `.todos.json`） |
| `--list <名字>` | 使用 `.todos/<名字>.json`（多列表） |

约定：

- `--list` 与 `--file` 互斥；列表名字只允许字母、数字、`_`、`-`，长度 1–32。
- 变更类命令（`add`/`done`/`rm`/`import`）成功后会把结果写回存储文件；`list`/`search`/`export` 只读。
- 错误输出形如 `error: <代码>`（如 `EMPTY_TITLE`、`INVALID_LIMIT`、`LIST_NOT_FOUND`），退出码：0 成功、1 业务错误、2 用法错误。

## 用 Codex 当第二实现者

Windows 上 Codex 的沙箱只能读（`-s workspace-write` 会被降级成 read-only），直接调用时模型只能出方案、写不了文件。用仓库里的脚本绕过：

```powershell
.\scripts\run-codex.ps1 -Task T16 -DryRun   # 只打印将要执行的命令
.\scripts\run-codex.ps1 -Task T16           # 真正执行
```

默认 20 分钟超时；超时会终止 Codex、返回退出码 124，已写入的改动保留在仓库里，需要人工接管。用 `-TimeoutMinutes 15` 调整。

脚本会读取 `tasks/<Task>.md` 组装提示词，用 `--dangerously-bypass-approvals-and-sandbox` 让 Codex 能写文件，结束后打印 `git status`。

注意：

- 模型用 `deepseek-ai/DeepSeek-V4-Pro`；Seed-OSS 和 Kimi-K2.7 与 Codex 的工具协议不兼容（一个输出自家 XML 调用、一个拒绝 `developer` 角色）。
- Codex 产出的代码**必须**人工审 diff、跑 `npm test` 和 `npm run typecheck` 后再提 PR——它可能写出编译不过的代码。
- 无沙箱执行等于信任模型，只在受控仓库里用。

## 目录职责

| 目录 | 职责 | 归属任务 |
|---|---|---|
| `src/core/types.ts` | 共享类型，**冻结，任何任务不得修改** | 脚手架 |
| `src/core/store.ts` | 待办存储实现 | T01 |
| `tests/core/` | 存储测试 | T01 |
| `src/cli/format.ts` | 列表渲染 | T02 |
| `tests/cli/` | 渲染测试 | T02 |
| `src/cli/index.ts` | CLI 组装 | T03 |

## 规则（所有 AI 必须遵守）

1. 只修改任务「写范围」内的文件，范围外一律不碰。
2. 不修改 `src/core/types.ts` 和 `docs/SPEC.md`。
3. 不新增运行时依赖；测试依赖已装好。
4. 接口签名以 `docs/SPEC.md` 为准，不得改名、改参数、改返回类型。
5. 完成后必须自己跑任务里的「验收命令」，全绿才算完成。
6. 提交信息格式：`T01: 实现 store 的 CRUD`。

## Git 规则（强制）

1. **不得直接推 `main`。** `main` 是受保护分支，任何改动（包括只改文档、只改一个错字）都必须走分支 + PR。
2. 流程：从最新 `main` 开分支 → 提交 → 推送分支 → 开 PR → 等 CI 的 `test` 检查通过 → 由人合并。
3. AI 只负责推自己的分支和开 PR，**不合并、不删除 `main`、不强推**。
4. 推送前必须本地跑过 `npm test` 和 `npm run typecheck`，不要用 CI 当第一道测试。
5. 一个 PR 只做一件事；分支名带任务号，例如 `t04-cli-json`、`docs/pr-rule`。
6. 分支合并后由发起方删除，不要留一堆陈旧分支。

## 完成定义

- 验收命令通过
- `npm run typecheck` 无错误
- 没有 `any`、没有 `@ts-ignore`
