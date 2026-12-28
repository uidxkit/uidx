---
title: Use the system on a real screen
summary: Put the button in the card, rebrand everything with two values, then check and commit.
minutes: 7
youtube:
---

You have tokens, a card, and a button with states. Now put them together.

## Put the button in the card

Open the card. Click **Place instance**, pick `Button`, and click inside the card. Because the card uses auto layout, the button drops into the column under the text.

![The button, dropped into the card](/assets/tutorials/developers/6/01.webp)

Set its label to `Send invite`. It sits a little close to the text, so select the card and switch the gap from `sm` to `md`.

![The card with its button and a roomier gap](/assets/tutorials/developers/6/02.webp)

> In 0.1.8 the card's height catches up with the new button on the next edit, not right away.

## Rebrand with two values

Say the brand changes from blue to purple. Go to the tokens page and change the raw values:

| Token | From | To |
| --- | --- | --- |
| `blue` | `#2563EB` | `#7C3AED` |
| `blue-dark` | `#1C4DD9` | `#5B21B6` |

![The two new purples in the palette](/assets/tutorials/developers/6/03.webp)

The button in the card is purple. So is every state and every instance on the button page.

![The button page, rebranded](/assets/tutorials/developers/6/04.webp)

The color is still called `blue`, though. In a real project you'd rename that token too, and uidx updates every reference when you do.

## Check the project

```sh
npx uidx check
```

If you mistype a token name, this is where you find out. It exits with an error when something is wrong, so it's a good command to run [on every pull request](/install/team/).

![The check passing in the terminal](/assets/tutorials/developers/6/05.webp)

## Commit it

The design is just files, so it goes into git like everything else.

```sh
echo node_modules > .gitignore
git init
git add .
git commit -m "Add design system"
```

![The commit, listing the design files](/assets/tutorials/developers/6/06.webp)

The next change will show up as a small, readable diff. When you started, the overview said zero components and zero tokens. Now it doesn't.

![The overview with one component and fifteen tokens](/assets/tutorials/developers/6/07.webp)

From here, try an input field the same way: draw it, use tokens, make it a component.
