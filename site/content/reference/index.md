---
title: The .uidx file
summary: What's in a design file, and how to read one in a review.
nav: The .uidx file
---

A `.uidx` file is one page of your design. The top half says what the page is for. The bottom half says what it looks like.

```uidx
---
id: metric
---

## Core Intent

A number the harbor office checks through the day.

## Visual Contract

<Page>
  <Component name="Metric" layoutMode="VERTICAL" itemSpacing="{space#xs}">
    <Text name="value" characters="41 of 44" fontSize={30} />
  </Component>
</Page>
```

Write whatever you like above `## Visual Contract`. That heading is where the design starts, and it holds exactly one `<Page>` or one `<Tokens>`.

## Elements

| Element | What it is |
| --- | --- |
| `Page` | Everything on the canvas of this file |
| `Frame` | A box that holds other things, and can lay them out |
| `Text`, `Rectangle`, `Ellipse`, `Vector` | Things you draw |
| `Component` | An original you can reuse. It sits directly in a `Page` |
| `Variant` | One state of a component. It holds one `Frame` |
| `Instance` | A live copy of a component |
| `Slot` | A hole in a component that each copy can fill |

## Names

Every element has a `name`, and no two neighbors share one. A component's name is known across the whole project, so any page can use it.

An address points at one thing. `Button` is the component, and `Button#container/label` is the label inside it. The [commands](/reference/commands/) use these.

## Layout

```uidx
<Frame
  name="toolbar"
  layoutMode="HORIZONTAL"
  primaryAxisSizingMode="AUTO"
  counterAxisSizingMode="AUTO"
  counterAxisAlignItems="CENTER"
  itemSpacing="{space#sm}"
  paddingLeft="{space#md}"
  paddingRight="{space#md}"
>
```

- `layoutMode` is `HORIZONTAL`, `VERTICAL`, or `NONE` to place things by hand.
- `AUTO` sizing hugs the content. `FIXED` keeps the size you set.
- The primary axis is the direction of the layout, and the counter axis crosses it.
- Text needs `textAutoResize="WIDTH_AND_HEIGHT"` to be as wide as its words.

## Tokens

Tokens live in a page whose design is `<Tokens>`. Use one anywhere a value goes, as `{collection#name}`.

```uidx
<Tokens>
  <Collection name="palette" tier="primitive">
    <Variable name="night" type="COLOR" value={{ r: 0.043, g: 0.106, b: 0.169, a: 1 }} />
    <Variable name="foam" type="COLOR" value={{ r: 0.945, g: 0.961, b: 0.969, a: 1 }} />
  </Collection>
  <Collection name="theme" tier="semantic" modes={['light', 'dark']}>
    <Variable name="text" type="COLOR">
      <Mode name="light" value="{palette#night}" />
      <Mode name="dark" value="{palette#foam}" />
    </Variable>
  </Collection>
</Tokens>
```

With `modes`, one token has a value for each. A frame picks one for everything inside it: `modes={{ theme: 'dark' }}`. The [ferry board example](/examples/harbor/) uses this for its night version.

## Components, properties and variants

```uidx
<Component
  name="Status"
  props={{ label: { type: 'TEXT', default: 'On time' } }}
  variants={{ tone: ['go', 'wait', 'stop'] }}
>
  <Variant tone="go">
    <Frame name="pill">
      <Text name="label" characters="{label}" />
    </Frame>
  </Variant>
</Component>

<Instance name="state" component="Status" props={{ tone: 'stop', label: 'Cancelled' }} />
```

A property is a `TEXT`, a `BOOLEAN` that shows or hides something, or an `INSTANCE_SWAP` that picks another component. `{label}` without a `#` is a property. With a `#`, it's a token.

## The complete list

Every attribute is in the [property vocabulary](https://github.com/uidxkit/uidx/blob/main/docs/property-vocabulary.md). uidx is before 1.0, so the format can still change. The [changelog](https://github.com/uidxkit/uidx/blob/main/CHANGELOG.md) says when it does.
