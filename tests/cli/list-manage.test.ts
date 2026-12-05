import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { execute, USAGE } from '../../src/cli/index.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-manage-'))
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

function setup(): string {
  const directory = tempDir()
  const defaultFile = join(directory, 'todos.json')
  execute(['add', '工作一', '--list', 'work'], () => {}, defaultFile)
  execute(['add', '生活一', '--list', 'home'], () => {}, defaultFile)
  return defaultFile
}

describe('T13 列表管理', () => {
  test('lists 按名字排序列出命名列表', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['lists'], lines.log, defaultFile)).toBe(0)
    expect(lines.lines).toEqual(['home\nwork'])
  })

  test('没有任何命名列表时输出 (none)', () => {
    const directory = tempDir()
    const lines = collect()

    expect(execute(['lists'], lines.log, join(directory, 'todos.json'))).toBe(0)
    expect(lines.lines).toEqual(['(none)'])
  })

  test('rename-list 改名后内容保留', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['rename-list', 'work', 'job'], lines.log, defaultFile)).toBe(0)
    expect(lines.lines).toEqual(['renamed: work -> job'])

    const listed = collect()
    execute(['lists'], listed.log, defaultFile)
    expect(listed.lines).toEqual(['home\njob'])

    const todos = collect()
    execute(['list', '--list', 'job'], todos.log, defaultFile)
    expect(todos.lines).toEqual(['[ ] 1. 工作一'])
  })

  test('rename-list 源不存在报 LIST_NOT_FOUND', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['rename-list', 'nope', 'job'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: LIST_NOT_FOUND'])
  })

  test('rename-list 目标已存在报 LIST_EXISTS', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['rename-list', 'work', 'home'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: LIST_EXISTS'])
  })

  test('非法名字报 INVALID_LIST', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['rename-list', 'work', '../evil'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: INVALID_LIST'])
  })

  test('delete-list 删除后列表消失', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['delete-list', 'work'], lines.log, defaultFile)).toBe(0)
    expect(lines.lines).toEqual(['deleted: work'])

    const listed = collect()
    execute(['lists'], listed.log, defaultFile)
    expect(listed.lines).toEqual(['home'])
  })

  test('delete-list 不存在报 LIST_NOT_FOUND', () => {
    const defaultFile = setup()
    const lines = collect()

    expect(execute(['delete-list', 'nope'], lines.log, defaultFile)).toBe(1)
    expect(lines.lines).toEqual(['error: LIST_NOT_FOUND'])
  })

  test('缺参数时打印用法并返回 2', () => {
    const defaultFile = setup()

    const rename = collect()
    expect(execute(['rename-list', 'work'], rename.log, defaultFile)).toBe(2)
    expect(rename.lines).toEqual([USAGE])

    const del = collect()
    expect(execute(['delete-list'], del.log, defaultFile)).toBe(2)
    expect(del.lines).toEqual([USAGE])
  })
})
