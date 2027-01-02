# Changelog

User-visible changes are recorded here. Versions follow semantic versioning;
pre-1.0 releases may change the design format or public APIs. Release notes must
describe migrations when an existing document or integration is affected.

## Unreleased

## 0.1.22 — 2027-01-02

- Adding a token asks whether it is a color or a number, so a new collection can
  hold colors too. Before, every token in a new collection was a number. A
  collection that holds texts or booleans offers those as well.
- Adding a token clears a search or type filter that would hide it, and scrolls
  to the new token.
- Two tokens or collections added quickly after each other both get a name of
  their own. Before, the second one could be refused.
- Two windows that make their first change at the same moment no longer take each
  other's change for their own.

## 0.1.21 — 2027-01-02

- Renaming a token or a component to a name that is already in use, or that
  can't be used, is refused before any page changes. A message under the field
  says why. Before, the layers that used it silently switched to the other token
  or component.
- A text with a single `{` or `}`, such as the label of a button, can be saved
  and read back. Before, it was refused, or the page could not be opened any
  more. Texts that end in a backslash, spell out `&amp;` or hold a character a
  file can't store also stay as typed.
- One Ctrl+Z undoes a whole token rename, token delete, collection delete or
  component rename. Before, every page it changed took its own Ctrl+Z.
- Undoing the delete of a collection puts every attribute back in its old place,
  and undo writes a value back with the spacing and comments it had.
- After an edit that turns out to change nothing in the file, later changes to
  the same value show on the canvas again, and that edit takes no Ctrl+Z.
- Error messages are easier to read: their red is lighter on the dark panels.
- A change over several pages is saved on all of them or on none, also when one
  of the files can't be written. An undo refused that way, or because a page
  changed at that moment, is still there for the next Ctrl+Z. Two windows
  that rename at the same moment no longer leave half a rename behind, or two
  components with one name.

## 0.1.20 — 2027-01-01

- Undoing a delete puts the layer back exactly as it was written, with its
  comments, spacing and line breaks.
- Moving a layer takes the comments directly above it along. A comment with an
  empty line under it stays where it is. Undo puts everything back in its exact
  place, also in a file that is not indented the way uidx does it.
- `uidx check` and `uidx audit` warn about a color in a fill, stroke or effect
  that uidx can't read, which draws black. For a hex color the warning gives the
  same color in the form uidx uses. The warning does not fail either command.
- A layer moved or drawn under another one no longer takes over a comment at the
  end of that layer's line.
- The Tokens tab of a page without tokens says so, and takes you to the page that
  holds the project's tokens. Its descriptions are no longer cut off on a phone.

## 0.1.19 — 2027-01-01

- Holding an arrow key to move a layer is smoother, and it is now one move: the
  file is saved once, shortly after the key is released, and one Ctrl+Z (Cmd+Z)
  puts the layer back. Quick taps in a row count as one move too.

## 0.1.18 — 2027-01-01

- Importing an SVG with a very long or malformed path no longer freezes the canvas.
  The path library, `svgpath`, is updated to 2.8.0 for its two security fixes.

## 0.1.17 — 2027-01-01

- The overview shows its page pictures right away. They are kept on disk in
  `.uidx-cache/`, next to `uidx.json`, and only pages whose design, components,
  tokens, images or fonts changed are drawn again. The folder is left out of Git
  and is safe to delete.
- A page picture now includes images used inside components from other pages, and
  follows them when they change.
- Dragging a selected frame by the start of its name moves it. That spot also
  counted as the corner that rotates, so the frame turned instead.
- A component with its own size or layout now shows its real sizing in the
  Design panel. It showed "Hug" for a fixed size, and choosing Hug did nothing.
- Enter in the token picker's search picks the first match.
- Ctrl+A (Cmd+A) on a page no longer highlights the text of every panel.

## 0.1.16 — 2026-12-31

- The overview page finishes loading about twice as fast in a project with many
  pages. It used to draw most page pictures more than once while pages arrived.
- Editing one page no longer redraws the pictures of all the others.
- Page pictures on the overview now follow a changed token. A page without
  component instances kept its old colors until you reloaded.
- Dragging a large frame, such as a full screen design, is smoother. Each step of
  the drag used to lay out everything inside the frame and redraw the whole
  Design panel. The panel's numbers now follow a drag ten times a second.
- Esc cancels a move, resize or rotation under way and puts the layer back. It
  used to clear the selection and save the change on release.
- Space and drag pans the canvas right after a toolbar or panel button was
  clicked. The key used to go to that button.

## 0.1.15 — 2026-12-31

0.1.14 was tagged but never published to npm: a security advisory for `js-yaml`
came out before its checks ran. This release holds everything planned for it.

- Updated `js-yaml` to 4.3.3, which fixes that advisory (GHSA-2xrw-5p2q-h55j).
- Updated `ws` to 8.23.4, which fixes two denial-of-service advisories
  (GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525).
