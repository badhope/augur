import { getChapter, getManifest } from '@augur/core'
import { installCorpusReader } from './corpus'

/**
 * 章节正文归一为可偏移定位的规范文本：
 * 统一换行、按空行/换行切段并 trim，段落以单个 \n 连接。
 * 前端阅读页的 paragraphs 与此保持同一规则，保证 startOffset/endOffset 一致。
 */
export function normalizeChapterTextForOffsets(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

/** 读取某章规范文本；书目或章节不存在时返回 null */
export async function loadChapterCanonicalText(bookId: string, chapterId: string): Promise<string | null> {
  installCorpusReader()
  const manifest = await getManifest()
  const book = manifest.books.find((item) => item.id === bookId)
  if (!book) return null
  const exists = book.files.some((file) => file.chapters.some((chapter) => chapter.id === chapterId))
  if (!exists) return null
  const result = await getChapter(book, chapterId)
  if (!result) return null
  return normalizeChapterTextForOffsets(result.chapter.text)
}
