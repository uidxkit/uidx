---
title: Add variants
summary: Give the button a default, a hover and a disabled state, and let each copy pick one.
minutes: 8
youtube:
---

Real buttons react. They change when you hover, and they fade when they're disabled. Those are variants: one component, several states.

![The button in three states, with two instances below](/assets/tutorials/developers/5/01.webp)

## Declare a state in the file

A component has to say that it has states, and that first step happens in the file. Open `.uidx/button.uidx`. The component keeps its name, position and properties. The look moves one level down, into a variant with a frame inside.

```uidx
<Component
  name="Button"
  x={220}
  y={170}
  props={{ label: { type: 'TEXT', default: 'Get started' } }}
  variants={{ state: ['default'] }}
>
  <Variant state="default">
    <Frame
      name="container"
      fills={[{ type: 'SOLID', color: '{color#action}' }]}
      layoutMode="HORIZONTAL"
      primaryAxisAlignItems="CENTER"
      counterAxisAlignItems="CENTER"
      paddingLeft="{space#md}"
      paddingRight="{space#md}"
      paddingTop="{space#sm}"
      paddingBottom="{space#sm}"
      primaryAxisSizingMode="AUTO"
      counterAxisSizingMode="AUTO"
      cornerRadius="{radius#md}"
    >
      <Text
        name="text-1"
        characters="{label}"
        textAutoResize="WIDTH_AND_HEIGHT"
        fontWeight="SEMI_BOLD"
        fills={[{ type: 'SOLID', color: '{color#on-action}' }]}
      />
    </Frame>
  </Variant>
</Component>
```

Three things changed:

1. `variants` lists the states, starting with `default`.
2. A `Variant` and a `Frame` called `container` now wrap the text.
3. The fill, padding and radius moved from the component to that frame.

Save the file. On the canvas the button looks the same, which is what you want.

## Add the other states

Select the component. There's a new section in the design panel called **Variants**. Next to **state**, click **+**, type `hover` and press <kbd>Enter</kbd>. Then do it again for `disabled`.

![Typing a new state in the Variants section](/assets/tutorials/developers/5/02.webp)

uidx says these two aren't designed yet. Click each one, and it makes a copy of the default for you to change. All three now sit in one dashed outline.

![Three copies side by side](/assets/tutorials/developers/5/03.webp)

## Style hover and disabled

In the layers, find the hover state and select its `container`. Point the fill at `action-hover`. Do the same for disabled, with `disabled`.

![Searching for action-hover in the fill's token list](/assets/tutorials/developers/5/04.webp)

## Pick a state on an instance

Select the `Cancel` button. Next to its label there's a new setting called **state**. Choose `disabled`.

![The Cancel instance set to disabled](/assets/tutorials/developers/5/05.webp)

The other instance doesn't say anything, so it shows the default. In the file, the choice is one word:

```uidx
<Instance
  name="button-2"
  component="Button"
  props={{ label: 'Cancel', state: 'disabled' }}
/>
```
