---
title: Give your design room to breathe
summary: Build a product card with auto layout, and turn its spacing into tokens.
minutes: 10
youtube:
practice: Add a third line of text. | Add a smaller space token. | Use it as the gap.
---

This lesson makes a product card. Mostly, though, it's about space, because even spacing is what makes a design feel calm.

![The finished product card](/assets/tutorials/designers/4/01.webp)

## Draw the card

1. Make a new page and call it `Card`.
2. Press <kbd>F</kbd> and draw a frame of about 260 by 320. Name it `card`.
3. Draw a second frame inside it, near the top, for the picture. Name it `photo`.
4. White on white is hard to see, so give `photo` the `mist` color with the four dots.

![The card with a pale green photo frame inside](/assets/tutorials/designers/4/02.webp)

Press <kbd>T</kbd>, click below the photo and type `Rubber plant`. The words go into the box called **Content** in the design panel, and show on the canvas as you type. Press <kbd>Esc</kbd> when you're done. Do it once more, a little lower, for the price: `$24`.

You've placed these by eye, and it shows. The frame can arrange them for you.

## Turn on auto layout

Auto layout has three parts. You decide them, and the frame does the rest, even when the words get longer.

![Direction, gap and padding, shown on a card](/assets/tutorials/designers/4/03.webp)

Select the card. In the design panel, under **Auto layout**, choose **Column**. Everything lines up from top to bottom.

![Column chosen, with the photo and text stacked](/assets/tutorials/designers/4/04.webp)

It's tight, so try a horizontal padding of `16` and look at the canvas. It feels right, so it deserves a name.

## Name your spacing

On the tokens page, find the collection called **space**. It has one token, `sm`, which is 8. Add two more:

| Token | Value |
| --- | --- |
| `md` | `16` |
| `lg` | `24` |

Three sizes are plenty. Fewer choices make for a steadier design.

![The space collection with sm, md and lg](/assets/tutorials/designers/4/05.webp)

Back on the card, use the four dots beside each value. Padding is `md` for the sides, and `md` again for the top and bottom. The gap is `sm`.

![Picking a space token for the padding](/assets/tutorials/designers/4/06.webp)

## Style it

- **Name:** size `18`, style **Semi bold**. In **Fill**, press **+**, then use the four dots to choose `text`.
- **Photo:** corner radius `soft`.
- **Card:** corner radius `soft`, fill `surface`. In **Effects**, press **+** for a gentle shadow.

![The card with its fill, radius and shadow set](/assets/tutorials/designers/4/07.webp)

## Let it fit its content

The card still has a fixed height. Open the small menu next to **Height** and choose **Hug**. Now it's exactly as tall as it needs to be.

![The card, now as tall as its content](/assets/tutorials/designers/4/08.webp)

Test it: change the name to something long and the card makes room. Then undo.
