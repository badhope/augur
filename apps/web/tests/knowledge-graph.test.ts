import { describe, expect, it } from 'vitest'
import { KNOWLEDGE_ENTRIES } from '@augur/shared'
import { buildKnowledgeGraph } from '../server/utils/knowledge-graph'

describe('玄学知识图谱数据', () => {
  it('节点与连线全部来自真实底座，没有悬空边与孤立节点', async () => {
    const graph = await buildKnowledgeGraph()
    const nodeIds = new Set(graph.nodes.map((node) => node.id))
    expect(nodeIds.size).toBe(graph.nodes.length)
    expect(graph.stats.concepts).toBe(KNOWLEDGE_ENTRIES.length)
    expect(graph.stats.books).toBe(12)
    expect(graph.stats.masters).toBe(6)
    expect(graph.stats.articles).toBe(7)
    expect(graph.stats.nodes).toBe(graph.stats.concepts + graph.stats.books + graph.stats.masters + graph.stats.articles)
    expect(graph.stats.edges).toBe(graph.edges.length)

    const edgeIds = new Set(graph.edges.map((edge) => edge.id))
    expect(edgeIds.size).toBe(graph.edges.length)
    const degree = new Map<string, number>()
    for (const edge of graph.edges) {
      expect(nodeIds.has(edge.source)).toBe(true)
      expect(nodeIds.has(edge.target)).toBe(true)
      expect(edge.source).not.toBe(edge.target)
      degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1)
      degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1)
    }
    expect(degree.size).toBe(graph.nodes.length)
    for (const node of graph.nodes) expect(degree.get(node.id) ?? 0).toBeGreaterThan(0)
  })

  it('保留关键关系：引证、相关、师承与导读', async () => {
    const graph = await buildKnowledgeGraph()
    const has = (source: string, target: string, kind: string) =>
      graph.edges.some((edge) => edge.source === source && edge.target === target && edge.kind === kind)

    expect(has('concept:wuxing-shengke', 'book:sanming-tonghui', 'quotes')).toBe(true)
    expect(has('master:ziping', 'concept:yongshen', 'master-concept')).toBe(true)
    expect(has('master:meihua', 'book:meihua-yishu', 'master-book')).toBe(true)
    expect(has('article:library-reading-guide', 'book:jiaoshi-yilin', 'article-book')).toBe(true)
    expect(has('master:qimen', 'concept:qimen-sanqi', 'master-concept')).toBe(true)
    expect(has('master:liuren', 'concept:liuren-sike', 'master-concept')).toBe(true)
    expect(has('master:xiangfa', 'book:shenxiang-tieguandao', 'master-book')).toBe(true)
    expect(has('concept:guanxing-buguanxiang', 'article:three-systems-boundaries', 'article-concept')).toBe(true)
    expect(has('concept:meihua-dongyao', 'concept:meihua-tiyong', 'related')).toBe(true)
    expect(has('concept:meihua-tiyong', 'concept:meihua-dongyao', 'related')).toBe(false)
    expect(has('article:library-reading-guide', 'concept:wuxing-shengke', 'article-concept')).toBe(true)
  })
})
