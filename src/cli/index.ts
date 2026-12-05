import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { createStore } from '../core/store.js'
import { renderList } from './format.js'
import type { TodoStore } from '../core/types.js'

export const USAGE = `用法：
  add <标题>   添加待办
  list         列出待办
  done <id>    标记完成
  rm <id>      删除
  exit         退出`

/**
 * 执行一条命令。返回进程退出码：0 成功，1 业务错误，2 用法错误。
 * store 与 log 由调用方注入，便于测试。
 */
export function run(args: string[], store: TodoStore, log: (line: string) => void): number {
  const [command, ...rest] = args

  switch (command) {
    case 'add': {
      const title = rest.join(' ').trim()
      try {
        const todo = store.add(title)
        log(`added: ${todo.id}`)
        return 0
      } catch (error) {
        log(`error: ${error instanceof Error ? error.message : String(error)}`)
        return 1
      }
    }
    case 'list': {
      // --json 出现在任意位置都生效；其它未知参数忽略。不带 --json 时保持文本输出。
      log(renderList(store.list(), rest.includes('--json') ? { json: true } : {}))
      return 0
    }
    case 'done': {
      log(store.complete(rest[0] ?? '') ? 'done' : 'not found')
      return 0
    }
    case 'rm': {
      log(store.remove(rest[0] ?? '') ? 'removed' : 'not found')
      return 0
    }
    default: {
      log(USAGE)
      return 2
    }
  }
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (isMain) {
  const store = createStore()
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' })

  rl.prompt()
  rl.on('line', (line) => {
    const trimmed = line.trim()
    if (trimmed === 'exit' || trimmed === 'quit') {
      rl.close()
      return
    }
    if (trimmed.length > 0) {
      run(trimmed.split(/\s+/), store, (output) => console.log(output))
    }
    rl.prompt()
  })
}
