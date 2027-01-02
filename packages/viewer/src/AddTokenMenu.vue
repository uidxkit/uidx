<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import type { VariableType } from '@uidx/format'

/**
 * "+ New token" and the question it can't answer itself: what kind. Color and
 * Number are always offered. Text and Boolean only join where the collection
 * holds one already, so that a list of those can still grow.
 */
const props = defineProps<{
  collection: string
  /** The types of the tokens it holds, in their order. */
  types: readonly VariableType[]
}>()
const emit = defineEmits<{ add: [type: VariableType] }>()

const KINDS: readonly { type: VariableType; label: string; glyph: string; hint: string }[] = [
  { type: 'COLOR', label: 'Color', glyph: '◉', hint: 'Fills, text, borders' },
  { type: 'FLOAT', label: 'Number', glyph: '#', hint: 'Spacing, sizes, corners' },
  { type: 'STRING', label: 'Text', glyph: 'T', hint: 'Font names, labels' },
  { type: 'BOOLEAN', label: 'Boolean', glyph: '⊙', hint: 'On or off' },
]
const kinds = computed(() =>
  KINDS.filter(({ type }) => type === 'COLOR' || type === 'FLOAT' || props.types.includes(type)),
)

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const items = (): HTMLButtonElement[] => [
  ...(root.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
]

async function show(): Promise<void> {
  open.value = true
  await nextTick()
  root.value?.querySelector('[role="menu"]')?.scrollIntoView?.({ block: 'nearest' })
  // The kind it already holds is the likely one, so Enter adds another.
  const likely = kinds.value.findIndex(({ type }) => type === props.types[0])
  items()[Math.max(0, likely)]?.focus({ preventScroll: true })
}

function close(): void {
  open.value = false
  root.value?.querySelector<HTMLButtonElement>('.add')?.focus({ preventScroll: true })
}

function pick(type: VariableType): void {
  close()
  emit('add', type)
}

function keys(event: KeyboardEvent): void {
  if (!open.value) return
  if (event.key === 'Escape') {
    event.stopPropagation()
    return close()
  }
  if (event.key === 'Tab') {
    open.value = false
    return
  }
  const all = items()
  const at = all.indexOf(document.activeElement as HTMLButtonElement)
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key]
  if (to === undefined) return
  event.preventDefault()
  all[(to + all.length) % all.length]?.focus()
}

/** The pointer and the arrows move one highlight, the one Enter picks. */
function point(event: PointerEvent): void {
  const item = event.currentTarget as HTMLButtonElement
  if (item !== document.activeElement) item.focus({ preventScroll: true })
}

function outside(event: PointerEvent): void {
  if (!root.value?.contains(event.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('pointerdown', outside))
onUnmounted(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div ref="root" class="add-token" @keydown="keys">
    <button
      class="add"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="`Add token to ${collection}`"
      @click="open ? close() : show()"
    >
      {{ types.length ? '+ New token' : '+ Add first token' }}
    </button>
    <div v-if="open" class="kinds" role="menu" :aria-label="`Kind of token for ${collection}`">
      <button
        v-for="kind in kinds"
        :key="kind.type"
        type="button"
        role="menuitem"
        tabindex="-1"
        :data-kind="kind.type"
        @pointermove="point"
        @click="pick(kind.type)"
      >
        <i aria-hidden="true">{{ kind.glyph }}</i><span
          >{{ kind.label }} <small>{{ kind.hint }}</small></span
        >
      </button>
    </div>
  </div>
</template>

<style scoped>
.add-token {
  position: relative;
  flex: none;
  margin-left: auto;
}
.add {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--text-dim);
  background: transparent;
  font-size: 11px;
  white-space: nowrap;
}
.add:hover,
.add[aria-expanded='true'] {
  color: var(--text);
  border-color: var(--text-faint);
}
.kinds {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 4;
  width: 196px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--panel);
  box-shadow: var(--shadow-float);
}
.kinds button {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 4px;
  color: var(--text);
  background: transparent;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.kinds button:focus {
  background: var(--raised);
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.kinds i {
  width: 14px;
  color: var(--text-dim);
  font-style: normal;
  text-align: center;
}
.kinds small {
  display: block;
  margin-top: 1px;
  color: var(--text-dim);
  font-size: 11px;
}
/* On a phone the page list leaves little room, and the names say enough. */
@container (max-width: 400px) {
  .kinds {
    width: 120px;
  }
  .kinds small {
    display: none;
  }
}
</style>
