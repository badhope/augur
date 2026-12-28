import { describe, expect, it } from 'vitest'
import { renderArticleMarkdown } from '../app/utils/markdown'

describe('文章 Markdown 渲染（marked 安全渲染器）', () => {
  it('支持标题、段落、强调、列表、引用与换行', () => {
    const html = renderArticleMarkdown(
      ['## 第一节', '', '### 小节', '', '正文 **重点** 第一行', '第二行', '', '- 条目一', '- 条目二', '', '1. 第一步', '2. 第二步', '', '> 引文'].join('\n'),
    )
    expect(html).toContain('<h2>第一节</h2>')
    expect(html).toContain('<h3>小节</h3>')
    expect(html).toContain('<strong>重点</strong>')
    expect(html).toContain('<br>')
    expect(html).toContain('<ul>')
    expect(html).toContain('<li>条目一</li>')
    expect(html).toContain('<ol>')
    expect(html).toContain('<li>第一步</li>')
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<p>引文</p>')
  })

  it('转义原始 HTML，不执行文章内的脚本与标签', () => {
    const html = renderArticleMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(2)>\n\n正文 <b>不应成为标签</b>')
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;b&gt;不应成为标签&lt;/b&gt;')
  })

  it('拦截危险协议链接，保留站内与 http(s) 链接', () => {
    const html = renderArticleMarkdown(
      '[危险](javascript:alert(1)) [脚本](vbscript:foo) [数据](data:text/html,hi) [站内](/library) [外链](https://augur.badhope.top/about "关于") [邮件](mailto:a@b.com)',
    )
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('vbscript:')
    expect(html).not.toContain('data:text/html')
    expect(html).toContain('危险')
    expect(html).toContain('脚本')
    expect(html).toContain('<a href="/library">站内</a>')
    expect(html).toContain('<a href="https://augur.badhope.top/about" title="关于">外链</a>')
    expect(html).toContain('<a href="mailto:a@b.com">邮件</a>')
  })

  it('过滤危险图片地址并转义属性', () => {
    const html = renderArticleMarkdown('![说明](javascript:alert(1)) ![图](https://augur.badhope.top/logo.png "题")')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('说明')
    expect(html).toContain('<img src="https://augur.badhope.top/logo.png" alt="图" title="题">')
  })
})