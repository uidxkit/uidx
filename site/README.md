# The uidx website

Published at <https://uidxkit.github.io/uidx/> by
[`pages.yml`](../.github/workflows/pages.yml) on every push to `main` that
touches it. The repository's Pages source must be set to **GitHub Actions**.

```bash
pnpm install
pnpm build:cli                    # the site uses uidx to draw its examples
pnpm --filter @uidx/site build    # writes site/dist
pnpm --filter @uidx/site preview  # http://localhost:4321/uidx/
pnpm --filter @uidx/site test     # builds, then checks links and pictures
```

## Add a video to a lesson

Each lesson in `content/tutorials/` has an empty `youtube:` line at the top.
Put the video's ID there, the part after `watch?v=`:

```yaml
youtube: dQw4w9WgXcQ
```

The video then appears above the text.

## What is where

| Path | What it holds |
| --- | --- |
| `content/` | The guides, the reference and the tutorials, in Markdown |
| `assets/tutorials/` | The pictures in the lessons |
| `lessons/` | The project as it stands at the end of each lesson |
| `examples/` | The projects on the Examples page, each with an `example.json` |
| `src/play/server.ts` | Stands in for `uidx dev` so the canvas works on a static page |
| `src/client/`, `src/styles/` | The site's own scripts and styles |
| `scripts/` | The build |

The site's colors, spacing and corners come from
`examples/uidx-site/.uidx/tokens.uidx`. Change them there, on the canvas or in
the file, and rebuild.

To add an example, make a folder in `examples/` with a `.uidx/` project and an
`example.json` like the others, and add its name to `EXAMPLES` in
`scripts/build.mjs`. The build draws its pictures and packs its download.

`uidx render` doesn't load a project's own fonts yet, so the examples use Inter.

The dark and light screens on the front page are the Meridian example, drawn once
for each color in `BRANDS` in `scripts/home.mjs`. The pictures on the lesson
cards are in `scripts/covers.mjs`.

`assets/canvas/` holds screenshots of the canvas at double density. `hero.webp`
is 1760 by 868 pixels with Meridian's overview open at 100%. The close-ups are
720 by 480 pixels, cut from the right edge of a 1600 by 880 window. Take new ones
when the canvas changes.
