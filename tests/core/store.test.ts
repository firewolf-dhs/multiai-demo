import { describe, expect, it, vi } from 'vitest'

import { createStore } from '../../src/core/store.js'
import type { Todo } from '../../src/core/types.js'

function captureError(fn: () => unknown): Error {
  try {
    fn()
  } catch (error) {
    if (error instanceof Error) {
      return error
    }
    throw new Error(`expected an Error, got: ${String(error)}`)
  }
  throw new Error('expected the call to throw, but it did not')
}

function getTodo(todos: Todo[], index: number): Todo {
  const todo = todos[index]
  if (todo === undefined) {
    throw new Error(`missing todo at index ${index}`)
  }
  return todo
}

describe('SPEC 4 T01 存储', () => {
  it('用例 1：add 返回 done=false、title 正确、id 非空', () => {
    const store = createStore()

    const todo = store.add('写周报')

    expect(todo.done).toBe(false)
    expect(todo.title).toBe('写周报')
    expect(typeof todo.id).toBe('string')
    expect(todo.id.length).toBeGreaterThan(0)
    expect(typeof todo.createdAt).toBe('number')
  })

  it('用例 2：连续 add 两次，id 不相同', () => {
    const store = createStore()

    const first = store.add('第一条')
    const second = store.add('第二条')

    expect(first.id).not.toBe(second.id)
    expect(new Set([first.id, second.id]).size).toBe(2)
  })

  it('用例 3：add("") 与 add("   ") 抛出 message 为 EMPTY_TITLE 的 Error', () => {
    const store = createStore()

    for (const title of ['', '   ']) {
      const error = captureError(() => store.add(title))
      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe('EMPTY_TITLE')
    }
    // 空白标题被拒绝后，存储里不应留下任何记录。
    expect(store.list()).toEqual([])
  })

  it('用例 4：添加 3 条后 list() 长度为 3，顺序与添加顺序一致', () => {
    const store = createStore()

    store.add('写周报')
    store.add('修 bug')
    store.add('开会')

    const todos = store.list()
    expect(todos).toHaveLength(3)
    expect(todos.map((todo) => todo.title)).toEqual(['写周报', '修 bug', '开会'])
    expect(todos.map((todo) => todo.id)).toEqual(['t_1', 't_2', 't_3'])
    expect(todos.map((todo) => todo.createdAt)).toEqual(
      [...todos.map((todo) => todo.createdAt)].sort((a, b) => a - b),
    )
  })

  it('用例 4 补充：同一毫秒创建时按添加顺序返回', () => {
    const store = createStore()
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)

    try {
      store.add('a')
      store.add('b')
      store.add('c')
    } finally {
      now.mockRestore()
    }

    expect(store.list().map((todo) => todo.title)).toEqual(['a', 'b', 'c'])
  })

  it('用例 5：list() 返回副本，改动返回值不影响再次 list()', () => {
    const store = createStore()
    store.add('写周报')
    store.add('修 bug')

    const snapshot = store.list()
    const first = getTodo(snapshot, 0)
    first.title = '被篡改的标题'
    first.done = true
    snapshot.push({ id: 't_999', title: '外部插入', done: true, createdAt: 0 })
    snapshot.reverse()

    const fresh = store.list()
    expect(fresh).toHaveLength(2)
    expect(fresh.map((todo) => todo.id)).toEqual(['t_1', 't_2'])
    expect(fresh.map((todo) => todo.title)).toEqual(['写周报', '修 bug'])
    expect(fresh.map((todo) => todo.done)).toEqual([false, false])
  })

  it('用例 6：complete(存在的 id) 返回 true，之后该条 done === true', () => {
    const store = createStore()
    const todo = store.add('写周报')
    store.add('修 bug')

    expect(store.complete(todo.id)).toBe(true)

    const completed = store.list().find((item) => item.id === todo.id)
    expect(completed).toBeDefined()
    expect(completed?.done).toBe(true)
    // 其它条目不受影响。
    expect(store.list().filter((item) => item.done)).toHaveLength(1)
  })

  it('用例 7：complete("不存在") 返回 false', () => {
    const store = createStore()
    store.add('写周报')

    expect(store.complete('t_404')).toBe(false)
    expect(store.complete('')).toBe(false)
    expect(store.list().map((item) => item.done)).toEqual([false])
  })

  it('用例 8：remove(存在的 id) 返回 true，之后 list() 少一条', () => {
    const store = createStore()
    const first = store.add('写周报')
    store.add('修 bug')
    store.add('开会')

    expect(store.remove(first.id)).toBe(true)

    const remaining = store.list()
    expect(remaining).toHaveLength(2)
    expect(remaining.map((todo) => todo.id)).toEqual(['t_2', 't_3'])
    expect(remaining.some((todo) => todo.id === first.id)).toBe(false)
  })

  it('用例 9：remove("不存在") 返回 false', () => {
    const store = createStore()
    store.add('写周报')

    expect(store.remove('t_404')).toBe(false)
    expect(store.remove('')).toBe(false)
    expect(store.list()).toHaveLength(1)
  })
})
