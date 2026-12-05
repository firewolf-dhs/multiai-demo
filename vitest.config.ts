import { defineConfig } from 'vitest/config'

// 线程池不依赖子进程管道，在受限环境（如 DSH 沙箱）里也能跑。
export default defineConfig({
  test: {
    pool: 'threads',
    include: ['tests/**/*.test.ts'],
  },
})
