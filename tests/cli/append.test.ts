import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { execute } from '../../src/cli/index.js'
import { mergeTodos } from '../../src/cli/storage.js'
import { toCsv } from '../../src/cli/csv.js'
import type { Todo } from '../../src/core/types.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-append-'))
  directories.push(directory)
  return directory
}

function collect(): { lines: string[]; log: (line: string) => void } {
  const lines: string[] = []
  return { lines, log: (line: string) => lines.push(line) }
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

const incoming: Todo[] = [
  { id: 't_1', title: '导入一', done: false, createdAt: 100 },
  { id: 't_2', title: '导入二', done: true, createdAt: 101 },
]

describe('T10 mergeTodos', () => {
  test('没有冲突时原样追加', () => {
    const existing: Todo[] = [{ id: 't_1', title: '已有', done: false, createdAt: 1 }]
    const merged = mergeTodos(existing, [{ id: 't_9', title: '新', done: false, createdAt: 2 }])
    expect(merged.map((todo) => todo.id)).toEqual(['t_1', 't_9'])
  })

  test('id 冲突时导入项改号，已有数据不变', () => {
    const existing: Todo[] = [
      { id: 't_1', title: '已有', done: false, createdAt: 1 },
      { id: 't_5', title: '已有二', done: true, createdAt: 2 },
    ]
    const merged = mergeTodos(existing, incoming)

    // t_1 冲突改为 t_6；t_2 没有冲突，保持原 id
    expect(merged.map((todo) => todo.id)).toEqual(['t_1', 't_5', 't_6', 't_2'])
    expect(merged.map((todo) => todo.title)).toEqual(['已有', '已有二', '导入一', '导入二'])
  })

  test('不修改入参数组', () => {
    const existing: Todo[] = [{ id: 't_1', title: '已有', done: false, createdAt: 1 }]
    mergeTodos(existing, incoming)
    expect(existing).toHaveLength(1)
    expect(incoming.map((todo) => todo.id)).toEqual(['t_1', 't_2'])
  })
})

describe('T10 import --append', () => {
  test('追加导入保留原列表并合并', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'in.csv')

    execute(['add', '旧数据', '--file', storeFile], () => {})
    writeFileSync(csvFile, toCsv(incoming), 'utf8')

    const lines = collect()
    expect(execute(['import', csvFile, '--append', '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['imported: 2 (total: 3)'])

    const listed: string[] = []
    execute(['list', '--json', '--file', storeFile], (line) => listed.push(line))
    const todos = JSON.parse(listed.join('\n')) as Todo[]
    expect(todos).toHaveLength(3)

    // list 按 createdAt 升序，所以导入的两条（100/101）排在旧数据（当前时间）前面
    const byTitle = new Map(todos.map((todo) => [todo.title, todo.id]))
    expect(byTitle.get('旧数据')).toBe('t_1')
    expect(byTitle.get('导入一')).toBe('t_2')
    expect(byTitle.get('导入二')).toBe('t_3')
  })

  test('不带 --append 时仍然是替换语义', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'in.csv')

    execute(['add', '旧数据', '--file', storeFile], () => {})
    writeFileSync(csvFile, toCsv(incoming), 'utf8')

    const lines = collect()
    expect(execute(['import', csvFile, '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['imported: 2'])

    const listed: string[] = []
    execute(['list', '--file', storeFile], (line) => listed.push(line))
    expect(listed).toEqual(['[ ] 1. 导入一\n[x] 2. 导入二'])
  })

  test('追加时 CSV 损坏，原列表不受影响', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'bad.csv')

    execute(['add', '旧数据', '--file', storeFile], () => {})
    writeFileSync(csvFile, 'bad,header\n1,2', 'utf8')

    const lines = collect()
    expect(execute(['import', csvFile, '--append', '--file', storeFile], lines.log)).toBe(1)
    expect(lines.lines[0]).toContain('INVALID_CSV')

    const listed: string[] = []
    execute(['list', '--file', storeFile], (line) => listed.push(line))
    expect(listed).toEqual(['[ ] 1. 旧数据'])
  })
})
