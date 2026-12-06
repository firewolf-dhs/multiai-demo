import { existsSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { createStore } from '../core/store.js'
import { renderList } from './format.js'
import { parseCsv, toCsv } from './csv.js'
import { mergeTodos, readTodos, writeTodos } from './storage.js'
import type { Todo, TodoStore } from '../core/types.js'

export const DEFAULT_FILE = '.todos.json'

export const USAGE = `用法：
  add <标题>       添加待办
  list [--json] [--filter done|todo] [--sort title] [--limit <n>]
  search <关键字>  按标题搜索（不区分大小写，可加 --filter done|todo、--json、--limit <n>）
  done <id>...     标记完成（可多个）
  rm <id>...       删除（可多个）
  export <文件>    导出 CSV（可加 --filter/--sort/--limit）
  import <文件>    从 CSV 导入（替换当前列表）
  import <文件> --append  追加到当前列表
  --file <路径>    指定存储文件（默认 ${DEFAULT_FILE}）
  --list <名字>    使用 .todos/<名字>.json（多列表）
  lists            列出所有命名列表
  rename-list <旧> <新>  重命名列表
  delete-list <名字>     删除列表
  exit             退出`

const MUTATING = new Set(['add', 'done', 'rm'])

/** 读取 `--name value` 或 `--name=value` 的值。 */
function optionValue(args: string[], name: string): string | undefined {
  const equals = args.find((arg) => arg.startsWith(`${name}=`))
  if (equals !== undefined) {
    return equals.slice(name.length + 1)
  }
  const index = args.indexOf(name)
  if (index === -1) {
    return undefined
  }
  return args[index + 1]
}

/** 某个选项是否出现过（无论后面有没有值）。 */
function hasOption(args: string[], name: string): boolean {
  return args.some((arg) => arg === name || arg.startsWith(`${name}=`))
}

/** 按 `--filter` / `--sort` 选出一批待办；参数非法时返回错误码。 */
function selectTodos(
  store: TodoStore,
  args: string[],
): { todos: Todo[] } | { error: 'INVALID_FILTER' | 'INVALID_SORT' } {
  const filter = optionValue(args, '--filter')
  if (hasOption(args, '--filter') && filter === undefined) {
    return { error: 'INVALID_FILTER' }
  }

  let todos = store.list()

  if (filter === 'done') {
    todos = todos.filter((todo) => todo.done)
  } else if (filter === 'todo') {
    todos = todos.filter((todo) => !todo.done)
  } else if (filter !== undefined) {
    return { error: 'INVALID_FILTER' }
  }

  const rawSort = optionValue(args, '--sort')
  if (hasOption(args, '--sort') && rawSort === undefined) {
    return { error: 'INVALID_SORT' }
  }

  const sort = rawSort ?? 'created'
  if (sort === 'title') {
    todos = [...todos].sort((a, b) => a.title.localeCompare(b.title, 'zh'))
  } else if (sort !== 'created') {
    return { error: 'INVALID_SORT' }
  }

  return { todos }
}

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
      const selected = selectTodos(store, rest)
      if ('error' in selected) {
        log(`error: ${selected.error}`)
        return 2
      }

      let todos = selected.todos
      const rawLimit = optionValue(rest, '--limit')
      if (hasOption(rest, '--limit')) {
        if (rawLimit === undefined || !/^\d+$/.test(rawLimit) || Number(rawLimit) <= 0) {
          log('error: INVALID_LIMIT')
          return 2
        }
        todos = todos.slice(0, Number(rawLimit))
      }

      // --json 出现在任意位置都生效；不带 --json 时保持文本输出。
      log(renderList(todos, rest.includes('--json') ? { json: true } : {}))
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
    case 'search': {
      const filter = optionValue(rest, '--filter')
      if (hasOption(rest, '--filter') && filter === undefined) {
        log('error: INVALID_FILTER')
        return 2
      }

      // 关键字：跳过选项本身和 --filter 的值
      const keywordParts: string[] = []
      for (let index = 0; index < rest.length; index += 1) {
        const arg = rest[index]
        if (arg === undefined) {
          continue
        }
        if (arg === '--filter' || arg === '--limit') {
          index += 1
          continue
        }
        if (arg.startsWith('--')) {
          continue
        }
        keywordParts.push(arg)
      }

      const keyword = keywordParts.join(' ').trim()
      if (keyword === '') {
        log(USAGE)
        return 2
      }

      const needle = keyword.toLowerCase()
      let matched = store.list().filter((todo) => todo.title.toLowerCase().includes(needle))

      if (filter === 'done') {
        matched = matched.filter((todo) => todo.done)
      } else if (filter === 'todo') {
        matched = matched.filter((todo) => !todo.done)
      } else if (filter !== undefined) {
        log('error: INVALID_FILTER')
        return 2
      }

      const rawLimit = optionValue(rest, '--limit')
      if (hasOption(rest, '--limit')) {
        if (rawLimit === undefined || !/^\d+$/.test(rawLimit) || Number(rawLimit) <= 0) {
          log('error: INVALID_LIMIT')
          return 2
        }
        matched = matched.slice(0, Number(rawLimit))
      }

      log(renderList(matched, rest.includes('--json') ? { json: true } : {}))
      return 0
    }
    case 'export': {
      const target = rest[0]
      if (target === undefined) {
        log(USAGE)
        return 2
      }

      const selected = selectTodos(store, rest)
      if ('error' in selected) {
        log(`error: ${selected.error}`)
        return 2
      }

      const rawLimit = optionValue(rest, '--limit')
      if (hasOption(rest, '--limit')) {
        if (rawLimit === undefined || !/^\d+$/.test(rawLimit) || Number(rawLimit) <= 0) {
          log('error: INVALID_LIMIT')
          return 2
        }
        selected.todos = selected.todos.slice(0, Number(rawLimit))
      }

      try {
        writeFileSync(target, toCsv(selected.todos), 'utf8')
        log(`exported: ${selected.todos.length}`)
        return 0
      } catch (error) {
        log(`error: ${error instanceof Error ? error.message : String(error)}`)
        return 1
      }
    }
    default: {
      log(USAGE)
      return 2
    }
  }
}

