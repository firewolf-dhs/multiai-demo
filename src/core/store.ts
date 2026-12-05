import type { Todo, TodoStore } from './types.js'

/**
 * 内存版待办存储。`initial` 用于从文件恢复已有待办。
 */
export function createStore(initial: Todo[] = []): TodoStore {
  const todos: Todo[] = initial.map((todo) => ({ ...todo }))
  let nextId =
    todos.reduce((max, todo) => {
      const match = /^t_(\d+)$/.exec(todo.id)
      const numeric = match?.[1]
      return numeric === undefined ? max : Math.max(max, Number(numeric))
    }, 0) + 1

  return {
    add(title: string): Todo {
      if (title.trim() === '') {
        throw new Error('EMPTY_TITLE')
      }

      const todo: Todo = {
        id: `t_${nextId}`,
        title,
        done: false,
        createdAt: Date.now(),
      }
      nextId += 1
      todos.push(todo)

      // 返回副本，避免调用方通过返回值修改内部状态。
      return { ...todo }
    },

    list(): Todo[] {
      // 按 createdAt 升序；同一毫秒内保持添加顺序（index 作为次级键）。
      return todos
        .map((todo, index) => ({ todo, index }))
        .sort((a, b) => a.todo.createdAt - b.todo.createdAt || a.index - b.index)
        .map(({ todo }) => ({ ...todo }))
    },

    complete(id: string): boolean {
      const todo = todos.find((item) => item.id === id)
      if (todo === undefined) {
        return false
      }
      todo.done = true
      return true
    },

    remove(id: string): boolean {
      const index = todos.findIndex((item) => item.id === id)
      if (index === -1) {
        return false
      }
      todos.splice(index, 1)
      return true
    },
  }
}
