# 提交流程（PR 工作流）

`main` 是受保护分支：不能直接推，只能通过 PR 合并，且 CI 必须通过。

## 一次改动

1. 从最新的 `main` 开分支，名字带任务号：

   ```powershell
   git checkout main
   git pull
   git checkout -b t04-xxx
   ```

2. 改代码，跑本地验收：

   ```powershell
   npm test
   npm run typecheck
   ```

3. 提交并推送：

   ```powershell
   git add -A
   git commit -m "T04: 做什么"
   git push -u origin t04-xxx
   ```

4. 开 PR（网页或 `gh pr create`），写清楚：改了什么、为什么、怎么验证。

5. 等 CI 变绿（检查名 `test`），再让另一个模型或人审 diff。

6. Squash 合并，删除分支。

## 为什么这样卡

- CI 不过不能合，避免"本地能跑、换环境就崩"
- 审查在合并前，避免"先合再修"
- 一个 PR 一件事，出问题好回滚

## AI 协作时的约定

- 实现代理只在自己的分支和写范围内改
- 审查代理读 `git diff main...HEAD`，不看实现者的解释
- 合并由人做（或集成者），合并前跑一遍全量测试
