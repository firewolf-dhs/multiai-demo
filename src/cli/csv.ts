import type { Todo } from '../core/types.js'

const HEADER = ['id', 'title', 'done', 'createdAt'] as const

function escapeField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** 导出为 RFC 4180 风格 CSV，首行固定表头。 */
export function toCsv(todos: Todo[]): string {
  const lines = [HEADER.join(',')]
  for (const todo of todos) {
    lines.push([todo.id, escapeField(todo.title), String(todo.done), String(todo.createdAt)].join(','))
  }
  return `${lines.join('\n')}\n`
}

/** 把 CSV 文本拆成字段行，支持引号、逗号和字段内换行。 */
function parseRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }

    if (character === '"') {
      quoted = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (character === '\r') {
      // Windows 换行里的 \r 直接忽略
    } else {
      field += character
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((line) => !(line.length === 1 && line[0] === ''))
}

/** 解析 CSV；表头不符、列数不对、类型不对或 id 重复都抛 INVALID_CSV。 */
export function parseCsv(text: string): Todo[] {
  const rows = parseRows(text)
  if (rows.length === 0) {
    throw new Error('INVALID_CSV')
  }

  const header = rows[0]?.map((cell) => cell.trim()) ?? []
  if (header.join(',') !== HEADER.join(',')) {
    throw new Error('INVALID_CSV')
  }

  const todos: Todo[] = []
  const seen = new Set<string>()

  for (let line = 1; line < rows.length; line += 1) {
    const columns = rows[line]
    if (columns === undefined || columns.length !== HEADER.length) {
      throw new Error(`INVALID_CSV: line ${line + 1}`)
    }

    const [id, title, done, createdAt] = columns as [string, string, string, string]
    const doneValue = done === 'true' ? true : done === 'false' ? false : null
    const createdValue = Number(createdAt)

    if (id === '' || seen.has(id) || doneValue === null || !Number.isFinite(createdValue)) {
      throw new Error(`INVALID_CSV: line ${line + 1}`)
    }

    seen.add(id)
    todos.push({ id, title, done: doneValue, createdAt: createdValue })
  }

  return todos
}
