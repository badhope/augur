import { getManifest } from '@augur/core'
import {
  KNOWLEDGE_CATEGORIES,
  KNOWLEDGE_ENTRIES,
  type GraphEdgeKind,
  type GraphNodeKind,
  type KnowledgeGraphEdge,
  type KnowledgeGraphNode,
  type KnowledgeGraphPayload,
} from '@augur/shared'
import { SEED_ARTICLES } from './articles'
import { installCorpusReader } from './corpus'

const MASTERS = [
  {
    id: 'ziping',
    name: '沈砚舟',
    glyph: '命',
    school: '子平八字',
    title: '以四柱看结构，不以一句话定命',
    summary: '以日主、月令、十神、旺衰与大运流年读盘面结构，先看事实，再谈选择。',
    concepts: ['wuxing-shengke', 'shishen', 'yueling', 'yongshen'],
    books: ['ditiansui', 'sanming-tonghui'],
  },
  {
    id: 'meihua',
    name: '梅叟',
    glyph: '卦',
    school: '梅花易数',
    title: '以一时一念观变化',
    summary: '以本卦、互卦、变卦、动爻与体用关系看当下之势与转折，不报绝对吉凶。',
    concepts: ['wuxing-shengke', 'meihua-tiyong', 'meihua-dongyao', 'meihua-xinyi'],
    books: ['meihua-yishu', 'jingshi-yizhuan'],
  },
  {
    id: 'ziwei',
    name: '观星女史',
    glyph: '星',
    school: '紫微斗数',
    title: '十二宫位只谈主题，不替人下判词',
    summary: '以十二宫、主辅星、四化与大限看阶段主题与能量流向，不做吉凶判决。',
    concepts: ['ziwei-sihua', 'ziwei-xingyao'],
    books: ['ziwei-doushu'],
  },
  {
    id: 'qimen',
    name: '云台先生',
    glyph: '奇',
    school: '奇门遁甲',
    title: '先看局势，再谈行动窗口',
    summary: '以时家转盘拆补法排九宫、八门九星八神、值符值使与旬空驿马，只陈述格局结构，不判吉凶。',
    concepts: ['qimen-sanqi', 'wuxing-shengke', 'yongshen'],
    books: ['qimen-yuanling'],
  },
  {
    id: 'liuren',
    name: '课中郎',
    glyph: '壬',
    school: '大六壬',
    title: '四课三传必须能逐步复核',
    summary: '以月将加时立天地盘、四课与三传，先看上下神关系再看发用过程，不把课体当绝对判词。',
    concepts: ['liuren-sike', 'wuxing-shengke'],
    books: ['liuren-zhinan'],
  },
  {
    id: 'xiangfa',
    name: '铁关客',
    glyph: '相',
    school: '相法与现代观察',
    title: '只读文字自述，不做脸部识别',
    summary: '把文字自述拆成时间限定、现实约束、已有资源、已做动作、关系主体与信息缺口，不接图像、不判外貌与健康。',
    concepts: ['guanxing-buguanxiang', 'yili-tiandan'],
    books: ['shenxiang-tieguandao', 'xufu-xiangfa'],
  },
] as const

/** 文章与词条的主题关联：由文章内容人工校对，保证每篇文章都能从图谱走进具体概念 */
const ARTICLE_CONCEPTS: Record<string, string[]> = {
  'three-systems-boundaries': ['wuxing-shengke', 'shishen', 'meihua-tiyong', 'ziwei-sihua'],
  'how-to-ask-a-good-question': ['yongshen', 'meihua-xinyi'],
  'read-bazi-from-structure': ['wuxing-shengke', 'shishen', 'yueling', 'yongshen'],
  'meihua-tiyong-and-change': ['meihua-tiyong', 'meihua-dongyao', 'meihua-xinyi'],
  'library-reading-guide': ['wuxing-shengke'],
  'why-ledger-matters': ['yongshen'],
  'what-divination-cannot-answer': ['yongshen', 'ziwei-xingyao'],
}

