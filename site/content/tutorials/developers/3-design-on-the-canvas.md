---
title: Design on the canvas
summary: Draw a card, let auto layout place its content, and use a token for every value.
minutes: 8
youtube:
---

You have tokens, so now you can design something with them.

![The finished card](/assets/tutorials/developers/3/01.webp)

## Draw a frame

From the overview, click **New page**, call it `Card` and press <kbd>Enter</kbd>. uidx creates the file and opens an empty canvas.

A frame is a box that holds other things. Press <kbd>F</kbd> and drag out a rectangle of about 360 by 220. In the layers, double-click `frame-1` and rename it to `card`. Good names pay off, because they end up in the file.

![A frame named card on the canvas](/assets/tutorials/developers/3/02.webp)

## Add the text

Press <kbd>T</kbd>, click inside the frame and type `Invite your team`. The words go into the **Content** box in the design panel, and show on the canvas as you type. Press <kbd>Esc</kbd> to leave it. Then press <kbd>T</kbd> again, click a little lower, and type `They can start editing right away.`

![Two lines of text in the card](/assets/tutorials/developers/3/03.webp)

Select the first text. In **Typography**, set the size to `22` and the style to **Bold**.

## Turn on auto layout

Select the card. In the **Layout** section, set the direction to **Column**. The two lines now stack from the top corner.

![The two lines, stacked by auto layout](/assets/tutorials/developers/3/04.webp)

## Use tokens for the spacing

Next to every value is a small button with four dots, **Apply token**. Click the one beside the gap and choose `sm`. For the padding, choose `lg` twice: once for the sides, once for the top and bottom.

![The gap and padding, showing token names](/assets/tutorials/developers/3/05.webp)

The purple labels mean the value comes from a token. Nobody has to remember that `lg` is 24.

## Use tokens for the look

- **Corner radius:** `md`
- **Fill:** `surface`
- **Effects:** press **+** for a soft shadow
- **The title:** in **Fill**, press **+**, then choose `text`

![The card with a surface fill and a shadow](/assets/tutorials/developers/3/06.webp)

## Let it fit its content

Open the small menu next to **Height** and choose **Hug**. The card shrinks to fit what's inside.

![Height set to Hug](/assets/tutorials/developers/3/07.webp)

## Read the file

Open `.uidx/card.uidx`. It has a frame called `card` with two texts inside, and the token names are right there in the code.

```uidx
<Frame
  name="card"
  width={360}
  fills={[{ type: 'SOLID', color: '{color#surface}' }]}
  layoutMode="VERTICAL"
  itemSpacing="{space#sm}"
  paddingLeft="{space#lg}"
  paddingRight="{space#lg}"
  cornerRadius="{radius#md}"
>
```

Anyone reviewing this change can see exactly what it does.
