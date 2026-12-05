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
