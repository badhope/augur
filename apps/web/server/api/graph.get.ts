import { apiOk } from '../utils/response'
import { buildKnowledgeGraph } from '../utils/knowledge-graph'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'public, max-age=600, stale-while-revalidate=3600')
  return apiOk(await buildKnowledgeGraph())
})
