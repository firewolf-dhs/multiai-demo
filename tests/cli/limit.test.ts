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
  run(['add', '一'], store, log)
  run(['add', '二'], store, log)
  run(['add', '三'], store, log)
  run(['done', 't_2'], store, log)
  lines.length = 0
  return { store, lines, log }
}

describe('T14 list --limit', () => {
  test('只输出前 n 条', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--limit', '2'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 一\n[x] 2. 二'])
  })

  test('与 --filter 组合时先过滤再截断', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--filter', 'done', '--limit', '1'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. 二'])
  })

  test('与 --json 组合', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--json', '--limit', '1'], store, log)).toBe(0)
    const parsed = JSON.parse(lines[0] ?? '') as { title: string }[]
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.title).toBe('一')
  })

  test('非法值与缺值都报 INVALID_LIMIT', () => {
    const { store, lines, log } = seeded()

    for (const value of ['0', '-1', 'abc']) {
      lines.length = 0
      expect(run(['list', '--limit', value], store, log)).toBe(2)
      expect(lines).toEqual(['error: INVALID_LIMIT'])
    }

    lines.length = 0
    expect(run(['list', '--limit'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_LIMIT'])
  })

  test('不传 --limit 时行为不变', () => {
    const { store, lines, log } = seeded()

    expect(run(['list'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 一\n[x] 2. 二\n[ ] 3. 三'])
  })

  test('用法里包含 --limit', () => {
    expect(USAGE).toContain('--limit')
  })
})