- Pages written as one long line, such as generated or minified files, no longer
  get much slower to read as they grow. On a large page like this, the project
  starts sooner, and renaming a layer or undoing a rename is quicker.
- A page nested more than 256 levels deep is now refused with an error that
  names the line (`UIDX137`). Before, it could crash `uidx check` or open as a
  blank canvas. Flatten the nesting to open such a page again.
- `uidx audit` now reports pages it cannot read, with their errors, and exits 1.
  It used to leave them out, so a project with a broken page could pass.

## 0.1.13 — 2026-12-29

- "Fit canvas", and opening a page, put the page in the middle and use the whole
  window. They worked from a fixed canvas size, so in a large window the page sat
  small in the top left.
- Hovering and selecting, on the canvas or in the layers list, are fast in a large
  window. They used to draw the whole page again each time.
- Panning and zooming keep up on computers without a fast graphics card. When
  frames take too long, the page is drawn a little coarser while it moves and
  sharp again when it stops.
- Dragging elements is smoother, and saving an edit no longer draws the page
  several times over.
- A text's words show on the canvas while they are typed in the Content field.

## 0.1.12 — 2026-12-29

- Pressing undo several times quickly, or holding it down, no longer loses steps.
  Edits are now sent to the file one after another; sent together, some were
  refused as out of date and could not be undone afterwards.
- Undoing the rename of a layer works. It used to stop with "no node at address".
- Esc, undo and Delete work on the canvas right after a choice in a dropdown, such
  as the text style. In a component instance's text property, and in a text's
  Content field, Esc now keeps what was typed and leaves the field.
- A new text is ready for typing: its Content field takes the focus, also on a
  double-click or Enter on a text. The letters used to pick drawing tools.
- Dragging a layer into a frame that already has a layer of the same name now
  works. The dragged layer is renamed, for example to `rectangle-2`.
- Shapes drawn while zoomed get whole-pixel positions and sizes.
- The field for a new variant value takes the focus when it opens.
- The outline of the last hovered layer no longer stays when the pointer leaves the
  canvas.

## 0.1.11 — 2026-12-29

- Changing a text layer's words no longer renames the layer in the file, which
  0.1.10 did, and undo brings the old words back. A name that 0.1.10 already
  changed stays as it is; rename the layer if something else refers to it.
- Esc works on the canvas again: it leaves a vector's points, steps out of a
  container and clears the selection. The toolbar was taking the key even with no
  tool to put away.
- Switching between Elements, Tokens and Fonts no longer rebuilds the canvas. Coming
  back to Elements used to block the browser for about 0.8s, even on a small page.
  It now takes a frame or two, and keeps the zoom and position.
- The layers list no longer goes empty when it is scrolled while the page is busy
  drawing. Lists of up to 400 rows are always complete, and longer ones keep more
  rows ready.

## 0.1.10 — 2026-12-28

- The canvas engine is now OpenPencil 0.19.0 (from 0.14.0). It draws in tiles and
  redraws only the ones an edit touches. On the same machine and pages as 0.1.9,
  dragging a layer over 50 copies of a dashboard blocks the browser for about
  0.2s in total instead of 3.9s, and over 150 copies for 2.4s instead of 8.3s.
- Moving or resizing a layer no longer re-reads the whole file. On a page of 150
  dashboards that took over two seconds, in the browser and again on the server,
  and held up whatever was done next.
- Opening a page takes slightly longer to finish drawing than in 0.1.9: about
  0.3s on a normal page and up to a second on a very large one, measured without
  a graphics card. The new engine is larger, and draws in steps.
- Zooming keeps its frame rate on very large pages. The picture sharpens when
  the zoom pauses.
- A page's top-level frames show their name above them. Click a name to select
  its frame.
- Colors on the canvas now match the values in the file exactly; they were a
  little muted before. Exported images are as they were.
- Text weights without a bundled Inter file, such as Light or Extra Bold, are now
  drawn in that weight instead of the nearest bundled one.
- Arrowheads and other line ends are drawn at the size Figma draws them, which is
  larger than before.
- The dashed outline around a component's variants is no longer part of images
  made with `uidx render` or of page thumbnails.
- A locked layer can no longer be selected by clicking it on the canvas, as in
  Figma. Select it in the layers list.

## 0.1.9 — 2026-12-28

- Dragging a layer on a large page no longer redraws the whole page on every
  frame. Only the layers the drag touches are drawn again; everything else is
  reused from a cached drawing. On an 8,000-layer page, reordering a card's
  layer went from about 220ms of work per frame to about 17ms.
- Opening a large page is faster. Tokens and the components a page uses now
  arrive before the page itself, the page you opened arrives before the others,
  and it is built once; it used to be rebuilt up to six times as the rest of the
  workspace loaded. A page with 150 copies of the Meridian example dashboard
  went from about 27 seconds to 6, and the example itself from 2.2 to 1.7.
