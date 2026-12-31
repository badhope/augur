import { describe, expect, it } from 'vitest'
import { escapeSearchHtml, escapeSearchRegExp, highlightSearchSnippet } from '../app/utils/searchHighlight'

describe('全站速查：典籍摘录高亮', () => {
  it('转义摘录与关键词中的 HTML，防止片段注入', () => {
    expect(escapeSearchHtml('<script>alert("x")</script> & \'')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;')
    const html = highlightSearchSnippet('<b>用神</b> 与 用神', '用神')
    expect(html).toBe('&lt;b&gt;<mark>用神</mark>&lt;/b&gt; 与 <mark>用神</mark>')
    expect(highlightSearchSnippet('a < b', '<')).toBe('a <mark>&lt;</mark> b')
  })

  it('不区分大小写高亮，并安全处理正则特殊字符', () => {
    const html = highlightSearchSnippet('DeepSeek V4.1 flash / deepseek v4.1', 'V4.1')
    expect(html.match(/<mark>/g)?.length).toBe(2)
    expect(html).toContain('<mark>V4.1</mark>')
    const special = highlightSearchSnippet('a+b (c) [d] 用神', 'a+b')
    expect(special).toContain('<mark>a+b</mark>')
    expect(escapeSearchRegExp('[a-z]+(x).*')).toBe('\\[a\\x2dz\\]\\+\\(x\\)\\.\\*')
  })

  it('空关键词返回纯转义文本', () => {
    expect(highlightSearchSnippet('<用神>', '   ')).toBe('&lt;用神&gt;')
  })

  it('关键词命中 HTML 实体名时不破坏转义（amp / quot / lt）', () => {
    expect(highlightSearchSnippet('A & B < C', 'amp')).toBe('A &amp; B &lt; C')
    expect(highlightSearchSnippet('A & B < C', '&')).toBe('A <mark>&amp;</mark> B &lt; C')
    expect(highlightSearchSnippet('say "hi" & lt', 'quot')).toBe('say &quot;hi&quot; &amp; lt')
    expect(highlightSearchSnippet('A &amp; B', 'amp')).toBe('A &amp;<mark>amp</mark>; B')
  })
})
