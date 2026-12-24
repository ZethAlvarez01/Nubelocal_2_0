<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { lang, t } from './i18n'

const props = defineProps({ k: String, text: [String, Number] })
const value = computed(() => (props.k ? t(props.k) : String(props.text ?? '')))
const frame = ref(null)
const el = ref()
let raf
function stop() {
  cancelAnimationFrame(raf)
  frame.value = null
}
onBeforeUnmount(stop)
watch([lang, value], ([next, newValue], [old, oldValue]) => {
  stop()
  if (
    old === next ||
    !el.value ||
    !newValue.trim() ||
    (oldValue === newValue && old !== 'digi' && next !== 'digi')
  )
    return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rect = el.value.getBoundingClientRect()
  if (rect.bottom < 0 || rect.top > innerHeight || !rect.width) return
  const from = Array.from(oldValue),
    to = Array.from(newValue)
  const count = Math.max(from.length, to.length)
  const start = performance.now()
  function tick(now) {
    const elapsed = now - start
    if (elapsed > 1050) return stop()
    const parts = ['', '', '']
    for (let i = 0; i < count; i++) {
      const age = elapsed - (740 * i) / count
      if (age < 0) parts[2] += from[i] || ''
      else if (age < 230) parts[1] += to[i] || from[i] || ''
      else parts[0] += to[i] || ''
    }
    frame.value = { parts, old, next }
    raf = requestAnimationFrame(tick)
  }
  tick(start)
})
</script>
<template>
  <span ref="el" class="word" :class="{ literal: !k }" :aria-label="value"
    ><template v-if="frame"
      ><span :class="{ digi: frame.next === 'digi' }">{{ frame.parts[0] }}</span
      ><span class="digi glow">{{ frame.parts[1] }}</span
      ><span :class="{ digi: frame.old === 'digi' }">{{ frame.parts[2] }}</span></template
    ><span v-else :class="{ digi: lang === 'digi' }">{{ value }}</span></span
  >
</template>
