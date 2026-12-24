<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { lang, t } from './i18n'

const props = defineProps({ k: String })
const value = computed(() => t(props.k))
const frame = ref(null)
let raf
function stop() {
  cancelAnimationFrame(raf)
  frame.value = null
}
onBeforeUnmount(stop)
watch(lang, (next, old) => {
  stop()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = Array.from(t(props.k, old)),
    to = Array.from(t(props.k, next))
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
watch(() => props.k, stop)
</script>
<template>
  <span class="word" :aria-label="value"
    ><template v-if="frame"
      ><span :class="{ digi: frame.next === 'digi' }">{{ frame.parts[0] }}</span
      ><span class="digi glow">{{ frame.parts[1] }}</span
      ><span :class="{ digi: frame.old === 'digi' }">{{ frame.parts[2] }}</span></template
    ><span v-else :class="{ digi: lang === 'digi' }">{{ value }}</span></span
  >
</template>
