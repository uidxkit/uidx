---
title: Install uidx and look around
summary: Add uidx to a project, open the workspace, and watch the canvas and the file stay in step.
minutes: 6
youtube:
---

In six short lessons you'll go from an empty folder to a small design system with tokens, a card and a button with states. If you already have an app, use its folder and skip `npm init`.

## Check Node and start a project

uidx needs Node.js 22.19 or newer.

```sh
node --version
mkdir acme-design && cd acme-design
npm init -y
```

## Install it

```sh
npm install --save-dev @uidxkit/uidx
```

It's a development dependency because it's a tool for building your app. It never ships with it.

![The install command finishing in the terminal](/assets/tutorials/developers/1/01.webp)

## See what was added

The `.uidx` folder is your design workspace. Inside are a welcome page, a small settings file, and a manifest that says which files belong to the design. They're plain text, so they live in git next to your code.

![The .uidx folder in the file list](/assets/tutorials/developers/1/02.webp)

`package.json` has a new script called `uidx`. If you don't see the folder yet, your npm version blocked the install script. The next command sets everything up instead.

## Start the workspace

```sh
npx uidx dev
```

After the first run, `npm run uidx` does the same thing. The workspace runs on your machine at `localhost:4400` and your browser opens it. Leave the terminal open while you work.

![The workspace running at localhost:4400](/assets/tutorials/developers/1/03.webp)

The overview counts your pages, components, tokens and errors, with a card for every page. Click **welcome**.

![The overview of a new project](/assets/tutorials/developers/1/04.webp)

Layers are on the left, the canvas is in the middle, and the design panel is on the right. Select the heading to see everything you can change about it.

![The heading selected, with its text settings in the design panel](/assets/tutorials/developers/1/05.webp)

## Edit on the canvas

With the heading selected, replace the text in the **Content** box with `Hello, design system`, then click outside to apply it. Now open `.uidx/welcome.uidx` in your code editor.

![The new heading, already in the file](/assets/tutorials/developers/1/06.webp)

Your heading is already there. Every change on the canvas is saved to this file as readable text.

## Edit the file

It works the other way too. Change the description in the file and save.

![The canvas, showing the text typed in the file](/assets/tutorials/developers/1/07.webp)

The canvas has already followed. There's no export and no import: it's one design, and you can edit it from either side.
