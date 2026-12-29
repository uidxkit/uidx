---
title: Install uidx
summary: Add uidx to a project and open the canvas. It takes about a minute.
nav: Install
---

uidx installs into your application's repository as a development dependency. There's no global install, no account and no hosted service.

New to the terminal? Follow [the slower version](/install/first-time/), which explains each step.

## Before you start

- **Node.js 22.19 or newer.** Node 24 is recommended. Check with `node --version`.
- **A project with a `package.json`.** If you're starting from nothing, run `npm init -y` in an empty folder.
- **npm or pnpm.** Yarn and Bun [can't install uidx yet](#yarn-and-bun).

## Install and open

::: tabs
== npm
```sh
npm install --save-dev @uidxkit/uidx
npx uidx dev
```
== pnpm
```sh
pnpm add -D @uidxkit/uidx
pnpm exec uidx dev
```
:::

Your browser opens the workspace at [localhost:4400](http://localhost:4400). Leave the terminal running while you design.

From now on, `npm run uidx` (or `pnpm uidx`) opens it.

> **If you see a warning about blocked install scripts, carry on.** Recent versions of npm and pnpm don't run a package's install script until you approve it. pnpm reports this as an error, but the package is installed. The first `uidx dev` does the same setup and tells you what it added.

## What it added

```text
your-project/
├── package.json        scripts: uidx and uidx:mcp
├── .mcp.json           lets coding agents connect
├── .agents/skills/     instructions for coding agents
├── .claude/skills/     the same, where Claude Code looks
└── .uidx/
    ├── config.json     the port
    ├── uidx.json       which files belong to the design
    ├── welcome.uidx    your first page
    └── assets/         images
```

Existing scripts, settings and designs are left alone. Commit all of it, including `.uidx/`. The files that shouldn't be committed are already ignored.

## Check that it works

1. Open the **welcome** page and select the heading.
2. Change its text in the **Content** box on the right and click outside.
3. Open `.uidx/welcome.uidx` in your code editor.

Your new heading is in the file. Change it there, save, and the canvas follows.

## Yarn and Bun

Installing uidx with Yarn (1 or 4) or Bun stops with an error saying that a package starting with `@uidx/` can't be found. The published package carries its own copies of those parts, and only npm and pnpm use them. Until that changes, use npm or pnpm in a project that needs uidx.

## Next

- New to it? Start a tutorial, [for designers](/tutorials/designers/1-find-your-way-around/) or [for developers](/tutorials/developers/1-install-and-first-look/).
- [Connect your coding agent](/install/agents/) so it can read and edit the same designs.
- [Set it up for your team](/install/team/) with Git and a check on every pull request.
