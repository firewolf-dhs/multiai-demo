# SPEC — 待办清单核心（v1，已冻结）

> 本文件是唯一接口契约。任何实现必须与这里一致；变更需同一个 PR 里同时更新本文件与测试。

## 1. 需求

- 用户可以添加待办，标题不能为空
- 可以列出全部待办，按添加顺序
- 可以把一条待办标记为完成
- 可以删除一条待办
- 可以把列表渲染成文本或 JSON

## 2. 数据模型

```ts
export interface Todo {
  id: string        // 唯一，形如 "t_1"
  title: string
  done: boolean
  createdAt: number // 创建时的 Date.now()
}
```

## 3. 接口（签名冻结，不得改名/改参数/改返回类型）

```ts
export interface TodoStore {
  add(title: string): Todo          // 标题为空或全空白 -> throw new Error('EMPTY_TITLE')
  list(): Todo[]                    // 返回副本，按 createdAt 升序（同一毫秒按添加顺序）
  complete(id: string): boolean     // id 不存在返回 false
  remove(id: string): boolean       // id 不存在返回 false
}

export function createStore(): TodoStore
export function createStore(initial: Todo[]): TodoStore
```

`createStore` 可选的 `initial` 为已存在的待办（用于从文件恢复）：

- `list()` 初始返回这些待办（同样按 `createdAt` 升序）
- 新增待办时 id 从初始数据里最大的 `t_<n>` 之后继续；没有初始数据时从 `t_1` 开始
- 传入的数组和对象不会被 store 持有引用（store 内部复制）

```ts
export function renderList(todos: Todo[], options?: { json?: boolean }): string
```

`renderList` 规则：

- `options.json === true`：返回 `JSON.stringify(todos, null, 2)`
- 否则每行一条，格式为 `[x] 1. 标题`（已完成）或 `[ ] 1. 标题`（未完成），序号从 1 开始递增
- 空数组返回字符串 `(empty)`

## 4. 验收用例

### T01 存储

1. `add('写周报')` 返回的 Todo：`done === false`、`title === '写周报'`、`id` 非空
2. 连续 add 两次，`id` 不相同
3. `add('')` 和 `add('   ')` 都抛出 `Error`，`message === 'EMPTY_TITLE'`
4. 添加 3 条后 `list()` 长度为 3，顺序与添加顺序一致
5. `list()` 返回副本：改动返回值里的数组或对象不影响再次 `list()`
6. `complete(存在的 id)` 返回 `true`，之后该条 `done === true`
7. `complete('不存在')` 返回 `false`
8. `remove(存在的 id)` 返回 `true`，之后 `list()` 少一条
9. `remove('不存在')` 返回 `false`

### T02 渲染

1. `renderList([])` 返回 `(empty)`
2. `renderList([])` 与 `renderList([], { json: true })` 分别是 `(empty)` 和 `[]`
3. 两条待办（一条完成一条未完成）渲染为：
   ```
   [x] 1. 写周报
   [ ] 2. 修 bug
   ```
4. 序号在有未完成项时也连续，从 1 开始
5. `{ json: true }` 输出可被 `JSON.parse` 解析，且长度等于输入长度