- Adding, deleting, moving and reordering layers on a large page is faster. Only
  the layer that changed is read and laid out again, not the whole page. On a
  page with 50 dashboards, adding a rectangle went from about 1.3 seconds of
  frozen app to 0.5, and deleting it from 2.1 to 0.2.
- Adding or deleting a component instance no longer rebuilds the page.

## 0.1.8 — 2026-12-15

- Large pages stay responsive. Hovering, clicking, dragging and box-selecting
  no longer re-check every layer on each pointer move. On a 24,000-layer page,
  hover went from about 8 to 40 frames a second in our tests.
- Opening a large page is faster. The canvas now waits for its bundled fonts
  before the first draw, instead of redrawing as each one arrived, and text is
  shaped once instead of twice. On an 8,000-layer page, the time the app was
  frozen after opening dropped from about 8 seconds to 2.5.
- The layers panel no longer rebuilds its whole list on every selection.
- A variant set's dashed outline stays the same thickness at every zoom level.
  It no longer grows when you zoom in.

## 0.1.7 — 2026-12-14

- Security: updated runtime dependencies to clear 30 high and critical
  advisories reported by `pnpm audit`, including the MCP SDK (1.32), zod,
  ws, undici, express's body-parser and proxy-addr, cross-spawn, fast-uri and
  DOMPurify. No API or design-format changes.
- Dependency updates: hono 4.13.8, chokidar 5 (file watching), `ai` 7.1.

## 0.1.6 — 2026-09-25

- The first `uidx dev` sets up the workspace itself when the install script did
  not run: recent npm versions block a package's install scripts until they are
  approved, which left a fresh install with no `.uidx/`, no `uidx` scripts and
  no skills. The setup is the same one the install script performs, and the
  command says what it added.

## 0.1.5 — 2026-09-20

- The prebuilt viewer is served by `@uidx/server`'s own static server instead
  of `vite preview`. Vite, and the platform-specific native binaries Vite 8
  runs on (rolldown, lightningcss), are no longer runtime dependencies of
  `@uidxkit/uidx`; an install whose optional native packages did not match the
  machine — a lockfile made on another OS, optional dependencies switched off,
  an unsupported libc — failed with `ERR_MODULE_NOT_FOUND` on the first `uidx`
  command. Installs are also about 30 MB smaller. `--viewer-dev` still boots a
  Vite dev server from a source checkout.
- Windows: `uidx read`, `uidx render` and the agent tools find the document
  again. Manifest discovery answered forward-slash paths that never matched
  the backslash root, so every command reported no `uidx.json` under a project
  that had one.
- Windows: rendering no longer aborts with `ENOENT … D:\D:\…canvaskit.wasm`.
  The bundled drawing SDK turned the CanvasKit file URL into a path through
  `URL.pathname`, which is not a filesystem path on Windows.

## 0.1.4 — 2026-09-15

- Canvas: a press selects the element under it immediately, the way Figma
  does, instead of waiting for the release; a click that wobbles a few pixels
  stays a click rather than nudging what it selected (#15).
- Canvas: the rotation grip drawn on a stem above the selection now responds —
  it shows the rotate cursor and dragging it turns the element, with the angle
  shown beside the pointer. Previously it was painted but not a target; only
  the invisible zones outside the corners rotated, and those still do (#16).
- Properties: scrubbing or typing corner radius and padding now previews live
  in the field and on the canvas, like every other numeric field, with one
  write to the file on release (#17, #18).
- Canvas: moving, nudging or rotating an element on the canvas is now written
  to the `.uidx` file. Previously only panel edits were persisted, and a canvas
  gesture silently reverted on reload (#19).

## 0.1.3 — 2026-09-13

- Update `typescript-eslint`, `ai-sdk-ollama`, `@ai-sdk/anthropic` and `zod`
  dependencies.

## 0.1.2 — 2026-09-13

- Document third-party license notices for the libraries statically linked into
  CanvasKit (FreeType, HarfBuzz, libjpeg-turbo, libpng, zlib, ICU, Wuffs) and note
  that Google Fonts imports retain their own licenses.
- Update `vite`, `vitest`, `ai`, `@ai-sdk/openai-compatible` and development-tool
  dependencies; bump GitHub Actions to their latest pinned versions.

## 0.1.1 — 2026-09-12

- Refresh the GitHub and npm READMEs and workflow image for `@uidxkit/uidx`.
- Show project-local npm installation and remove local-checkout installation
  instructions from the READMEs.

## 0.1.0 — 2026-09-12

- Project-local `@uidxkit/uidx` devDependency with automatic workspace, npm-script,
  skill and MCP setup; explicit setup remains available.
- One release tarball containing the server, viewer and patched drawing SDK.
- Bidirectional `.uidx` editing, reusable components, variables, fonts and
  project-bound CLI/MCP tools.
- MIT licensing, third-party notices, contributor and security policies,
  release validation and local-server request protections.
- Node 22.19 minimum, Node 24 LTS development runtime, patched dependencies
  and a verified image-size security backport included in consumer installations.
