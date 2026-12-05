import type { Todo } from '../core/types.js'

/**
 * 把待办列表渲染成文本或 JSON。
 *
 * - `{ json: true }`：返回 `JSON.stringify(todos, null, 2)`（空数组得到 `[]`）
 * - 文本模式：每行 `[x] 1. 标题`（已完成）或 `[ ] 1. 标题`（未完成），序号从 1 连续递增
 * - 文本模式下空数组返回 `(empty)`
 */
export function renderList(todos: Todo[], options: { json?: boolean } = {}): string {
  if (options.json === true) {
    return JSON.stringify(todos, null, 2)
  }

  if (todos.length === 0) {
    return '(empty)'
  }

  return todos
    .map((todo, index) => `${todo.done ? '[x]' : '[ ]'} ${index + 1}. ${todo.title}`)
    .join('\n')
}
