---
title: Create design tokens
summary: Name your colors, spacing and corners, then point meaningful names at raw values.
minutes: 9
youtube:
---

Design tokens are the named values behind a design: this is our blue, this is our spacing. Everything else you build will point at them.

## Write the first collection

Create `.uidx/tokens.uidx`. Every file starts with a short header holding an id. The heading `Visual Contract` tells uidx that the design starts there.

```uidx
---
id: tokens
---

## Visual Contract

<Tokens>
  <Collection name="palette" tier="primitive">
    <Variable name="blue" type="COLOR" value={{ r: 0, g: 0, b: 0, a: 1 }} />
  </Collection>
  <Collection name="space" tier="primitive">
    <Variable name="md" type="FLOAT" value={16} />
  </Collection>
  <Collection name="radius" tier="primitive">
    <Variable name="md" type="FLOAT" value={12} />
  </Collection>
  <Collection name="color" tier="semantic">
    <Variable name="action" type="COLOR" value="{palette#blue}" />
  </Collection>
</Tokens>
```

A **collection** is a group of tokens. Collections with the tier `primitive` hold raw values. Colors are red, green and blue from 0 to 1. Black is fine for now, because picking a color is easier on screen.

The last collection is `semantic`: its tokens have a purpose. `action` is for things you can click, and its value points at the blue with `{collection#token}`. Change the blue, and everything that uses `action` follows.

## Pick the real blue

In the browser, open the **tokens** page and scroll to the palette. Click the black value next to `blue`, type `#2563EB` and press <kbd>Enter</kbd>.

![Blue in the palette, set to 2563eb](/assets/tutorials/developers/2/01.webp)

`action` turned blue as well, because it points there.

![The action token, following the palette](/assets/tutorials/developers/2/02.webp)

## Add a token on screen

In the palette, click **New token** and choose **Color**. It appears with a temporary name and its details open on the right. Rename it to `ink`, close the details, and set its color to `#0F172A`.

![A new token, with its details on the right](/assets/tutorials/developers/2/03.webp)

## Finish the set in the file

For the rest, the file is quicker. uidx has already saved `ink` there. Add these to `palette`:

```uidx
<Variable name="blue-dark" type="COLOR" value={{ r: 0.11, g: 0.3, b: 0.85, a: 1 }} />
<Variable name="gray" type="COLOR" value={{ r: 0.58, g: 0.64, b: 0.72, a: 1 }} />
<Variable name="white" type="COLOR" value={{ r: 1, g: 1, b: 1, a: 1 }} />
```

Add a small and a large size to `space`:

```uidx
<Variable name="sm" type="FLOAT" value={8} />
<Variable name="lg" type="FLOAT" value={24} />
```

And give each semantic color its job in `color`:

```uidx
<Variable name="action-hover" type="COLOR" value="{palette#blue-dark}" />
<Variable name="disabled" type="COLOR" value="{palette#gray}" />
<Variable name="text" type="COLOR" value="{palette#ink}" />
<Variable name="on-action" type="COLOR" value="{palette#white}" />
<Variable name="surface" type="COLOR" value="{palette#white}" />
```

## Check the result

In the browser, click the **Semantic** card at the top to see only the tokens with a job. The purple labels are links to the palette, with the real color underneath.

![The semantic colors, each linked to a palette color](/assets/tutorials/developers/2/04.webp)

These are the names you'll design with. The palette stays in the background.
