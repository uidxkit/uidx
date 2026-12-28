import { Marked } from 'marked'
import { createCssVariablesTheme, createHighlighter } from 'shiki'

const LANGUAGES = { uidx: 'mdx', sh: 'shellscript', text: 'text', diff: 'diff' }

export const escape = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

export const slug = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>|&[a-z]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** `key: value` lines between two `---`. Nothing here needs more than that. */
export function splitFrontmatter(source) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source)
  if (!match) throw new Error('A page needs a header with at least a title.')
  const data = {}
  for (const line of match[1].split('\n')) {
    const cut = line.indexOf(':')
    data[line.slice(0, cut).trim()] = line.slice(cut + 1).trim()
  }
  return { data, body: source.slice(match[0].length) }
}

export async function createMarkdown({ base }) {
  const highlighter = await createHighlighter({
    themes: [createCssVariablesTheme({ name: 'site', variablePrefix: '--code-' })],
    langs: ['mdx', 'shellscript', 'json', 'yaml', 'toml', 'diff'],
  })
  const link = (href) => (href.startsWith('/') ? base + href.slice(1) : href)

  const code = (text, lang = 'text') => {
    const html = highlighter.codeToHtml(text.trimEnd(), {
      lang: LANGUAGES[lang] ?? lang,
      theme: 'site',
    })
    const copy =
      lang === 'text' || lang === 'diff'
        ? ''
        : '<button class="copy" type="button" data-copy>Copy</button>'
    return `<div class="code" data-lang="${escape(lang)}">${html}${copy}</div>`
  }

  const marked = new Marked({
    gfm: true,
    renderer: {
      code: ({ text, lang }) => code(text, lang),
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens)
        return `<h${depth} id="${slug(html)}">${html}</h${depth}>\n`
      },
      link({ href, tokens }) {
        return `<a href="${escape(link(href))}">${this.parser.parseInline(tokens)}</a>`
      },
      image: ({ href, text }) =>
        `<a class="shot" href="${escape(link(href))}"><img src="${escape(link(href))}" alt="${escape(text)}" width="1456" height="726" loading="lazy" decoding="async"></a>`,
      table(token) {
        const row = (cells, tag) =>
          `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`
        return `<div class="table"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows
          .map((cells) => row(cells, 'td'))
          .join('')}</tbody></table></div>`
      },
    },
  })

  /**
   * `::: tabs` with one `== Label` per choice. Without JavaScript every choice
   * is shown under its label.
   */
  const render = (source) =>
    source
      .split(/^(::: tabs\n[\s\S]*?\n:::)$/m)
      .map((part) => {
        if (!part.startsWith('::: tabs\n')) return marked.parse(part)
        const choices = part.slice('::: tabs\n'.length, -':::'.length).split(/^== /m).slice(1)
        return `<div class="tabs" data-tabs>${choices
          .map((choice) => {
            const end = choice.indexOf('\n')
            const label = choice.slice(0, end).trim()
            return `<section data-label="${escape(label)}"><h3>${escape(label)}</h3>${marked.parse(choice.slice(end + 1))}</section>`
          })
          .join('')}</div>`
      })
      .join('')

  return { render, inline: (text) => marked.parseInline(text), code }
}
