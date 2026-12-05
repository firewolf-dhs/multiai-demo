import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { parseCsv, toCsv } from '../../src/cli/csv.js'
import { execute } from '../../src/cli/index.js'
import type { Todo } from '../../src/core/types.js'

const directories: string[] = []

function tempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), 'multiai-csv-'))
  directories.push(directory)
  return directory
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

const sample: Todo[] = [
  { id: 't_1', title: '普通标题', done: false, createdAt: 1 },
  { id: 't_2', title: '带,逗号', done: true, createdAt: 2 },
  { id: 't_3', title: '带"引号"', done: false, createdAt: 3 },
  { id: 't_4', title: '带\n换行', done: true, createdAt: 4 },
]

describe('T08 CSV 编解码', () => {
  test('导出带表头，特殊字符按 RFC 4180 转义', () => {
    const csv = toCsv(sample)
    const lines = csv.trimEnd().split('\n')
    expect(lines[0]).toBe('id,title,done,createdAt')
    expect(csv).toContain('t_2,"带,逗号",true,2')
    expect(csv).toContain('t_3,"带""引号""",false,3')
    expect(csv).toContain('t_4,"带\n换行",true,4')
  })

  test('导出后再解析，内容完全一致', () => {
    expect(parseCsv(toCsv(sample))).toEqual(sample)
  })

  test('空列表导出后解析回空数组', () => {
    expect(parseCsv(toCsv([]))).toEqual([])
  })

  test('表头不对时抛 INVALID_CSV', () => {
    expect(() => parseCsv('id,title\nt_1,写周报')).toThrow('INVALID_CSV')
    expect(() => parseCsv('')).toThrow('INVALID_CSV')
  })

  test('列数不对、done 非布尔、createdAt 非数字、id 重复都抛错', () => {
    expect(() => parseCsv('id,title,done,createdAt\nt_1,写周报,true')).toThrow('INVALID_CSV')
    expect(() => parseCsv('id,title,done,createdAt\nt_1,写周报,yes,1')).toThrow('INVALID_CSV')
    expect(() => parseCsv('id,title,done,createdAt\nt_1,写周报,true,abc')).toThrow('INVALID_CSV')
    expect(() =>
      parseCsv('id,title,done,createdAt\nt_1,a,true,1\nt_1,b,false,2'),
    ).toThrow('INVALID_CSV')
  })
})

describe('T08 CLI 导入导出', () => {
  test('export 写出 CSV，不改变待办', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'out.csv')

    execute(['add', '写周报', '--file', storeFile], () => {})
    execute(['add', '修bug', '--file', storeFile], () => {})

    const lines: string[] = []
    expect(execute(['export', csvFile, '--file', storeFile], (line) => lines.push(line))).toBe(0)
    expect(lines).toEqual(['exported: 2'])
    expect(existsSync(csvFile)).toBe(true)

    const csv = readFileSync(csvFile, 'utf8')
    expect(csv.trimEnd().split('\n')).toHaveLength(3)

    const listed: string[] = []
    execute(['list', '--file', storeFile], (line) => listed.push(line))
    expect(listed).toEqual(['[ ] 1. 写周报\n[ ] 2. 修bug'])
  })

  test('export 缺文件参数时打印用法并返回 2', () => {
    const directory = tempDir()
    const lines: string[] = []
    expect(execute(['export', '--file', join(directory, 'x.json')], (line) => lines.push(line))).toBe(2)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('export <文件>')
  })

  test('import 用 CSV 替换目标列表并写回', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'in.csv')

    execute(['add', '旧数据', '--file', storeFile], () => {})
    writeFileSync(csvFile, toCsv(sample), 'utf8')

    const lines: string[] = []
    expect(execute(['import', csvFile, '--file', storeFile], (line) => lines.push(line))).toBe(0)
    expect(lines).toEqual(['imported: 4'])

    const listed: string[] = []
    execute(['list', '--json', '--file', storeFile], (line) => listed.push(line))
    expect(JSON.parse(listed.join('\n'))).toEqual(sample)
  })

  test('import 文件损坏时报错，不覆盖原列表', () => {
    const directory = tempDir()
    const storeFile = join(directory, 'todos.json')
    const csvFile = join(directory, 'bad.csv')

    execute(['add', '旧数据', '--file', storeFile], () => {})
    writeFileSync(csvFile, 'wrong,header\n1,2', 'utf8')

    const lines: string[] = []
    expect(execute(['import', csvFile, '--file', storeFile], (line) => lines.push(line))).toBe(1)
    expect(lines[0]).toContain('INVALID_CSV')

    const listed: string[] = []
    execute(['list', '--file', storeFile], (line) => listed.push(line))
    expect(listed).toEqual(['[ ] 1. 旧数据'])
  })
})
