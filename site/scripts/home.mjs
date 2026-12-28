import { escape } from './markdown.mjs'
import { createDrawing } from './svg.mjs'

const QUILT = 'quilt.uidx/quilt'
const TILE = 120

export const lessonCards = (t, track) =>
  `<ol class="lesson-cards">${track.lessons
    .map(
      (lesson) =>
        `<li><a href="${t.url(lesson.path)}">${lesson.art}<span><small>Lesson ${lesson.number}, ${lesson.minutes} min</small><strong>${escape(lesson.title)}</strong></span></a></li>`,
    )
    .join('')}</ol>`

/** Every example on its own color. The covers decide how much room each one gets. */
export async function gallery({ t, examples, picture }) {
  const items = await Promise.all(
    examples.map(async (item) => {
      const image = await picture(item.id, item.cover, `${item.title}, designed in uidx`)
      return `<article data-example="${item.id}"><a class="picture" href="${t.url(`examples/${item.id}/`)}" style="background:var(--art-${item.field})">${image}</a><h2><a href="${t.url(`examples/${item.id}/`)}">${escape(item.title)}</a></h2><p>${escape(item.summary)}</p><p class="actions"><a href="${t.play(item.id, item.cover)}">Open in the canvas</a></p></article>`
    }),
  )
  return `<div class="gallery">${items.join('')}</div>`
}

const variables = (colors) =>
  Object.entries(colors)
    .map(([name, color]) => `--${name}:${color}`)
    .join(';')

/** The festival on a canvas. `client/board.ts` makes it move and change color. */
function board(files) {
  const drawing = createDrawing(files)
  const piece = (x, y, scale, art) =>
    `<g data-piece transform="translate(${x} ${y}) scale(${scale})">${art}</g>`
  const food = ['Noodles', 'Skewer', 'Ice']
    .map((name, i) => piece(560 + i * 122, 360, 1.05, drawing.component(name, `board-${name}`)))
    .join('')
  return `<div class="board" data-board style="${variables(drawing.colors)}">
<svg viewBox="0 0 1240 660" role="img" aria-label="A festival poster, a ticket and three food icons on a canvas">
${piece(130, 34, 0.61, drawing.frame('poster.uidx/poster', 'board-poster'))}
${piece(560, 140, 0.6, drawing.frame('ticket.uidx/ticket', 'board-ticket'))}
${food}
<g data-selection></g>
</svg>
<form class="colors" data-colors><h2>Colors</h2><small>Pick a color, or drag a shape.</small>${Object.entries(
    drawing.colors,
  )
    .map(
      ([name, color]) =>
        `<label><input type="color" name="${name}" value="${color}"><span>${name}</span></label>`,
    )
    .join('')}<p><button type="button" data-season>Try another season</button></p></form>
</div>`
}

/** Six tiles and their forty copies. Every copy is a <use> of the tile, so one change shows in all. */
function quilt(files) {
  const drawing = createDrawing(files)
  const placed = drawing.placed(QUILT)
  const names = [...new Set(placed.map((tile) => tile.component))]
  const copies = placed
    .map(
      ({ component, x, y, turn }) =>
        `<use href="#tile-${component}" data-copy-of="${component}" transform="translate(${x} ${y})${turn ? ` rotate(${turn} ${TILE / 2} ${TILE / 2})` : ''}"/>`,
    )
    .join('')
  return `<section class="quilt" data-quilt style="${variables(drawing.colors)}">
<div class="quilt-text"><h2>Change one piece and every copy follows</h2><p>These six tiles are components. The quilt is forty copies of them. Click a tile to recolor it.</p>
<div class="tiles">${names
    .map(
      (name) =>
        `<button type="button" data-tile="${name}"><svg viewBox="0 0 ${TILE} ${TILE}" aria-hidden="true"><use href="#tile-${name}"/></svg><span>${name}</span></button>`,
    )
    .join('')}</div></div>
<svg class="quilt-picture" viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A quilt made from forty copies of the six tiles"><defs>${names
    .map((name) => `<g id="tile-${name}">${drawing.component(name, `tile-${name}`)}</g>`)
    .join('')}</defs>${copies}</svg>
</section>`
}

const handle = (x, y) =>
  `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="#fff" stroke="var(--art-cobalt)" stroke-width="2.5"/>`

