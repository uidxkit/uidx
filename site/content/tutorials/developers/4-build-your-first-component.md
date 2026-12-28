---
title: Build your first component
summary: Draw a button, make it reusable, and change every copy at once.
minutes: 8
youtube:
---

A component is something you design once and use many times.

## Draw the button

Make a new page called `Button`. A button is a frame with a text inside, so press <kbd>F</kbd> and drag out something button-sized. Then press <kbd>T</kbd>, click inside, and set the content to `Get started`.

## Lay it out

Select the frame. Set the direction to **Row** and pick the center of the alignment grid. For padding, use `lg` on the sides and `sm` at the top and bottom.

![Row direction with the label centered](/assets/tutorials/developers/4/01.webp)

Set both width and height to **Hug**. Now the button grows with its label instead of cutting it off.

![The button, hugging its label](/assets/tutorials/developers/4/02.webp)

## Give it color

On the frame, set the corner radius to `md` and the fill to `action`, the semantic color made for exactly this. On the text, set the style to **Semi bold**, add a fill and choose `on-action`.

![The frame, filled with the action color](/assets/tutorials/developers/4/03.webp)

## Make it a component

It looks like a button, but it's still only a drawing. Select the frame and press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>K</kbd> (<kbd>⌘</kbd> <kbd>⌥</kbd> <kbd>K</kbd> on a Mac). Name it `Button`. This name is used across the whole project.

![The button with a purple component outline](/assets/tutorials/developers/4/04.webp)

## Add a label property

Every button needs its own label, so the text has to become a **property**. Select the text, click the small round icon next to it, choose **Create property** and name it `label`.

![The content, connected to a property called label](/assets/tutorials/developers/4/05.webp)

> The button may shrink on the canvas at this point, as in the picture. Only the drawing is affected, and the next edit brings it back.

## Use it

Click **Place instance** in the toolbar, pick `Button` and click on the canvas. An instance is a live copy. Change its label to `Send invite` and it resizes to fit. Place one more, for `Cancel`.

![An instance labeled Send invite under the original](/assets/tutorials/developers/4/06.webp)

## Change it once

Select the original component and change its side padding from `lg` to `md`.

![All three buttons with smaller padding and their own labels](/assets/tutorials/developers/4/07.webp)

Every instance follows, and each keeps its own label. With three buttons that's nice. With three hundred, it's the reason design systems exist.
