---
title: Fix a problem
summary: What to do when the install, the workspace or the canvas doesn't behave.
nav: Troubleshooting
---

## There's no `.uidx` folder after installing

Your package manager blocked the install script. Start the workspace and it finishes the setup:

```sh
npx uidx dev
```

To do the setup without starting anything, run `npx uidx init`.

## pnpm says `ERR_PNPM_IGNORED_BUILDS`

The package is installed. Only its setup script was skipped. Run `pnpm exec uidx dev` and the setup happens there.

## "Couldn't find package @uidx/…"

You're installing with Yarn or Bun. uidx 0.1.8 [only installs with npm and pnpm](/install/#yarn-and-bun).

## Something else already uses the name `uidx`

If your project has its own `uidx` script, setup stops and leaves it alone. Pick another name:

```sh
npx uidx init --script design
npm run design
```

## The port is busy

uidx tries the next free port and prints the address it chose. To set your own, edit `.uidx/config.json` and restart:

```json
{ "port": 4500 }
```

For one run only, use `npm run uidx -- --port 4500`.

## The canvas shows an error for a page

A page that can't be read keeps its last good drawing and tells you why. The same message, with the line number, comes from:

```sh
npx uidx check
```

## A text draws nothing

The built-in font is Inter. If a text contains a character that Inter doesn't have, the whole text is left blank. Use a simpler character, or add a font that has it on the **Fonts** page.

## Colors are missing

In a file, write a fill as a list, not a single code. `fills="#2563EB"` passes the check but draws nothing. This works:

```uidx
fills={[{ type: 'SOLID', color: '{color#action}' }]}
```

## The agent can't connect

It needs a running workspace. Start `npm run uidx`, then ask for its address:

```sh
npx uidx status
```

If that prints an address and the agent still can't connect, restart the agent so it reads its settings again.

## Still stuck?

[Open an issue](https://github.com/uidxkit/uidx/issues) with your Node version, your package manager and what the terminal printed.
