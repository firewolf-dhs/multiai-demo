import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Todo } from '../core/types.js'

function isTodo(value: unknown): value is Todo {
  if (typeof value !== 'object' || value === null) return false
  const todo = value as Record<string, unknown>
  return (
    typeof todo.id === 'string' &&
    typeof todo.title === 'string' &&
    typeof todo.done === 'boolean' &&
    typeof todo.createdAt === 'number'
  )
}

/** 读取待办文件；文件不存在视为空列表，内容不合法则抛错。 */
export function readTodos(file: string): Todo[] {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  }

  const data: unknown = JSON.parse(text)
  if (!Array.isArray(data) || !data.every(isTodo)) {
    throw new Error('INVALID_TODO_FILE')
  }
  return data
}

/** 原子写入：先写临时文件再改名，避免写到一半崩溃留下半个文件。 */
export function writeTodos(file: string, todos: Todo[]): void {
  const directory = dirname(file)
  if (directory !== '' && directory !== '.') {
    mkdirSync(directory, { recursive: true })
  }

  const temporary = `${file}.tmp`
  writeFileSync(temporary, `${JSON.stringify(todos, null, 2)}\n`, 'utf8')
  renameSync(temporary, file)
}
