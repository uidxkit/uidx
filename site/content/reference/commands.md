---
title: Commands
summary: Everything the uidx command can do, for scripts, CI and coding agents.
nav: Commands
---

Run these in your project with `npx uidx`, or `pnpm exec uidx`.

## Set up and open

| Command | What it does |
| --- | --- |
| `uidx dev` | Open the workspace. Does the setup first if it's missing |
| `uidx open button.uidx` | Open one page |
| `uidx init` | Do the setup without opening anything |
| `uidx status` | Print the address of the running workspace |

`dev` and `open` take `--port 4500` and `--no-open`, which starts without opening a browser.

## Check files

These work without a running workspace.

| Command | What it does |
| --- | --- |
| `uidx check` | Read every page and stop with an error if one is broken |
| `uidx check --format json` | The same, for a script to read |
| `uidx fmt` | Rewrite files in the standard style |
| `uidx fmt --check` | Say what would change, and write nothing |

## Read and edit

These talk to the running workspace, so start `uidx dev` in another terminal.

| Command | What it does |
| --- | --- |
| `uidx read card.uidx --mode outline` | List what's on a page |
| `uidx read card.uidx --address "Button#container"` | Print one element |
| `uidx search "Send invite"` | Find something on any page |
| `uidx selection` | Print what's selected on the canvas |
| `uidx create button.uidx --id button` | Add an empty page |
| `uidx apply card.uidx --ops edits.json` | Make edits from a file |
| `uidx eval --file edits.js` | Read or edit with a short script |
| `uidx render card.uidx -o card.png` | Draw a page as a picture |
| `uidx audit` | Look for problems on every page |

## Make one edit

`--ops` takes a list. Each entry says what to change, where, and to what:

```json
[
  { "kind": "set_prop", "address": "card", "prop": "itemSpacing", "value": "{space#md}" }
]
```

```sh
npx uidx apply card.uidx --ops edits.json
```

The canvas updates as soon as it's applied. For edits across many elements, `uidx eval` is shorter. Its skill file, `.agents/skills/uidx-eval-api/SKILL.md`, has the details.
