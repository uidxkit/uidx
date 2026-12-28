---
title: Install uidx if you've never used a terminal
summary: Four steps, about ten minutes. You only do this once.
nav: New to the terminal
---

uidx runs on your own computer and opens in your browser. You start it from the terminal, a window where you type a command and press Enter. You need to copy four of them.

If your team already has a project with uidx in it, ask a developer to help you open that one instead. Your designs will then be in the right place from the start.

> **Only want to look around?** You can [open the canvas in your browser](/play/) now, with nothing to install.

## 1. Install Node.js

uidx needs Node.js to run. Download it from [nodejs.org](https://nodejs.org/en/download), open the file and follow its steps. Choose the version marked LTS.

## 2. Open the terminal

::: tabs
== Mac
Press `Command` and `Space`, type **Terminal**, and press Enter.
== Windows
Open the Start menu, type **Command Prompt**, and press Enter.
:::

## 3. Make a project

Copy each line, paste it into the terminal, and press Enter. Wait for one to finish before you paste the next.

This makes a folder called `my-design`:

```sh
mkdir my-design
```

This goes into the folder:

```sh
cd my-design
```

This turns it into a project:

```sh
npm init -y
```

This adds uidx, and can take a minute:

```sh
npm install --save-dev @uidxkit/uidx
```

You may see a few warnings. If the last lines don't say `error`, it worked.

## 4. Open the canvas

```sh
npx uidx dev
```

Your browser opens with a page called **welcome**. Leave the terminal window open while you design. Closing it stops uidx, but your work is already saved.

## Next time

Open the terminal, then paste these two lines, one at a time:

```sh
cd my-design
```

```sh
npx uidx dev
```

Now try the [first lesson for designers](/tutorials/designers/1-find-your-way-around/). If something didn't work, [troubleshooting](/install/troubleshooting/) has the common problems.
