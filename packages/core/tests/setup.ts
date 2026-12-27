/**
 * 测试环境初始化。
 *
 * 为什么需要：`data/corpus` 采用"宿主注入读取器"的设计（浏览器走 fetch，
 * Node 服务端走文件系统）。测试既不是浏览器也没有宿主入口，不注入的话
 * 所有检索都会失败 —— 这会让测试环境的行为和生产环境不一致。
 *
 * 这里读取仓库里的 apps/web/public/corpus 文件。
 */
import { setCorpusReader } from '@/data/corpus'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const publicDir = resolve(process.cwd(), '../../apps/web/public')

setCorpusReader(async (rel: string) => {
  const roots = [publicDir, join(process.cwd(), 'public'), join(process.cwd(), 'apps/web/public')]
  for (const root of roots) {
    try {
      return await readFile(join(root, rel), 'utf8')
    } catch {
      /* 换下一个根目录 */
    }
  }
  return null
})
