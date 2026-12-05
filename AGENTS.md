# multiai-demo

一个最小的待办清单核心库，用来演示多个 AI 工具协作开发：规格冻结、写范围隔离、交叉审查、自动验收。

## 命令

- 安装依赖：`npm install`
- 全量测试：`npm test`
- 单个测试目录：`npx vitest run tests/core`
- 类型检查：`npm run typecheck`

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

## 完成定义

- 验收命令通过
- `npm run typecheck` 无错误
- 没有 `any`、没有 `@ts-ignore`
