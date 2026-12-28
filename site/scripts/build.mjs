import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as bundle } from 'esbuild'
import { parse } from '@uidx/format'

import { projectFiles, zip } from '../src/zip.ts'
import { buildCanvas } from './canvas.mjs'
import { homePage } from './home.mjs'
import { createMarkdown, escape, splitFrontmatter } from './markdown.mjs'
import { renderPages } from './render.mjs'
import { createTemplates, logo } from './templates.mjs'
import { tokensCss } from './tokens.mjs'

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

const EXAMPLES = ['harbor', 'fern-shop', 'uidx-site']
const TRACKS = [
  {
    id: 'designers',
    title: 'For designers',
    summary:
      'Draw a plant, name its colors, and finish with a shop page. Everything happens on the canvas.',
    cover: 'designers/7/01.webp',
    alt: 'The finished plant shop page',
  },
  {
    id: 'developers',
    title: 'For developers',
    summary:
      'Go from an empty folder to tokens, a card and a button with states, using the canvas and the files.',
    cover: 'developers/6/04.webp',
    alt: 'The finished button in three states, on the canvas',
  },
]

const readPages = async (folder) => {
  const names = (await readdir(folder)).filter((name) => name.endsWith('.uidx')).sort()
  const pages = {}
  for (const name of names) {
    pages[name] = await readFile(join(folder, name), 'utf8')
    const errors = parse(pages[name]).diagnostics.filter((d) => d.severity === 'error')
    if (errors.length > 0) throw new Error(`${folder}/${name}: ${errors[0].message}`)
  }
  return pages
}

