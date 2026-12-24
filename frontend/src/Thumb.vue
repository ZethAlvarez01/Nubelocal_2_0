<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { content, kind, ext, icon, textual } from './drive'
const props = defineProps({ item: Object })
const picture = ref(''),
  excerpt = ref(''),
  tile = ref(),
  inView = ref(false)
const type = computed(() => kind(props.item))

let observer
onMounted(() => {
  observer = new IntersectionObserver(
    (entries) => {
      inView.value = entries[0].isIntersecting
    },
    { rootMargin: '180px' },
  )
  observer.observe(tile.value)
})
onBeforeUnmount(() => observer.disconnect())
watch([inView, () => props.item.id, () => props.item.version], ([visible], prev, onCleanup) => {
  if (!visible) return
  const f = props.item
  picture.value = f.thumb || (type.value === 'image' && f.src) || ''
  excerpt.value = f.excerpt || ''
  const image = type.value === 'image' && f.size < 8e6
  if (picture.value || excerpt.value || f.trashed || (!image && (!textual(f) || f.size > 80000))) return
  let url,
    done = false
  onCleanup(() => {
    done = true
    if (url) URL.revokeObjectURL(url)
  })
  content(f)
    .then(async (b) => {
      if (done) return
      if (image) picture.value = url = URL.createObjectURL(new Blob([b], { type: 'image/' + ext(f) }))
      else {
        const str = await b.slice(0, 650).text()
        if (!done) excerpt.value = str
      }
    })
    .catch(() => {})
})
const tokens = computed(() =>
  excerpt.value
    .slice(0, 560)
    .split(
      /("[^"\n]*"|'[^'\n]*'|\b(?:from|import|def|return|if|const|let|as|for|in|class|true|false|function|async|await)\b|\b[A-Z]\w*\b|@\w+|\b\w+(?=\())/g,
    ),
)
function color(s) {
  if (/^["']/.test(s)) return 'string'
  if (/^(@|[A-Z])/.test(s)) return 'class'
  return /^(from|import|def|return|if|const|let|as|for|in|class|true|false|function|async|await)$/.test(s)
    ? 'keyword'
    : 'function'
}
</script>
<template>
  <div class="thumb" :class="type" ref="tile">
    <template v-if="picture">
      <img :src="picture" alt="" loading="lazy" :class="{ paper: item.thumb }" />
      <img
        v-if="item.thumb === '/demo/arquitectura.png'"
        src="/demo/arquitectura-digi.png"
        alt=""
        loading="lazy"
        class="paper digiPaper"
      />
    </template>
    <pre
      v-else-if="excerpt"
      aria-hidden="true"
    ><T v-for="(s,i) in tokens" :key="i" :class="i%2 ? color(s) : ''" :text="s"/></pre>
    <div v-else class="generic">
      <component :is="icon(item)" :class="['fileIcon', type, ext(item) === 'pdf' ? 'pdf' : '']" /><b>{{
        ext(item).slice(0, 10)
      }}</b>
    </div>
  </div>
</template>
