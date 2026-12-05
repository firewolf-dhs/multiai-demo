import { describe, expect, test } from 'vitest'
import { run, USAGE } from '../../src/cli/index.js'
import { renderList } from '../../src/cli/format.js'
import { createStore } from '../../src/core/store.js'

function harness() {
  const store = createStore()
  const lines: string[] = []
  const log = (line: string) => lines.push(line)
  return { store, lines, log }
}

describe('T03 CLI', () => {
  test('没有参数时打印用法并返回 2', () => {
    const { store, lines, log } = harness()
    expect(run([], store, log)).toBe(2)
    expect(lines).toEqual([USAGE])
  })

  test('未知命令打印用法并返回 2', () => {
    const { store, lines, log } = harness()
    expect(run(['nope'], store, log)).toBe(2)
    expect(lines).toEqual([USAGE])
  })

  test('add 添加待办并打印 id', () => {
    const { store, lines, log } = harness()
    expect(run(['add', '写', '周报'], store, log)).toBe(0)
    expect(lines).toEqual(['added: t_1'])
    expect(store.list()).toHaveLength(1)
    expect(store.list()[0]?.title).toBe('写 周报')
  })

  test('add 空标题返回 1 并打印错误', () => {
    const { store, lines, log } = harness()
    expect(run(['add', '   '], store, log)).toBe(1)
    expect(lines).toEqual(['error: EMPTY_TITLE'])
    expect(store.list()).toHaveLength(0)
  })

  test('list 输出 renderList 的结果', () => {
    const { store, lines, log } = harness()
    run(['add', '写周报'], store, log)
    run(['add', '修bug'], store, log)
    lines.length = 0
    expect(run(['list'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. 写周报\n[ ] 2. 修bug'])
  })

  test('done 与 rm 支持批量 id，逐条输出结果', () => {
    const { store, lines, log } = harness()
    run(['add', '写周报'], store, log)
    run(['add', '修bug'], store, log)
    lines.length = 0

    expect(run(['done', 't_1', 't_404', 't_2'], store, log)).toBe(0)
    expect(lines).toEqual(['done: t_1', 'not found: t_404', 'done: t_2'])
    expect(store.list().every((todo) => todo.done)).toBe(true)

    lines.length = 0
    expect(run(['rm', 't_1', 't_9'], store, log)).toBe(0)
    expect(lines).toEqual(['removed: t_1', 'not found: t_9'])
    expect(store.list()).toHaveLength(1)
  })

  test('done / rm 不带 id 时打印用法并返回 2', () => {
    const { store, lines, log } = harness()
    expect(run(['done'], store, log)).toBe(2)
    expect(lines).toEqual([USAGE])
  })
})

describe('T04 list --json', () => {
  /** 两条待办（一条完成、一条未完成），并清掉前面 add/done 产生的输出。 */
  function seeded() {
    const { store, lines, log } = harness()
    run(['add', '写周报'], store, log)
    run(['add', '修bug'], store, log)
    run(['done', 't_1'], store, log)
    lines.length = 0
    return { store, lines, log }
  }

  test('list --json 输出与 renderList(store.list(), { json: true }) 一致', () => {
    const { store, lines, log } = seeded()
    expect(run(['list', '--json'], store, log)).toBe(0)
    expect(lines).toEqual([renderList(store.list(), { json: true })])

    const parsed = JSON.parse(lines[0] ?? '') as unknown[]
    expect(parsed).toHaveLength(2)
    expect(parsed).toEqual(store.list())
  })

  test('list 不带 --json 时保持原有文本输出', () => {
    const { store, lines, log } = seeded()
    expect(run(['list'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. 写周报\n[ ] 2. 修bug'])
    expect(lines).toEqual([renderList(store.list())])
  })

  test('--json 出现在其它位置也生效，未知参数被忽略', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--json', '--foo'], store, log)).toBe(0)
    expect(lines).toEqual([renderList(store.list(), { json: true })])

    lines.length = 0
    expect(run(['list', '--foo', '--json'], store, log)).toBe(0)
    expect(lines).toEqual([renderList(store.list(), { json: true })])

    expect(lines).not.toEqual([renderList(store.list())])
  })

  test('空列表：--json 输出 []，文本输出 (empty)', () => {
    const { store, lines, log } = harness()

    expect(run(['list', '--json'], store, log)).toBe(0)
    expect(lines).toEqual(['[]'])

    lines.length = 0
    expect(run(['list'], store, log)).toBe(0)
    expect(lines).toEqual(['(empty)'])
  })
})

describe('T07 list 过滤与排序', () => {
  function seeded() {
    const { store, lines, log } = harness()
    run(['add', 'b 任务'], store, log)
    run(['add', 'a 任务'], store, log)
    run(['done', 't_1'], store, log)
    lines.length = 0
    return { store, lines, log }
  }

  test('--filter done 只显示已完成，序号从 1 开始', () => {
    const { store, lines, log } = seeded()
    expect(run(['list', '--filter', 'done'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. b 任务'])
  })

  test('--filter todo 只显示未完成', () => {
    const { store, lines, log } = seeded()
    expect(run(['list', '--filter', 'todo'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. a 任务'])
  })

  test('--filter 值非法时报错并返回 2', () => {
    const { store, lines, log } = seeded()
    expect(run(['list', '--filter', 'all'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_FILTER'])
  })

  test('--sort title 按标题排序，默认仍是创建顺序', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--sort', 'title'], store, log)).toBe(0)
    expect(lines).toEqual(['[ ] 1. a 任务\n[x] 2. b 任务'])

    lines.length = 0
    expect(run(['list'], store, log)).toBe(0)
    expect(lines).toEqual(['[x] 1. b 任务\n[ ] 2. a 任务'])
  })

  test('--sort 值非法时报错并返回 2', () => {
    const { store, lines, log } = seeded()
    expect(run(['list', '--sort', 'size'], store, log)).toBe(2)
    expect(lines).toEqual(['error: INVALID_SORT'])
  })

  test('--filter 与 --json 组合，也支持 --filter=done 写法', () => {
    const { store, lines, log } = seeded()

    expect(run(['list', '--filter=done', '--json'], store, log)).toBe(0)
    const parsed = JSON.parse(lines[0] ?? '') as { id: string }[]
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.id).toBe('t_1')
  })
})
