---
title: Set up for a team
summary: Commit designs with your code, review them as diffs, and check them on every pull request.
nav: Teams and CI
---

## Commit the workspace

```sh
git add .uidx .mcp.json .agents .claude package.json package-lock.json
git commit -m "Add uidx workspace"
```

Teammates get it with their next `npm install`, and open it with `npm run uidx`. Each person runs their own copy on their own machine.

## Check every pull request

`uidx check` reads every page and stops with an error if something is broken, such as a token that no longer exists:

```text
.uidx/card.uidx:17:85 error UIDX401: "space#nope" does not resolve to anything in this document
✖ 1 error in 1 file
```

It doesn't need the workspace to be running. In GitHub Actions:

```yaml
# .github/workflows/design.yml
name: Design
on: pull_request

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx uidx check
```

## Review a design change

Changes on the canvas edit only the lines they touch, so a new gap looks like one:

```diff
   <Frame
     name="card"
     layoutMode="VERTICAL"
-    itemSpacing="{space#sm}"
+    itemSpacing="{space#md}"
     paddingLeft="{space#lg}"
```

To add a picture to the review, keep the workspace running and draw the page:

```sh
npx uidx render card.uidx -o card.png
```

## Two people, one page

Designs merge like any text file. Two people editing different parts of a page usually merge cleanly. If Git reports a conflict, fix it in the file as you would in code, then run `npx uidx check`.

Smaller pages conflict less. One page per component is a good habit.