const LIST_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

/** 从参数里取出 `--file <路径>` / `--list <名字>`，其余参数原样返回。 */
export function splitFile(args: string[], fallback: string = DEFAULT_FILE): { args: string[]; file: string } {
  const rest: string[] = []
  let file = fallback
  let explicitFile = false
  let list: string | undefined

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
      explicitFile = true
      index += 1
      continue
    }

    if (arg.startsWith('--file=')) {
      const value = arg.slice('--file='.length)
      if (value === '') {
        throw new Error('MISSING_FILE_ARG')
      }
      file = value
      explicitFile = true
      continue
    }

    if (arg === '--list') {
      const value = args[index + 1]
      if (value === undefined || value === '') {
        throw new Error('MISSING_LIST_ARG')
      }
      list = value
      index += 1
      continue
    }

    if (arg.startsWith('--list=')) {
      const value = arg.slice('--list='.length)
      if (value === '') {
        throw new Error('MISSING_LIST_ARG')
      }
      list = value
      continue
    }

    rest.push(arg)
  }

  if (list !== undefined) {
    if (explicitFile) {
      throw new Error('LIST_AND_FILE_CONFLICT')
    }
    if (!LIST_PATTERN.test(list)) {
      throw new Error('INVALID_LIST')
    }
    file = join(dirname(fallback), '.todos', `${list}.json`)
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

  if (parsed.args[0] === 'import') {
    const source = parsed.args[1]
    if (source === undefined) {
      log(USAGE)
      return 2
    }
    const append = parsed.args.includes('--append')
    try {
      const incoming = parseCsv(readFileSync(source, 'utf8'))
      const todos = append ? mergeTodos(readTodos(parsed.file), incoming) : incoming
      writeTodos(parsed.file, todos)
      log(append ? `imported: ${incoming.length} (total: ${todos.length})` : `imported: ${incoming.length}`)
      return 0
    } catch (error) {
      log(`error: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
  }

  const listsDirectory = join(dirname(parsed.file), '.todos')
  const requested = parsed.args[0]

  if (requested === 'lists') {
    try {
      const names = readdirSync(listsDirectory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map((entry) => entry.name.slice(0, -'.json'.length))
        .sort()
      log(names.length === 0 ? '(none)' : names.join('\n'))
      return 0
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        log('(none)')
        return 0
      }
      log(`error: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
  }

  if (requested === 'rename-list') {
    const from = parsed.args[1]
    const to = parsed.args[2]
    if (from === undefined || to === undefined) {
      log(USAGE)
      return 2
    }
    if (!LIST_PATTERN.test(from) || !LIST_PATTERN.test(to)) {
      log('error: INVALID_LIST')
      return 1
    }

    const fromFile = join(listsDirectory, `${from}.json`)
    const toFile = join(listsDirectory, `${to}.json`)
    if (!existsSync(fromFile)) {
      log('error: LIST_NOT_FOUND')
      return 1
    }
    if (existsSync(toFile)) {
      log('error: LIST_EXISTS')
      return 1
    }

    try {
      renameSync(fromFile, toFile)
      log(`renamed: ${from} -> ${to}`)
      return 0
    } catch (error) {
      log(`error: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
  }

  if (requested === 'delete-list') {
    const name = parsed.args[1]
    if (name === undefined) {
      log(USAGE)
      return 2
    }
    if (!LIST_PATTERN.test(name)) {
      log('error: INVALID_LIST')
      return 1
    }

    try {
      unlinkSync(join(listsDirectory, `${name}.json`))
      log(`deleted: ${name}`)
      return 0
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        log('error: LIST_NOT_FOUND')
        return 1
      }
      log(`error: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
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
