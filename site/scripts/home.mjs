import { escape } from './markdown.mjs'

export const lessonCards = (t, track) =>
  `<ol class="lesson-cards">${track.lessons
    .map(
      (lesson) =>
        `<li><a href="${t.url(lesson.path)}">${lesson.art}<span><small>Lesson ${lesson.number}, ${lesson.minutes} min</small><strong>${escape(lesson.title)}</strong></span></a></li>`,
    )
    .join('')}</ol>`

export async function gallery({ t, examples, picture }) {
  const items = await Promise.all(
    examples.map(async (item) => {
      const image = await picture(item.id, item.cover, `${item.title}, designed in uidx`)
      return `<article><a class="picture" href="${t.url(`examples/${item.id}/`)}" tabindex="-1">${image}</a><div><h2><a href="${t.url(`examples/${item.id}/`)}">${escape(item.title)}</a></h2><p>${escape(item.summary)}</p><p class="actions"><a href="${t.play(item.id, item.cover)}">Open in the canvas</a></p></div></article>`
    }),
  )
  return `<div class="gallery">${items.join('')}</div>`
}

/** Close-ups of the real canvas. `assets/canvas/` holds the screenshots. */
const TOOLS = [
  [
    'names',
    'Name every color once',
    'Give a color a job, such as text or accent, with one value for dark and one for light. Change it in one place later.',
    'The tokens page, with a list of named colors and their dark and light values',
  ],
  [
    'layout',
    'Spacing that looks after itself',
    'Auto layout keeps the gaps and the padding when the words change or a card is added.',
    'Three cards selected on the canvas, with their gap and direction in the panel',
  ],
  [
    'variants',
    'Keep every state together',
    'One component holds all its versions, and each copy picks the one it needs.',
    'A button component with three variants',
  ],
  [
    'pen',
    'Draw with real vectors',
    'Shapes, a pencil, and a pen whose points you can edit.',
    'An arc in a floor plan with its three points showing',
  ],
  [
    'type',
    'Set type with care',
    'Size, line height and tracking, with your own fonts or any from Google Fonts.',
    'A large word selected, with its typography settings in the panel',
  ],
]
const tools = (t) =>
  `<ul class="tools">${TOOLS.map(
    ([name, title, text, alt]) =>
      `<li><div><h3>${title}</h3><p>${text}</p></div><img src="${t.url(`assets/canvas/${name}.webp`)}" alt="${alt}" width="720" height="480" loading="lazy"></li>`,
  ).join('')}</ul>`

/** The same screen in both modes and three brand colors. The build draws all six. */
export const BRANDS = [
  { id: 'green', name: 'Green', dark: '#3fbf8f', light: '#0d7a56' },
  { id: 'blue', name: 'Blue', dark: '#7aa7ff', light: '#1f57c9' },
  { id: 'copper', name: 'Copper', dark: '#e8926a', light: '#a34a1f' },
]
const compare = (t) => {
  const image = (mode, alt) =>
    `<img data-mode="${mode}" src="${t.url(`pictures/modes/green-${mode}.png`)}" alt="${alt}" width="1257" height="860" loading="lazy" draggable="false">`
  return `<div class="compare" data-compare>
<div class="compare-picture">${image('dark', 'The finance dashboard in dark colors')}${image('light', 'The same dashboard in light colors')}<span class="compare-line" aria-hidden="true"></span><input type="range" min="0" max="100" value="58" aria-label="How much of the screen is dark"></div>
<form><fieldset><legend>Change <code>brand</code></legend>${BRANDS.map(
    ({ id, name, dark }, index) =>
      `<label><input type="radio" name="brand" value="${id}"${index === 0 ? ' checked' : ''}><span class="swatch" style="background:${dark}"></span>${name}</label>`,
  ).join('')}</fieldset><p>Drag across the picture to compare dark and light.</p></form>
</div>`
}

const DIFF = `   <Variable
     name="brand"
     type="COLOR"
-    value={{ r: 0.247, g: 0.749, b: 0.561, a: 1 }}
+    value={{ r: 0.478, g: 0.655, b: 1, a: 1 }}
   />`

export async function homePage({ t, md, tracks, examples, picture }) {
  const [designers] = tracks
  return `<section class="hero">
<h1>Design where your product lives</h1>
<p class="lede">uidx is a free, open source design canvas. Draw with frames, components and named colors, and keep the work in the same place as the product.</p>
<p class="actions"><a class="button primary" href="${t.play('meridian', 'overview.uidx')}">Try it in your browser</a><a class="button" href="${t.url('install/')}">Install uidx</a></p>
</section>
<section class="stage"><a class="window" href="${t.play('meridian', 'overview.uidx')}"><img src="${t.url('assets/canvas/hero.webp')}" alt="A finance dashboard open on the uidx canvas, with its layers on the left and its properties on the right" width="1760" height="868" fetchpriority="high"></a></section>
<section class="band">
<header><h2>The tools you reach for every day</h2><p>If you've used Figma or Penpot, you already know where to look.</p></header>
${tools(t)}
<p class="actions"><a href="${t.url('reference/shortcuts/')}">See the keyboard shortcuts</a></p>
</section>
<section class="band">
<header><h2>Draw it once, in dark and in light</h2><p>This is one design. Its colors have names, and each name has two values, so nobody draws the second version.</p></header>
${compare(t)}
</section>
<section class="band">
<header><h2>Made in uidx</h2><p>Open any of these in your browser and take it apart.</p></header>
${await gallery({ t, examples: examples.filter(({ id }) => id !== 'uidx-site'), picture })}
</section>
<section class="band">
<header><h2>Learn it by making something</h2><p>Seven short lessons for designers. You draw a plant, and by the end it's a product page. No code.</p></header>
${lessonCards(t, designers)}
</section>
<section class="band split">
<div><h2>Your developers open the same file</h2><p>There's no handoff document to write. The design sits in the project beside the code, so when you change a color, they see exactly what changed.</p><p class="actions"><a href="${t.url('developers/')}">Show this to a developer</a></p></div>
${md.code(DIFF, 'diff')}
</section>`
}
