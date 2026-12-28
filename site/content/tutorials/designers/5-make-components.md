---
title: Make it once, use it everywhere
summary: Turn the plant and the card into components, then let each copy have its own words.
minutes: 8
youtube:
practice: Place a third card. | Give it a new name and price. | Change the original, and watch all three.
---

A **component** is an original. Each copy you place is an **instance**, and it stays connected. Change the original, and every instance changes with it.

![One component on the left, and three instances of it](/assets/tutorials/designers/5/01.webp)

## Make the plant a component

Open the `Plant` page and select its frame. In the toolbar, click the two small diamonds, or press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>K</kbd> (<kbd>⌘</kbd> <kbd>⌥</kbd> <kbd>K</kbd> on a Mac). Name it `Plant`, with a capital P, and press <kbd>Enter</kbd>.

The outline turns purple. In uidx, purple always means a component.

![The plant with a purple outline and its component name](/assets/tutorials/designers/5/02.webp)

## Put it in the card

Open the `Card` page. Prepare the photo frame first: select it, choose **Row**, and pick the center of the small alignment grid.

![The photo frame, set to Row and centered](/assets/tutorials/designers/5/03.webp)

In the toolbar, choose **Place instance** (the single diamond). Pick `Plant` and click inside the photo. It settles in the middle.

## Make the card a component too

A component can contain another one. Select the card, press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>K</kbd> and call it `ProductCard`. There's no space in the name, so developers can use exactly the same one.

![ProductCard, containing an instance of Plant](/assets/tutorials/designers/5/04.webp)

## Let each copy have its own words

Every card needs its own name and price. Mark those two texts as **properties**, the things each copy is allowed to change.

1. Select the plant's name. Beside its content is a small round icon. Click it.
2. Choose **Create property** and call it `name`.
3. Do the same for the price, and call it `price`.

![Creating a property for the price](/assets/tutorials/designers/5/05.webp)

> In uidx 0.1.8 a text may collapse on the canvas right after you connect it to a property. Only the drawing is affected, and the next edit brings it back.

## Use it

Place an instance of `ProductCard` beside the original, then press <kbd>Shift</kbd> <kbd>1</kbd> to see both. In the design panel, set its name to `Little fern` and its price to `$18`.

![The original and a copy with its own name and price](/assets/tutorials/designers/5/06.webp)

Now select the original and change its alignment to the center. Both cards follow, and each keeps its own words. Undo that to go back.

![Both cards centered after one change to the original](/assets/tutorials/designers/5/07.webp)

When you notice you're about to draw something a second time, make it a component instead.