/** Width and height, from the first bytes of a PNG. */
const pngSize = async (file) => {
  const bytes = await readFile(file)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

export async function build({
  out = resolve(site, 'dist'),
  base = process.env.SITE_BASE ?? '/uidx/',
  origin = process.env.SITE_ORIGIN ?? 'https://uidxkit.github.io',
} = {}) {
  const { version } = JSON.parse(await readFile(resolve(site, '../packages/cli/package.json')))
  await rm(out, { recursive: true, force: true })
  await mkdir(join(out, 'assets'), { recursive: true })
  const write = async (path, contents) => {
    await mkdir(dirname(join(out, path)), { recursive: true })
    await writeFile(join(out, path), contents)
  }

  // Styles, scripts and fonts.
  const css = [
    await tokensCss(join(site, 'examples/uidx-site/.uidx/tokens.uidx')),
    await readFile(join(site, 'src/styles/site.css'), 'utf8'),
  ].join('\n')
  await write('assets/site.css', css)
  for (const [from, to] of [
    ['@fontsource-variable/onest/files/onest-latin-wght-normal.woff2', 'onest.woff2'],
    ['@fontsource/commit-mono/files/commit-mono-latin-400-normal.woff2', 'commit-mono.woff2'],
  ]) {
    await cp(require.resolve(from), join(out, 'assets', to))
  }
  const licenses = ['@fontsource-variable/onest/LICENSE', '@fontsource/commit-mono/LICENSE'].map(
    (file) => readFile(require.resolve(file), 'utf8'),
  )
  await write('assets/fonts.txt', (await Promise.all(licenses)).join('\n\n'))
  await bundle({
    entryPoints: { site: join(site, 'src/client/site.ts'), play: join(site, 'src/client/play.ts') },
    outdir: join(out, 'assets'),
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
  })
  await write(
    'icon.svg',
    logo
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replace('class="logo"', '')
      .replace('<rect ', '<rect fill="#171c27" ')
      .replace('fill="none"', 'fill="none" stroke="#f3f6fc"')
      .replace('<circle ', '<circle fill="#70a9ff" '),
  )
  await cp(join(site, 'assets/tutorials'), join(out, 'assets/tutorials'), { recursive: true })
  await write('.nojekyll', '')

  const md = await createMarkdown({ base })
  const t = createTemplates({
    base,
    origin,
    assets: { css: 'assets/site.css', js: 'assets/site.js', font: 'assets/onest.woff2' },
  })
  const paths = []
  const page = async (options) => {
    paths.push(options.path)
    await write(`${options.path}index.html`, t.layout(options))
  }

  // Projects: what the canvas opens and what the download holds.
  const projects = []
  const addProject = async (id, title, folder, entry) => {
    const files = await readPages(join(folder, '.uidx'))
    if (!files[entry]) throw new Error(`${id} has no page ${entry}`)
    projects.push({ id, title, entry })
    await write(`projects/${id}.json`, JSON.stringify({ id, title, entry, version, files }))
    await write(`projects/${id}.zip`, zip(projectFiles(id, version, files)))
    return files
  }

  // Examples.
  const examples = []
  for (const id of EXAMPLES) {
    const folder = join(site, 'examples', id)
    const meta = JSON.parse(await readFile(join(folder, 'example.json'), 'utf8'))
    const files = await addProject(id, meta.title, folder, meta.cover)
    examples.push({ id, folder, files, ...meta })
  }

  // Lessons.
  const tracks = []
  for (const track of TRACKS) {
    const folder = join(site, 'content/tutorials', track.id)
    const lessons = []
    for (const name of (await readdir(folder)).sort()) {
      const { data, body } = splitFrontmatter(await readFile(join(folder, name), 'utf8'))
      const number = Number(name[0])
      lessons.push({
        ...data,
        number,
        body,
        path: `tutorials/${track.id}/${basename(name, '.md')}/`,
        label: data.title,
      })
      const checkpoint = join(site, 'lessons', track.id, String(number))
      const pages = await readPages(join(checkpoint, '.uidx'))
      const entry = ['shop', 'card', 'button', 'plant', 'welcome']
        .map((stem) => `${stem}.uidx`)
        .find((file) => file in pages && (number > 1 || file === 'welcome.uidx'))
      await addProject(
        `${track.id}/${number}`,
        `${track.title}: after lesson ${number}`,
        checkpoint,
        entry,
      )
    }
    tracks.push({ ...track, lessons })
  }

  // The canvas and every picture, side by side: neither waits for the other.
  await Promise.all([
    buildCanvas(site, join(out, 'canvas')),
    ...examples.map((example, index) =>
      renderPages(
        site,
        example.folder,
        [
          ...Object.keys(example.pages)
            .filter((file) => !file.startsWith('tokens'))
            .map((file) => ({ file, to: `${example.id}/${basename(file, '.uidx')}.png` })),
          ...(example.id === 'uidx-site'
            ? [{ file: 'social.uidx', to: 'social.png', address: 'social' }]
            : []),
        ],
        join(out, 'pictures'),
        4460 + index * 10,
      ),
    ),
  ])
  const picture = async (id, file, alt, extra = '') => {
    const path = `pictures/${id}/${basename(file, '.uidx')}.png`
    const { width, height } = await pngSize(join(out, path))
    return `<img src="${t.url(path)}" alt="${escape(alt)}" width="${width / 2}" height="${height / 2}" ${extra || 'loading="lazy"'}>`
  }

  // Front page.
  await page({
    path: '',
    title: 'Design in your repo',
    description:
      'uidx is a design canvas that saves to text files next to your code. Install it, follow a tutorial, or try real projects in your browser.',
    className: 'front',
    body: await homePage({ t, md, tracks, examples, picture }),
  })

  // Install and reference.
  for (const [section, title, order] of [
    ['install', 'Install', ['index', 'agents', 'team', 'troubleshooting']],
    ['reference', 'Reference', ['index', 'commands', 'shortcuts']],
  ]) {
    const entries = []
    for (const name of order) {
      const source = await readFile(join(site, 'content', section, `${name}.md`), 'utf8')
      const { data, body } = splitFrontmatter(source)
      entries.push({
        ...data,
        body,
        label: data.nav,
        path: name === 'index' ? `${section}/` : `${section}/${name}/`,
      })
    }
    const groups = [{ label: title, items: entries }]
    for (const [index, entry] of entries.entries()) {
      await page({
        path: entry.path,
        title: entry.title,
        description: entry.summary,
        body: t.docs({
          groups,
          path: entry.path,
          label: `${title} pages`,
          article: `<h1>${escape(entry.title)}</h1><p class="lede">${escape(entry.summary)}</p>${md.render(entry.body)}${t.pager(entries[index - 1], entries[index + 1])}`,
        }),
      })
    }
  }

  // Tutorials.
  const groups = tracks.map((track) => ({ label: track.title, items: track.lessons }))
  await page({
    path: 'tutorials/',
    title: 'Tutorials',
    description: 'Two step-by-step courses with pictures: one for designers, one for developers.',
    body: `<div class="wide"><header class="page-head"><h1>Tutorials</h1><p class="lede">Each lesson takes five to ten minutes, with a picture for every step that needs one. You can follow the designer lessons right here in your browser, without installing anything.</p></header><div class="tracks">${tracks
      .map(
        (track) =>
          `<section class="track"><h2 id="${track.id}">${track.title}</h2><p>${track.summary}</p><a class="shot" href="${t.url(track.lessons[0].path)}"><img src="${t.url(`assets/tutorials/${track.cover}`)}" alt="${track.alt}" width="1456" height="726"></a><ol class="lessons">${track.lessons
            .map(
              (lesson) =>
                `<li><a href="${t.url(lesson.path)}"><strong>${escape(lesson.title)}</strong><span>${escape(lesson.summary)}</span></a></li>`,
            )
            .join('')}</ol></section>`,
      )
      .join('')}</div></div>`,
  })
  for (const track of tracks) {
    for (const [index, lesson] of track.lessons.entries()) {
      const start = track.id === 'designers' ? Math.max(1, index) : index
      const actions = [
        start > 0
          ? `<a class="button primary" href="${t.play(`${track.id}/${start}`)}">Open the starting point</a>`
          : '',
        `<a class="button" href="${t.play(`${track.id}/${lesson.number}`)}">See it finished</a>`,
        start > 0
          ? `<a href="${t.url(`projects/${track.id}/${start}.zip`)}" download="${track.id}-lesson-${lesson.number}-start.zip">Download the starting point</a>`
          : '',
      ].join('')
      if (lesson.youtube && !/^[\w-]{11}$/.test(lesson.youtube)) {
        throw new Error(`${lesson.title}: "${lesson.youtube}" is not a YouTube video ID.`)
      }
      const video = lesson.youtube
        ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${lesson.youtube}" title="${escape(lesson.title)}, the video" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>`
        : ''
      const practice = lesson.practice
        ? `<section class="practice"><h2 id="try-it-yourself">Try it yourself</h2><ul>${lesson.practice
            .split('|')
            .map((item) => `<li>${escape(item.trim())}</li>`)
            .join('')}</ul></section>`
        : ''
      await page({
        path: lesson.path,
        title: lesson.title,
        description: lesson.summary,
        className: 'lesson',
        body: t.docs({
          groups,
          path: lesson.path,
          label: `${track.title}: lesson ${lesson.number} of ${track.lessons.length}`,
          article: `<p class="where">${track.title}, lesson ${lesson.number} of ${track.lessons.length}. About ${lesson.minutes} minutes.</p><h1>${escape(lesson.title)}</h1><p class="lede">${escape(lesson.summary)}</p><p class="actions">${actions}</p>${video}${md.render(lesson.body)}${practice}${t.pager(track.lessons[index - 1], track.lessons[index + 1])}`,
        }),
      })
    }
  }

  // Examples.
  await page({
    path: 'examples/',
    title: 'Examples',
    description: 'Real uidx projects you can open in your browser, take apart and download.',
    body: `<div class="wide"><header class="page-head"><h1>Examples</h1><p class="lede">Real projects, drawn by uidx from the files you can read on each page. Open one in the canvas and change something. It runs in your browser, and nothing you do is saved.</p></header><div class="example-list">${(
      await Promise.all(
        examples.map(
          async (example) =>
            `<section><a class="picture" href="${t.url(`examples/${example.id}/`)}">${await picture(example.id, example.cover, `${example.title}, drawn by uidx`)}</a><div><h2>${escape(example.title)}</h2><p>${escape(example.summary)}</p><p class="actions"><a class="button primary" href="${t.play(example.id, example.cover)}">Open in the canvas</a><a href="${t.url(`examples/${example.id}/`)}">See how it's made</a></p></div></section>`,
        ),
      )
    ).join('')}</div></div>`,
  })
  for (const example of examples) {
    const [first, ...rest] = Object.entries(example.pages)
    const part = async ([file, about], lead) => {
      const name = basename(file, '.uidx')
      const drawn = file.startsWith('tokens')
        ? ''
        : `<div class="picture">${await picture(example.id, file, `The ${name} page, drawn by uidx`, lead ? 'fetchpriority="high"' : '')}</div>`
      const source = example.files[file].trimEnd()
      return `<section class="part"><h2 id="${name}">${name}</h2><p>${md.inline(about)}</p>${drawn}<details><summary>Read ${file} <span>${source.split('\n').length} lines</span></summary>${md.code(source, 'uidx')}</details><p><a href="${t.play(example.id, file)}">Open this page in the canvas</a></p></section>`
    }
    await page({
      path: `examples/${example.id}/`,
      title: example.title,
      description: example.summary,
      body: `<div class="wide example"><header class="page-head"><h1>${escape(example.title)}</h1><p class="lede">${escape(example.summary)}</p><p class="actions"><a class="button primary" href="${t.play(example.id, example.cover)}">Open in the canvas</a><a class="button" href="${t.url(`projects/${example.id}.zip`)}" download>Download the project</a><a href="${t.repo}/tree/main/site/examples/${example.id}">See it on GitHub</a></p></header><div class="about">${example.about.map((text) => `<p>${md.inline(text)}</p>`).join('')}<p><strong>Try this.</strong> ${md.inline(example.try)}</p></div>${await part(first, true)}${(await Promise.all(rest.map((entry) => part(entry)))).join('')}</div>`,
    })
  }

  // The canvas in the page.
  await page({
    path: 'play/',
    title: 'Try it in your browser',
    description: 'Open a real uidx project in the canvas, without installing anything.',
    className: 'play',
    bare: true,
    scripts: ['assets/play.js'],
    body: `<div class="play-bar"><a class="home" href="${base}">${logo}</a><label><span>Project</span><select data-project>${projects
      .map((p) => `<option value="${p.id}">${escape(p.title)}</option>`)
      .join(
        '',
      )}</select></label><span class="play-note">Nothing you change here is saved.</span><button type="button" data-file-toggle aria-pressed="true">Show the file</button><button type="button" data-reset>Start over</button><button type="button" data-download>Download</button></div><div class="play-area"><section class="play-file" aria-label="The file"><header><span data-file-name>Loading…</span><span data-file-state role="status"></span></header><div class="play-editor"><div class="play-marks" aria-hidden="true" data-marks></div><textarea data-source spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="Source of the open page"></textarea></div></section><iframe data-canvas title="The uidx canvas"></iframe></div><div class="play-small"><h1>The canvas needs a wider screen</h1><p>It's a full editor with panels on both sides, so open this page on a computer. The examples have pictures and source you can read here.</p><p><a class="button primary" href="${t.url('examples/')}">See the examples</a></p></div>`,
  })

  await write(
    '404.html',
    t.layout({
      path: '404.html',
      title: 'Page not found',
      description: 'This page does not exist.',
      body: `<div class="wide"><header class="page-head"><h1>There's no page here</h1><p class="lede">The address may have changed, or the link has a typo.</p><p class="actions"><a class="button primary" href="${base}">Go to the front page</a><a href="${t.url('tutorials/')}">See the tutorials</a></p></header></div>`,
    }),
  )
  await write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .filter((path) => path !== 'play/')
      .map((path) => `  <url><loc>${origin}${t.url(path)}</loc></url>`)
      .join('\n')}\n</urlset>\n`,
  )
  return { out, base, paths }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { out, paths } = await build()
  console.log(`${paths.length} pages in ${out}`)
}
