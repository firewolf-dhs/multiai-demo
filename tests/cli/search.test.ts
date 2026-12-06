import { describe, expect, test } from 'vitest'
import { run, USAGE } from '../../src/cli/index.js'
import { createStore } from '../../src/core/store.js'

function harness() {
  const store = createStore()
  const lines: string[] = []
  const log = (line: string) => lines.push(line)
  return { store, lines, log }
}

function seeded() {
  const { store, lines, log } = harness()
  run(['add', '写周报'], store, log)
  run(['add', '修 Bug'], store, log)
  run(['add', '写文档'], store, log)
  return { store, lines, log }
}

function seededMixed() {
  const { store, lines, log } = harness()
  run(['add', '写周报'], store, log)
  run(['add', '修 Bug'], store, log)
  run(['add', '写文档'], store, log)
  const todos = store.list()
  const bug = todos.find((t) => t.title === '修 Bug')
  if (bug) store.complete(bug.id)
  lines.length = 0
  return { store, lines, log }
}

describe('T12 search', () => {
  test('按标题子串匹配（不区分大小写）', () => {
    const { store, lines, log } = seeded()
    lines.length = 0

    expect(run(['search', 'bug'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 修 Bug'])
  })

  test('匹配多条时按原顺序输出', () => {
    const { store, lines, log } = seeded()
    lines.length = 0

    expect(run(['search', '写'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报\n[ ] 2. 写文档'])
  })

  test('多词关键字用空格连接后匹配', () => {
    const { store, lines, log } = harness()
    run(['add', '写 周报'], store, log)
    run(['add', '写文档'], store, log)
    lines.length = 0

    expect(run(['search', '写', '周报'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写 周报'])
  })

  test('没有匹配时输出 (empty)', () => {
    const { store, lines, log } = seeded()
    lines.length = 0

    expect(run(['search', '不存在'], store, log)).toBe(0)
    expect(lines).toEqual(['(empty)'])
  })

  test('--json 与搜索组合', () => {
    const { store, lines, log } = seeded()
    lines.length = 0

    expect(run(['search', '写', '--json'], store, log)).toBe(0)
    const parsed = JSON.parse(lines[0] ?? '') as { title: string }[]
    expect(parsed.map((todo) => todo.title)).toEqual(['写周报', '写文档'])
  })

  test('缺关键字时打印用法并返回 2', () => {
    const { store, lines, log } = harness()

    expect(run(['search'], store, log)).toBe(2)
    expect(lines).toEqual([USAGE])
  })
})

describe('T15 search --filter', () => {
  test('--filter done 只在已完成里搜索', () => {
    const { store, lines, log } = seededMixed()
    expect(run(['search', '修', '--filter', 'done'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. 修 Bug'])
  })

  test('--filter todo 只在未完成里搜索', () => {
    const { store, lines, log } = seededMixed()
    expect(run(['search', '写', '--filter', 'todo'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报\n[ ] 2. 写文档'])
  })

  test('--filter=done 等号形式也生效', () => {
    const { store, lines, log } = seededMixed()
    const todos = store.list()
    const week = todos.find((t) => t.title === '写周报')
    if (week) store.complete(week.id)
    lines.length = 0
    expect(run(['search', '写', '--filter=done'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. 写周报'])
  })

  test('--filter 值非法时输出 error: INVALID_FILTER 并返回 2', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写', '--filter', 'all'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_FILTER'])
  })

  test('--filter 无值也报 INVALID_FILTER', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写', '--filter'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_FILTER'])
  })

  test('不传 --filter 时行为与 T12 一致', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报\n[ ] 2. 写文档'])
  })

  test('--json 与 --filter 可组合', () => {
    const { store, lines, log } = seededMixed()
    expect(run(['search', '写', '--filter', 'todo', '--json'], store, log)).toBe(0)
    const parsed = JSON.parse(lines[0] ?? '') as { title: string }[]
    expect(parsed.map((t) => t.title)).toEqual(['写周报', '写文档'])
  })
})

describe('T16 search --limit', () => {
  test('只输出搜索结果的前 n 条', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写', '--limit', '1'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报'])
  })

  test('先过滤再截断', () => {
    const { store, lines, log } = seededMixed()
    lines.length = 0
    expect(run(['search', '写', '--filter', 'todo', '--limit', '1'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报'])
  })

  test('与 --json 组合', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写', '--json', '--limit', '2'], store, log)).toBe(0)
    const parsed = JSON.parse(lines[0] ?? '') as { title: string }[]
    expect(parsed.map((t) => t.title)).toEqual(['写周报', '写文档'])
  })

  test('非法值与缺值都报 INVALID_LIMIT', () => {
    const { store, lines, log } = seeded()

    for (const value of ['0', '-1', 'abc']) {
      lines.length = 0
      expect(run(['search', '写', '--limit', value], store, log)).toBe(2)
      expect(lines).toEqual(['error: INVALID_LIMIT'])
    }

    lines.length = 0
    expect(run(['search', '写', '--limit'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_LIMIT'])
  })

  test('不传 --limit 时行为不变', () => {
    const { store, lines, log } = seeded()
    lines.length = 0
    expect(run(['search', '写'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报\n[ ] 2. 写文档'])
  })
})