/** 从站内词条、古籍、六师、文章生成只读关系图谱；所有连线都来自真实底座数据 */
export async function buildKnowledgeGraph(): Promise<KnowledgeGraphPayload> {
  installCorpusReader()
  const manifest = await getManifest()
  const bookTitle = new Map(manifest.books.map((book) => [book.id, book.title]))
  const bookChapterTitle = new Map<string, string>()
  for (const book of manifest.books) {
    for (const file of book.files) {
      for (const chapter of file.chapters) bookChapterTitle.set(`${book.id}:${chapter.id}`, chapter.title)
    }
  }
  const categoryMeta = new Map(KNOWLEDGE_CATEGORIES.map((category) => [category.id, category]))
  const nodes: KnowledgeGraphNode[] = []
  const edges: KnowledgeGraphEdge[] = []
  const edgeKeys = new Set<string>()
  const connected = new Set<string>()

  function addEdge(source: string, target: string, kind: GraphEdgeKind, label: string) {
    if (source === target) return
    const id = `${kind}:${source}->${target}`
    if (edgeKeys.has(id)) return
    edgeKeys.add(id)
    edges.push({ id, source, target, kind, label })
    connected.add(source)
    connected.add(target)
  }

  const conceptIds = new Set<string>()
  for (const entry of KNOWLEDGE_ENTRIES) {
    const id = `concept:${entry.slug}`
    conceptIds.add(id)
    const category = categoryMeta.get(entry.category)
    nodes.push({
      id,
      kind: 'concept' satisfies GraphNodeKind,
      label: entry.title,
      sublabel: category?.label ?? '词条',
      glyph: category?.glyph ?? '知',
      category: entry.category,
      categoryLabel: category?.label,
      summary: entry.oneLine,
      to: `/knowledge/${entry.slug}`,
      aliases: entry.aliases,
      keyPoints: entry.keyPoints,
      misread: entry.misread,
      searchTerms: entry.searchTerms,
      quotes: entry.quotes.map((quote) => ({
        bookId: quote.bookId,
        bookTitle: bookTitle.get(quote.bookId) ?? quote.bookId,
        chapterId: quote.chapterId,
        chapterTitle: bookChapterTitle.get(`${quote.bookId}:${quote.chapterId}`) ?? quote.chapterId,
        text: quote.text,
        highlight: quote.highlight,
      })),
      meta: { quotes: entry.quotes.length, related: entry.related.length },
    })
  }

  for (const entry of KNOWLEDGE_ENTRIES) {
    const source = `concept:${entry.slug}`
    for (const relatedSlug of entry.related) {
      const target = `concept:${relatedSlug}`
      if (!conceptIds.has(target)) continue
      const [a, b] = [source, target].sort()
      addEdge(a!, b!, 'related', '相关')
    }
    for (const quote of entry.quotes) {
      addEdge(source, `book:${quote.bookId}`, 'quotes', '引证')
    }
    for (const articleSlug of entry.articleSlugs) {
      addEdge(source, `article:${articleSlug}`, 'article-concept', '延伸')
    }
  }

  for (const book of manifest.books) {
    const firstChapter = book.files[0]?.chapters[0]?.id ?? ''
    nodes.push({
      id: `book:${book.id}`,
      kind: 'book',
      label: book.title,
      sublabel: `${book.author || '佚名'} · ${book.dynasty}`,
      glyph: '典',
      summary: `${book.author || '佚名'} · ${book.dynasty} · ${book.chapters} 章 · ${book.chars.toLocaleString('zh-CN')} 字`,
      to: firstChapter ? `/library/${book.id}/${firstChapter}` : '/library',
      meta: { chapters: book.chapters, chars: book.chars, dynasty: book.dynasty, author: book.author || '佚名' },
    })
  }

  for (const master of MASTERS) {
    nodes.push({
      id: `master:${master.id}`,
      kind: 'master',
      label: master.name,
      sublabel: master.school,
      glyph: master.glyph,
      summary: `${master.title}。${master.summary}`,
      to: '/masters',
      meta: { title: master.title, school: master.school },
    })
    for (const slug of master.concepts) addEdge(`master:${master.id}`, `concept:${slug}`, 'master-concept', '主理')
    for (const bookId of master.books) addEdge(`master:${master.id}`, `book:${bookId}`, 'master-book', '宗法')
  }

  for (const article of SEED_ARTICLES) {
    nodes.push({
      id: `article:${article.slug}`,
      kind: 'article',
      label: article.title,
      sublabel: `${article.category} · ${article.readMinutes} 分钟`,
      glyph: '文',
      summary: article.summary,
      to: `/articles/${article.slug}`,
      meta: { category: article.category, readMinutes: article.readMinutes },
    })
  }

  // 尚未被引用的典籍统一挂到「典籍怎么读」导读文章，保证图谱没有孤立节点
  const guideSlug = 'library-reading-guide'
  for (const [articleSlug, conceptSlugs] of Object.entries(ARTICLE_CONCEPTS)) {
    for (const conceptSlug of conceptSlugs) addEdge(`article:${articleSlug}`, `concept:${conceptSlug}`, 'article-concept', '延伸')
  }

  for (const book of manifest.books) {
    if (!connected.has(`book:${book.id}`)) addEdge(`article:${guideSlug}`, `book:${book.id}`, 'article-book', '导读')
  }

  const stats = {
    nodes: nodes.length,
    edges: edges.length,
    concepts: KNOWLEDGE_ENTRIES.length,
    books: manifest.books.length,
    masters: MASTERS.length,
    articles: SEED_ARTICLES.length,
  }
  return { nodes, edges, stats }
}
