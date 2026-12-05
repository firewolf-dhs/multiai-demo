import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { createStore } from '../../src/core/store.js'
import { execute, splitFile } from '../../src/cli/index.js'
import { readTodos, writeTodos } from '../../src/cli/storage.js'
import type { Todo } from '../../src/core/types.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-todos-'))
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

describe('T05 storage', () => {
  test('文件不存在时读成空列表', () => {
    const file = join(tempDir(), 'missing.json')
    expect(readTodos(file)).toEqual([])
  })

  test('写入后能原样读回，且不留下临时文件', () => {
    const directory = tempDir()
    const file = join(directory, 'todos.json')
    const todos: Todo[] = [{ id: 't_1', title: '写周报', done: false, createdAt: 1 }]

    writeTodos(file, todos)

    expect(readTodos(file)).toEqual(todos)
    expect(existsSync(`${file}.tmp`)).toBe(false)
  })

  test('目录不存在时自动创建', () => {
    const file = join(tempDir(), 'nested', 'deep', 'todos.json')
    writeTodos(file, [])
    expect(existsSync(file)).toBe(true)
  })

  test('内容不合法时抛 INVALID_TODO_FILE', () => {
    const file = join(tempDir(), 'bad.json')
    writeFileSync(file, '{"not":"an array"}', 'utf8')
    expect(() => readTodos(file)).toThrow('INVALID_TODO_FILE')
  })

  test('JSON 语法错误时抛错', () => {
    const file = join(tempDir(), 'broken.json')
    writeFileSync(file, '{oops', 'utf8')
    expect(() => readTodos(file)).toThrow()
  })
})

describe('T05 CLI 持久化', () => {
  test('add 写文件，下一次 list 能读出来', () => {
    const file = join(tempDir(), 'todos.json')
    const first = collect()
    expect(execute(['add', '写周报', '--file', file], first.log)).toBe(0)
    expect(first.lines).toEqual(['added: t_1'])
    expect(existsSync(file)).toBe(true)

    const second = collect()
    expect(execute(['list', '--file', file], second.log)).toBe(0)
    expect(second.lines).toEqual(['[ ] 1. 写周报'])
  })

  test('id 在已有数据后继续，不会重复', () => {
    const file = join(tempDir(), 'todos.json')
    execute(['add', '第一条', '--file', file], () => {})
    execute(['add', '第二条', '--file', file], () => {})

    const lines: string[] = []
    execute(['list', '--json', '--file', file], (line) => lines.push(line))
    const parsed = JSON.parse(lines.join('\n')) as Todo[]
    expect(parsed.map((todo) => todo.id)).toEqual(['t_1', 't_2'])
  })

  test('done 与 rm 的结果会写回文件', () => {
    const file = join(tempDir(), 'todos.json')
    execute(['add', '写周报', '--file', file], () => {})
    execute(['done', 't_1', '--file', file], () => {})

    const afterDone = collect()
    execute(['list', '--file', file], afterDone.log)
    expect(afterDone.lines).toEqual(['[x] 1. 写周报'])

    execute(['rm', 't_1', '--file', file], () => {})
    const afterRemove = collect()
    execute(['list', '--file', file], afterRemove.log)
    expect(afterRemove.lines).toEqual(['(empty)'])
  })

  test('批量 done 一次写回，结果持久化', () => {
    const file = join(tempDir(), 'todos.json')
    execute(['add', '第一条', '--file', file], () => {})
    execute(['add', '第二条', '--file', file], () => {})

    const lines: string[] = []
    expect(execute(['done', 't_1', 't_2', '--file', file], (line) => lines.push(line))).toBe(0)
    expect(lines).toEqual(['done: t_1', 'done: t_2'])

    const listed: string[] = []
    execute(['list', '--file', file], (line) => listed.push(line))
    expect(listed).toEqual(['[x] 1. 第一条\n[x] 2. 第二条'])
  })

  test('list 不会创建文件', () => {    const file = join(tempDir(), 'todos.json')
    const lines = collect()
    expect(execute(['list', '--file', file], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['(empty)'])
    expect(existsSync(file)).toBe(false)
  })

  test('文件损坏时报错且不覆盖原文件', () => {
    const file = join(tempDir(), 'todos.json')
    writeFileSync(file, 'broken!', 'utf8')

    const lines = collect()
    expect(execute(['add', '写周报', '--file', file], lines.log)).toBe(1)
    expect(readFileSync(file, 'utf8')).toBe('broken!')
  })

  test('支持 --file=<路径> 写法', () => {
    const file = join(tempDir(), 'todos.json')
    expect(execute([`--file=${file}`, 'add', '写周报'], () => {})).toBe(0)

    const lines = collect()
    execute(['list', `--file=${file}`], lines.log)
    expect(lines.lines).toEqual(['[ ] 1. 写周报'])
  })

  test('--file 缺少路径时报错', () => {
    const lines = collect()
    expect(execute(['add', 'x', '--file'], lines.log)).toBe(1)
    expect(lines.lines[0]).toBe('error: MISSING_FILE_ARG')
    expect(() => splitFile(['--file'])).toThrow('MISSING_FILE_ARG')
  })
})

describe('T05 createStore(initial)', () => {
  test('恢复已有待办并从最大编号继续', () => {
    const store = createStore([
      { id: 't_7', title: '旧任务', done: false, createdAt: 1 },
      { id: 'custom', title: '自定义 id', done: true, createdAt: 2 },
    ])

    expect(store.list()).toHaveLength(2)
    expect(store.add('新任务').id).toBe('t_8')
  })
})
