import { escape } from './markdown.mjs'

const REPO = 'https://github.com/uidxkit/uidx'

export const logo = `<svg class="logo" viewBox="0 0 144 80" role="img" aria-label="uidx"><rect width="144" height="80" rx="20"/><g transform="translate(24 16) scale(2)" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v7a3.5 3.5 0 0 0 7 0V8M16 8v10M28 3v15h-3.5a5 5 0 0 1 0-10H28M35 8l9 10M44 8l-9 10"/><circle cx="16" cy="3.5" r="1.3" stroke="none"/></g></svg>`

const SECTIONS = [
  ['Learn', 'tutorials/'],
  ['Examples', 'examples/'],
  ['For developers', 'developers/'],
  ['Install', 'install/'],
]

export function createTemplates({ base, origin, assets }) {
  const url = (path) => base + path

  const layout = ({ title, description, path, body, className = '', scripts = [], bare }) => {
    const current = (section) => (path.startsWith(section) ? ' aria-current="true"' : '')
    const full = path === '' ? 'uidx: design where your product lives' : `${title} | uidx`
    const navigation = SECTIONS.map(
      ([label, section]) => `<a href="${url(section)}"${current(section)}>${label}</a>`,
    ).join('')
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(full)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${origin}${url(path)}">
<meta property="og:title" content="${escape(full)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${origin}${url(path)}">
<meta property="og:image" content="${origin}${url('pictures/social.png')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${url('icon.svg')}" type="image/svg+xml">
<link rel="preload" href="${url(assets.font)}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${url(assets.css)}">
<script>try{const t=localStorage.getItem('uidx-theme');if(t)document.documentElement.dataset.theme=t}catch{}</script>
<script type="module" src="${url(assets.js)}"></script>
${scripts.map((src) => `<script type="module" src="${url(src)}"></script>`).join('\n')}
</head>
<body class="${className}">
${
  bare
    ? body
    : `<a class="skip" href="#content">Skip to content</a>
<header class="site-header">
<a class="home" href="${base}">${logo}</a>
<nav class="site-nav" aria-label="Main">${navigation}</nav>
<div class="site-tools"><a href="${REPO}">GitHub</a><button type="button" class="theme" data-theme-toggle hidden><span data-theme-label>Dark</span></button></div>
</header>
<main id="content">
${body}
</main>
<footer class="site-footer">
<nav aria-label="More"><div><h2>Learn</h2><a href="${url('tutorials/')}#designers">Lessons for designers</a><a href="${url('tutorials/')}#developers">Lessons for developers</a><a href="${url('reference/shortcuts/')}">Keyboard shortcuts</a></div><div><h2>Use</h2><a href="${url('play/')}">Try it in your browser</a><a href="${url('install/')}">Install</a><a href="${url('install/first-time/')}">New to the terminal</a><a href="${url('install/troubleshooting/')}">Troubleshooting</a></div><div><h2>Build</h2><a href="${url('developers/')}">For developers</a><a href="${url('install/agents/')}">Coding agents</a><a href="${url('reference/')}">The .uidx file</a><a href="${url('reference/commands/')}">Commands</a></div></nav>
<p>uidx is open source under the <a href="${REPO}/blob/main/LICENSE">MIT license</a>. It's an early release, and the file format can change before 1.0.</p>
<p><a href="${REPO}/blob/main/CHANGELOG.md">Changelog</a><a href="${REPO}/issues">Report a problem</a><a href="${REPO}/blob/main/CONTRIBUTING.md">Contribute</a></p>
</footer>`
}
</body>
</html>
`
  }

  const sidebar = (groups, path) =>
    `<nav class="sidebar" aria-label="In this section">${groups
      .map(
        ({ label, items }) =>
          `<div><h2>${escape(label)}</h2><ol>${items
            .map(
              (item) =>
                `<li><a href="${url(item.path)}"${item.path === path ? ' aria-current="page"' : ''}>${escape(item.label)}</a></li>`,
            )
            .join('')}</ol></div>`,
      )
      .join('')}</nav>`

  /** On a phone the sidebar becomes one closed line above the page. */
  const docs = ({ groups, path, article, label, head = '' }) =>
    `${head}<div class="docs"><details class="sidebar-small"><summary>${escape(label)}</summary>${sidebar(groups, path)}</details>${sidebar(groups, path).replace('class="sidebar"', 'class="sidebar sidebar-wide"')}<article class="prose">${article}</article></div>`

  const pager = (previous, next) =>
    `<nav class="pager" aria-label="Previous and next">${
      previous
        ? `<a rel="prev" href="${url(previous.path)}"><span>Previous</span>${escape(previous.label)}</a>`
        : '<span></span>'
    }${next ? `<a rel="next" href="${url(next.path)}"><span>Next</span>${escape(next.label)}</a>` : ''}</nav>`

  const play = (project, page) =>
    url(
      `play/?project=${encodeURIComponent(project)}${page ? `&page=${encodeURIComponent(page)}` : ''}`,
    )

  return { url, layout, docs, pager, play, repo: REPO }
}
