/** 玄学知识图谱：词条 / 典籍 / 六师 / 文章之间的关系网络（只读数据契约） */

export type GraphNodeKind = 'concept' | 'book' | 'master' | 'article'

export interface GraphQuote {
  bookId: string
  bookTitle: string
  chapterId: string
  chapterTitle: string
  text: string
  highlight: string
}

export interface KnowledgeGraphNode {
  id: string
  kind: GraphNodeKind
  label: string
  sublabel: string
  glyph: string
  category?: string
  categoryLabel?: string
  summary: string
  to: string
  aliases?: string[]
  keyPoints?: string[]
  misread?: string
  searchTerms?: string[]
  quotes?: GraphQuote[]
  meta?: Record<string, string | number>
}

export type GraphEdgeKind = 'related' | 'quotes' | 'master-concept' | 'master-book' | 'article-concept' | 'article-book'

export interface KnowledgeGraphEdge {
  id: string
  source: string
  target: string
  kind: GraphEdgeKind
  label: string
}

export interface KnowledgeGraphPayload {
  nodes: KnowledgeGraphNode[]
  edges: KnowledgeGraphEdge[]
  stats: {
    nodes: number
    edges: number
    concepts: number
    books: number
    masters: number
    articles: number
  }
}
