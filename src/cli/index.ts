import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { createStore } from '../core/store.js'
import { renderList } from './format.js'
import { readTodos, writeTodos } from './storage.js'
import type { TodoStore } from '../core/types.js'

export const DEFAULT_FILE = '.todos.json'

export const USAGE = `用法：
  add <标题>       添加待办
  list [--json]    列出待办
  done <id>...     标记完成（可多个）
  rm <id>...       删除（可多个）
  --file <路径>    指定存储文件（默认 ${DEFAULT_FILE}）
  exit             退出`

const MUTATING = new Set(['add', 'done', 'rm'])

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
      if (rest.length === 0) {
        log(USAGE)
        return 2
      }
      for (const id of rest) {
        log(store.complete(id) ? `done: ${id}` : `not found: ${id}`)
      }
      return 0
    }
    case 'rm': {
      if (rest.length === 0) {
        log(USAGE)
        return 2
      }
      for (const id of rest) {
        log(store.remove(id) ? `removed: ${id}` : `not found: ${id}`)
      }
      return 0
    }
    default: {
      log(USAGE)
      return 2
    }
  }
}

/** 从参数里取出 `--file <路径>` / `--file=<路径>`，其余参数原样返回。 */
export function splitFile(args: string[], fallback: string = DEFAULT_FILE): { args: string[]; file: string } {
  const rest: string[] = []
  let file = fallback

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === undefined) {
      continue
    }

    if (arg === '--file') {
      const value = args[index + 1]
      if (value === undefined || value === '') {
        throw new Error('MISSING_FILE_ARG')
      }
      file = value
      index += 1
      continue
    }

    if (arg.startsWith('--file=')) {
      const value = arg.slice('--file='.length)
      if (value === '') {
        throw new Error('MISSING_FILE_ARG')
      }
      file = value
      continue
    }

    rest.push(arg)
  }

  return { args: rest, file }
}

/**
 * 带持久化执行一条命令：读文件 → 执行 → 变更类命令写回。
 * 返回退出码，与 `run` 一致。
 */
export function execute(args: string[], log: (line: string) => void, defaultFile: string = DEFAULT_FILE): number {
  let parsed: { args: string[]; file: string }
  try {
    parsed = splitFile(args, defaultFile)
  } catch (error) {
    log(`error: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }

  let store: TodoStore
  try {
    store = createStore(readTodos(parsed.file))
  } catch (error) {
    log(`error: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }

  const code = run(parsed.args, store, log)
  const command = parsed.args[0] ?? ''

  if (code === 0 && MUTATING.has(command)) {
    try {
      writeTodos(parsed.file, store.list())
    } catch (error) {
      log(`error: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
  }

  return code
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (isMain) {
  const argv = process.argv.slice(2)

  if (argv.length > 0) {
    // 带参数运行：执行一次后退出，适合脚本里用。
    process.exitCode = execute(argv, (line) => console.log(line))
  } else {
    let file = DEFAULT_FILE
    try {
      file = splitFile(argv).file
    } catch {
      file = DEFAULT_FILE
    }

    const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' })

    rl.prompt()
    rl.on('line', (line) => {
      const trimmed = line.trim()
      if (trimmed === 'exit' || trimmed === 'quit') {
        rl.close()
        return
      }
      if (trimmed.length > 0) {
        execute(trimmed.split(/\s+/), (output) => console.log(output), file)
      }
      rl.prompt()
    })
  }
}