/** What the canvas can do, each shown at work on a piece of a design. */
const tools = (t, { day }) => {
  const tool = (field, art, title, text) =>
    `<li><div class="tool" style="background:var(--art-${field})">${art}</div><h3>${title}</h3><p>${text}</p></li>`
  const svg = (inside) => `<svg viewBox="0 0 400 400" aria-hidden="true">${inside}</svg>`
  return `<ul class="tools">
${tool(
  'pine',
  svg(
    `<path d="M70 70C230 70 330 170 330 330C170 330 70 230 70 70Z" fill="var(--art-butter)"/><path d="M70 70C230 70 330 170 330 330C170 330 70 230 70 70Z" fill="none" stroke="var(--art-milk)" stroke-width="3"/><path d="M70 70H230M330 330V170" stroke="var(--art-milk)" stroke-width="2.5"/><circle cx="230" cy="70" r="8" fill="var(--art-milk)"/><circle cx="330" cy="170" r="8" fill="var(--art-milk)"/>${handle(70, 70)}${handle(330, 330)}`,
  ),
  'Draw any shape',
  'A pen, a pencil and basic shapes, for icons and illustrations.',
)}
${tool(
  'blush',
  svg(
    `<rect x="80" y="50" width="240" height="300" rx="24" fill="var(--art-milk)"/><rect x="104" y="74" width="192" height="116" rx="12" fill="var(--art-cobalt)"/><rect x="104" y="190" width="192" height="30" fill="var(--art-coral)"/><rect x="104" y="220" width="140" height="22" rx="11" fill="var(--art-night)"/><rect x="104" y="242" width="192" height="30" fill="var(--art-coral)"/><rect x="104" y="272" width="110" height="52" rx="26" fill="var(--art-pine)"/><g font-size="19" font-weight="600" fill="var(--art-night)" text-anchor="middle"><text x="200" y="212">24</text><text x="200" y="264">24</text></g>`,
  ),
  'Let the spacing take care of itself',
  'Auto layout keeps every gap even when the words change.',
)}
${tool(
  'butter',
  `<div class="names">${[
    ['cobalt', 'action'],
    ['coral', 'highlight'],
    ['pine', 'heading'],
    ['blush', 'surface'],
  ]
    .map(([color, name]) => `<span><i style="background:var(--art-${color})"></i>${name}</span>`)
    .join('')}</div>`,
  'Give colors a name',
  'Pick a color once, name it, and change it everywhere later.',
)}
${tool(
  'lilac',
  `<div class="states"><span>Save my spot</span><span>Save my spot</span><span>Spot saved</span></div>`,
  'Keep every state together',
  'Resting, pressed and done live in one component.',
)}
${tool(
  'sky',
  `<div class="day">${day}</div>`,
  'Switch from day to night',
  'One drawing holds a light and a dark set of colors.',
)}
${tool(
  'coral',
  `<div class="type"><span>Ag</span><span>أبجد</span></div>`,
  'Bring your own type',
  'Upload a font or add one from Google Fonts. Right-to-left works too.',
)}
</ul>
<p class="actions"><a href="${t.url('reference/shortcuts/')}">See the keyboard shortcuts</a></p>`
}

export async function homePage({ t, tracks, examples, picture }) {
  const of = (id) => examples.find((example) => example.id === id)
  const [designers] = tracks
  return `<section class="hero">
<h1>Design where your product lives</h1>
<p class="lede">uidx is a free, open source design canvas. Draw with frames, components and named colors, and keep the work in the same place as the product.</p>
<p class="actions"><a class="button primary" href="${t.play('night-market', 'poster.uidx')}">Try it in your browser</a><a class="button" href="${t.url('install/')}">Install uidx</a></p>
</section>
${board(of('night-market').files)}
<section class="band">
<header><h2>The tools you reach for every day</h2><p>If you've used Figma or Penpot, you already know where to look.</p></header>
${tools(t, { day: await picture('harbor', 'day-and-night.uidx', 'A departures board in light and dark colors') })}
</section>
${quilt(of('quilt').files)}
<section class="band">
<header><h2>A real canvas, not a mockup of one</h2><p>Layers on the left, properties on the right, your work in the middle. This is the bird guide, open in uidx. You can open it too, without an account.</p></header>
<a class="window" href="${t.play('roost', 'guide.uidx')}"><img src="${t.url('assets/canvas.webp')}" alt="The bird guide open on the uidx canvas, with its layers on the left and its properties on the right" width="1440" height="860" loading="lazy"></a>
<p class="actions"><a class="button primary" href="${t.play('roost', 'guide.uidx')}">Open the bird guide</a></p>
</section>
<section class="band">
<header><h2>Made in uidx</h2><p>Open any of these and pull it apart.</p></header>
${await gallery({ t, examples: examples.filter(({ id }) => id !== 'uidx-site' && id !== 'quilt'), picture })}
</section>
<section class="band">
<header><h2>Go from a leaf to a finished shop</h2><p>Seven short lessons for designers. You draw a plant, and by the end it's a product page. No code.</p></header>
${lessonCards(t, designers)}
</section>
<section class="band handoff">
<div><h2>Your developers open the same file</h2><p>There's no handoff document to write. The design sits in the project beside the code, so when you change a color, they see exactly what changed.</p><p class="actions"><a href="${t.url('developers/')}">Show this to a developer</a></p></div>
</section>`
}
