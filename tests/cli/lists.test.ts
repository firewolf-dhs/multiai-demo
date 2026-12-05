import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { execute } from '../../src/cli/index.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-lists-'))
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

describe('T09 多列表', () => {
  test('--list 写到 .todos/<名字>.json，默认文件不受影响', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')
    const listFile = join(dirname(defaultFile), '.todos', 'work.json')

    const lines = collect()
    expect(execute(['add', '工作', '--list', 'work'], lines.log, defaultFile)).toBe(0)
    expect(lines.lines).toEqual(['added: t_1'])
    expect(existsSync(listFile)).toBe(true)
    expect(existsSync(defaultFile)).toBe(false)
  })

  test('不同名字的列表互相隔离', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')

    execute(['add', '工作', '--list', 'work'], () => {}, defaultFile)
    execute(['add', '生活', '--list', 'home'], () => {}, defaultFile)

    const work = collect()
    execute(['list', '--list', 'work'], work.log, defaultFile)
    expect(work.lines).toEqual(['[ ] 1. 工作'])

    const home = collect()
    execute(['list', '--list', 'home'], home.log, defaultFile)
    expect(home.lines).toEqual(['[ ] 1. 生活'])
  })

  test('--list=<名字> 写法同样生效', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')

    expect(execute(['add', '工作', '--list=work'], () => {}, defaultFile)).toBe(0)

    const lines = collect()
    execute(['list', '--list=work'], lines.log, defaultFile)
    expect(lines.lines).toEqual(['[ ] 1. 工作'])
  })

  test('非法名字报 INVALID_LIST', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')
    const lines = collect()

    expect(execute(['add', 'x', '--list', '../evil'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: INVALID_LIST'])
  })

  test('--list 与 --file 同时出现时报冲突', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')
    const lines = collect()

    expect(execute(['add', 'x', '--list', 'work', '--file', join(directory, 'x.json')], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: LIST_AND_FILE_CONFLICT'])
  })

  test('--list 缺少值时报文错误', () => {
    const directory = tempDir()
    const defaultFile = join(directory, 'todos.json')
    const lines = collect()

    expect(execute(['add', 'x', '--list'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: MISSING_LIST_ARG'])
  })
})
