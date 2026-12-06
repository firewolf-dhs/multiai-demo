import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { execute } from '../../src/cli/index.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-export-'))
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

function seeded(): { storeFile: string; csvFile: string; directory: string } {
  const directory = tempDir()
  const storeFile = join(directory, 'todos.json')
  execute(['add', 'b 任务', '--file', storeFile], () => {})
  execute(['add', 'a 任务', '--file', storeFile], () => {})
  execute(['done', 't_1', '--file', storeFile], () => {})
  return { directory, storeFile, csvFile: join(directory, 'out.csv') }
}

describe('T11 导出过滤与排序', () => {
  test('--filter done 只导出已完成', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--filter', 'done', '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['exported: 1'])

    const csv = readFileSync(csvFile, 'utf8').trimEnd().split('\n')
    expect(csv).toHaveLength(2)
    expect(csv[0]).toBe('id,title,done,createdAt')
    expect(csv[1]).toContain('b 任务')
  })

  test('--sort title 按标题排序导出', () => {
    const { storeFile, csvFile } = seeded()

    expect(execute(['export', csvFile, '--sort', 'title', '--file', storeFile], () => {})).toBe(0)

    const rows = readFileSync(csvFile, 'utf8').trimEnd().split('\n').slice(1)
    expect(rows[0]).toContain('a 任务')
    expect(rows[1]).toContain('b 任务')
  })

  test('非法过滤参数报错且不生成文件', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--filter', 'all', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_FILTER'])
    expect(existsSync(csvFile)).toBe(false)
  })

  test('非法排序参数报错且不生成文件', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--sort', 'size', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_SORT'])
    expect(existsSync(csvFile)).toBe(false)
  })
})


describe('T17 export --limit', () => {
  test('--limit 2 only exports first 2 items', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--limit', '2', '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['exported: 2'])

    const csv = readFileSync(csvFile, 'utf8').trimEnd().split('\n')
    expect(csv).toHaveLength(3) // header + 2 rows
    expect(csv[0]).toBe('id,title,done,createdAt')
  })

  test('--limit 0 reports INVALID_LIMIT and does not create file', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--limit', '0', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_LIMIT'])
    expect(existsSync(csvFile)).toBe(false)
  })

  test('--limit negative reports INVALID_LIMIT and does not create file', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--limit', '-1', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_LIMIT'])
    expect(existsSync(csvFile)).toBe(false)
  })

  test('--limit abc reports INVALID_LIMIT and does not create file', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--limit', 'abc', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_LIMIT'])
    expect(existsSync(csvFile)).toBe(false)
  })

  test('--limit missing value reports INVALID_LIMIT and does not create file', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--filter', 'done', '--limit', '--file', storeFile], lines.log)).toBe(2)
    expect(lines.lines).toEqual(['error: INVALID_LIMIT'])
    expect(existsSync(csvFile)).toBe(false)
  })

  test('--limit combined with --filter', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--filter', 'done', '--limit', '1', '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['exported: 1'])

    const csv = readFileSync(csvFile, 'utf8').trimEnd().split('\n')
    expect(csv).toHaveLength(2) // header + 1 row
    expect(csv[1]).toContain('b 任务')
  })

  test('--limit combined with --sort', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--sort', 'title', '--limit', '1', '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['exported: 1'])

    const csv = readFileSync(csvFile, 'utf8').trimEnd().split('\n')
    expect(csv).toHaveLength(2)
    expect(csv[1]).toContain('a 任务')
  })

  test('without --limit behavior unchanged', () => {
    const { storeFile, csvFile } = seeded()

    const lines = collect()
    expect(execute(['export', csvFile, '--file', storeFile], lines.log)).toBe(0)
    expect(lines.lines).toEqual(['exported: 2'])

    const csv = readFileSync(csvFile, 'utf8').trimEnd().split('\n')
    expect(csv).toHaveLength(3) // header + 2 rows
  })
})
