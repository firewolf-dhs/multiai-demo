# multiai-demo

[![ci](https://github.com/firewolf-dhs/multiai-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/firewolf-dhs/multiai-demo/actions/workflows/ci.yml)

多 AI 协作开发的最小示范：冻结规格、写范围隔离、交叉审查、自动验收。

- 接口契约：[docs/SPEC.md](docs/SPEC.md)
- 提交流程（PR + CI 门禁）：[docs/PR流程.md](docs/PR流程.md)
- 给所有 AI 的说明书：[AGENTS.md](AGENTS.md)
- 这次协作的真实记录：[docs/协作记录.md](docs/协作记录.md)

## 本地运行

```powershell
npm ci
npm test
npm run typecheck
npm run demo
```

`npm run demo` 是一个交互式待办 CLI（`add` / `list` / `done` / `rm` / `exit`）。

## 结构

```
src/core/store.ts   待办存储（T01）
src/cli/format.ts   列表渲染（T02）
src/cli/index.ts    CLI 组装（T03）
tests/              24 个测试
tasks/              任务卡：交付物 / 写范围 / 验收命令
```

## CI

GitHub Actions：push 到 `main` 或提 PR 时执行 `npm ci`、`tsc --noEmit`、`vitest run`。
