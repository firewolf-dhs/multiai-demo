import { describe, expect, it } from 'vitest'
import { renderList } from '../../src/cli/format.js'
import type { Todo } from '../../src/core/types.js'

function makeTodo(id: string, title: string, done: boolean, createdAt = 0): Todo {
  return { id, title, done, createdAt }
}

function isTodoArray(value: unknown): value is Todo[] {
  return Array.isArray(value)
}

describe('renderList 文本模式', () => {
  // SPEC T02-1：空数组返回 (empty)
  it('空数组返回 (empty)', () => {
    expect(renderList([])).toBe('(empty)')
  })

  // SPEC T02-3：一条完成、一条未完成时的精确文本
  it('两条待办（一完成一未完成）渲染为逐行 [x]/[ ] + 序号 + 标题', () => {
    const todos = [
      makeTodo('t_1', '写周报', true, 1),
      makeTodo('t_2', '修 bug', false, 2),
    ]

    expect(renderList(todos)).toBe('[x] 1. 写周报\n[ ] 2. 修 bug')
  })

  // SPEC T02-4：有未完成项时序号仍从 1 连续
  it('序号在有未完成项时也连续，从 1 开始', () => {
    const todos = [
      makeTodo('t_1', '写周报', false, 1),
      makeTodo('t_2', '修 bug', false, 2),
      makeTodo('t_3', '发版', true, 3),
      makeTodo('t_4', '复盘', false, 4),
    ]

    const lines = renderList(todos).split('\n')

    expect(lines).toEqual([
      '[ ] 1. 写周报',
      '[ ] 2. 修 bug',
      '[x] 3. 发版',
      '[ ] 4. 复盘',
    ])
  })

  it('文本模式不修改传入的数组和对象', () => {
    const todos = [makeTodo('t_1', '写周报', true, 1)]
    const snapshot = structuredClone(todos)

    renderList(todos)

    expect(todos).toEqual(snapshot)
  })
})

describe('renderList JSON 模式', () => {
  // SPEC T02-2：空数组的文本与 JSON 输出分别是 (empty) 和 []
  it('空数组的文本与 JSON 输出分别是 (empty) 和 []', () => {
    expect(renderList([])).toBe('(empty)')
    expect(renderList([], { json: true })).toBe('[]')
  })

  // SPEC T02-5：JSON 可解析，且长度等于输入长度
  it('输出可被 JSON.parse 解析，且长度等于输入长度', () => {
    const todos = [
      makeTodo('t_1', '写周报', true, 1),
      makeTodo('t_2', '修 bug', false, 2),
      makeTodo('t_3', '发版', false, 3),
    ]

    const parsed: unknown = JSON.parse(renderList(todos, { json: true }))

    expect(isTodoArray(parsed)).toBe(true)
    if (!isTodoArray(parsed)) {
      throw new Error('renderList 的 JSON 输出不是数组')
    }
    expect(parsed).toHaveLength(todos.length)
    expect(parsed).toEqual(todos)
  })

  it('JSON 输出与 JSON.stringify(todos, null, 2) 一致', () => {
    const todos = [makeTodo('t_1', '写周报', false, 1)]

    expect(renderList(todos, { json: true })).toBe(JSON.stringify(todos, null, 2))
  })

  it('json 未显式传 true 时按文本模式渲染', () => {
    const todos = [makeTodo('t_1', '写周报', false, 1)]

    expect(renderList(todos, {})).toBe('[ ] 1. 写周报')
    expect(renderList(todos, { json: false })).toBe('[ ] 1. 写周报')
  })
})
