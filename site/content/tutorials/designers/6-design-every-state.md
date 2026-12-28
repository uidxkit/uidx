---
title: Design every state
summary: Give one button a resting, a hover and a sold-out state, and keep them together.
minutes: 9
youtube:
practice: Add a state called pressed. | Make it a little darker than hover. | Try it on one card.
---

A button isn't one drawing. It responds when you point at it, and sometimes it can't be used at all. As separate drawings, those three slowly drift apart. As **variants** of one component, they stay together.

![One button in three states: at rest, hover and sold out](/assets/tutorials/designers/6/01.webp)

## Open the button

The starter project includes a button. Open the `button` page. It's already a component with one state, called `default`.

That first state was declared in the project file. For a button of your own, ask a developer to add it, or follow [Add variants](/tutorials/developers/5-add-variants/). Everything after that happens on the canvas.

Select the `container` inside it and point its fill at `brand`.

![The button's container, with its fill set to brand](/assets/tutorials/designers/6/02.webp)

## Add two more states

Select the component itself and find **Variants** in the design panel. Beside **state**, press **+**, click into the box, type `hover` and press <kbd>Enter</kbd>. Do it again for `sold-out`.

![The Variants section with default, hover and sold-out](/assets/tutorials/designers/6/03.webp)

uidx says these two aren't designed yet. Click each one. It starts as a copy of the default, so you only change what's different.

> In 0.1.8 the new states can appear without their words. Leave the page and come back, and they'll be there.

## Add colors for them

On the tokens page, add two raw colors to **palette**, then two jobs in **color** that point at them.

| Palette | Value | Job in `color` |
| --- | --- | --- |
| `leaf-dark` | `#2C4D35` | `brand-hover` |
| `stone` | `#A9B5A8` | `unavailable` |

For hover, stay in the same family and go one step darker. For sold out, choose something pale that steps back.

![The color collection with its new jobs](/assets/tutorials/designers/6/04.webp)

## Style each state

Back on the button page, find **hover** in the layers and select its `container`. Change the fill from `brand` to `brand-hover`. Then do the same for **sold-out**, with `unavailable`.

![All three states side by side](/assets/tutorials/designers/6/05.webp)

## Put it to work

Open the `Card` page. Choose **Place instance**, pick `Button`, and click inside the original card, under the price. Then select the card and change its gap from `sm` to `md`.

![Both cards with a button under the price](/assets/tutorials/designers/6/06.webp)

> The second card gets the button too, but in 0.1.8 it only shows after you refresh the browser.
