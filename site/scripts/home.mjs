import { escape } from './markdown.mjs'

/**
 * The two files at the top of the front page. Each line names the part of the
 * drawing it describes, so pointing at one side can light up the other.
 */
const TOKENS = [
  ['', '<Collection name="palette">'],
  ['leaf', '  <Variable name="leaf" type="COLOR" value={{ r: 0.247, g: 0.42, b: 0.29, a: 1 }} />'],
  ['', '</Collection>'],
  ['', '<Collection name="space">'],
  ['md', '  <Variable name="md" type="FLOAT" value={16} />'],
  ['', '</Collection>'],
]
const CARD = [
  ['card', '<Component name="ProductCard" itemSpacing="{space#md}">'],
  ['photo', '  <Frame name="photo" cornerRadius="{radius#soft}">'],
  ['plant', '    <Instance name="plant-1" component="Plant" />'],
  ['photo', '  </Frame>'],
  ['name', '  <Text name="name" characters="{name}" fontSize={18} />'],
  ['price', '  <Text name="price" characters="{price}" />'],
  ['button', '  <Instance name="button-1" component="Button" />'],
  ['card', '</Component>'],
]
const COLORS = [
  ['Leaf', '#3f6b4a'],
  ['Berry', '#8a3b4a'],
  ['Clay', '#a4532f'],
  ['Harbor', '#2f5d8a'],
]

const file = (md, name, lines) => {
  let index = 0
  const html = md
    .code(lines.map(([, text]) => text).join('\n'), 'uidx')
    .replace(/<button class="copy".*?<\/button>/, '')
    .replaceAll('<span class="line">', () => {
      const [part] = lines[index++]
      return `<span class="line"${part ? ` data-line="${part}"` : ''}>`
    })
  return `<div class="pair-file"><p>${name}</p>${html}</div>`
}

const plant = `<svg viewBox="0 0 160 160" data-part="plant" aria-hidden="true"><path fill="#7ba05b" transform="translate(37.21 25.88)" d="M42.79 74.12C42.79 74.12 16.79 71.12 6.79 48.12C-3.21 25.12 -3.21 -5.88 -3.21 -5.88C-3.21 -5.88 27.79 -2.88 37.79 21.12C47.79 45.12 42.79 74.12 42.79 74.12Z"/><ellipse class="leaf" cx="99" cy="55" rx="14" ry="35" transform="rotate(27.65 99 55)"/><rect x="55" y="101" width="50" height="44" rx="8" fill="#c8744f"/><rect x="49" y="92" width="62" height="13" rx="4" fill="#c8744f"/></svg>`

const pair = (
  md,
) => `<section class="pair" data-pair aria-label="One design, as a file and as a drawing">
<div class="pair-source">${file(md, 'tokens.uidx', TOKENS)}${file(md, 'card.uidx', CARD)}</div>
<div class="pair-canvas">
<div class="pair-stage"><div class="card" data-part="card"><div class="photo" data-part="photo">${plant}</div><span class="name" data-part="name">Rubber plant</span><span class="price" data-part="price">$24</span><span class="buy" data-part="button">Add to cart</span></div></div>
<form class="pair-controls">
<fieldset><legend>Change <code>leaf</code></legend>${COLORS.map(
  ([name, color], index) =>
    `<label><input type="radio" name="leaf" value="${color}"${index === 0 ? ' checked' : ''}><span class="swatch" style="background:${color}"></span><span class="hidden">${name}</span></label>`,
).join('')}</fieldset>
<fieldset><legend>Change <code>md</code></legend>${[8, 16, 28]
  .map(
    (size) =>
      `<label><input type="radio" name="md" value="${size}"${size === 16 ? ' checked' : ''}><span class="size">${size}</span></label>`,
  )
  .join('')}</fieldset>
</form>
</div>
</section>`

const DIFF = `   <Component
     name="ProductCard"
     layoutMode="VERTICAL"
-    itemSpacing="{space#md}"
+    itemSpacing="{space#lg}"
     cornerRadius="{radius#soft}"`

export async function homePage({ t, md, tracks, examples, picture }) {
  const [lead, ...others] = examples
  const example = async (item, file, className) =>
    `<article class="${className}"><a class="picture" href="${t.url(`examples/${item.id}/`)}">${await picture(item.id, file, `${item.title}, drawn by uidx`)}</a><h3><a href="${t.url(`examples/${item.id}/`)}">${escape(item.title)}</a></h3><p>${escape(item.summary)}</p></article>`

  return `<section class="hero">
<h1>Design in your repo.</h1>
<div class="hero-intro">
<p class="lede">uidx is a design canvas that saves to text files next to your code. Edit the drawing or edit the file, and the other follows.</p>
<div><div class="command"><code>npm install --save-dev @uidxkit/uidx</code><button type="button" class="copy" data-copy>Copy</button></div>
<p class="actions"><a class="button primary" href="${t.url('install/')}">Install uidx</a><a class="button" href="${t.play(examples[1].id, examples[1].cover)}">Try it in your browser</a></p></div>
</div>
</section>
${pair(md)}
<section class="band">
<header><h2>Open a real project</h2><p>These pictures were drawn by uidx from the files in its repository. Open one in the canvas and change it. It runs in your browser, with nothing to install.</p></header>
<div class="gallery">${await example(lead, 'day-and-night.uidx', 'lead')}${(await Promise.all(others.map((item) => example(item, item.cover, 'other')))).join('')}</div>
</section>
<section class="band">
<header><h2>Learn it step by step</h2><p>Two courses with pictures. Lessons take five to ten minutes, and each one starts from a project you can open.</p></header>
<div class="tracks">${tracks
    .map(
      (track) =>
        `<section class="track"><h3><a href="${t.url(track.lessons[0].path)}">${track.title}</a></h3><p>${track.summary}</p><ol class="lessons short">${track.lessons
          .map(
            (lesson) =>
              `<li><a href="${t.url(lesson.path)}"><strong>${escape(lesson.title)}</strong></a></li>`,
          )
          .join('')}</ol></section>`,
    )
    .join('')}</div>
</section>
<section class="band split">
<div><h2>Review design like code</h2><p>A change on the canvas edits only the lines it touches. Commit it, open a pull request, and anyone can see what moved.</p><p>Coding agents work on the same files. Ask one to change the card you've selected, and watch the canvas update.</p><p class="actions"><a href="${t.url('install/team/')}">Set up for a team</a><a href="${t.url('install/agents/')}">Connect a coding agent</a></p></div>
${md.code(DIFF, 'diff')}
</section>`
}
