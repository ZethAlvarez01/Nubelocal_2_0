<script setup>
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, ref } from 'vue'
import { X, Download, Info, Copy, Check, Pencil, Save, LoaderCircle } from '@lucide/vue'
import {
  content,
  sha,
  kind,
  ext,
  icon,
  size,
  date,
  textual,
  ancestors,
  children,
  download,
  write,
} from './drive'
import { t, errorText } from './i18n'
const Editor = defineAsyncComponent(() => import('./Editor.vue'))
const props = defineProps({ item: Object, mode: String })
const emit = defineEmits(['close', 'message'])
const f = props.item,
  type = kind(f)
const details = ref(props.mode === 'details' || window.innerWidth > 980)
const box = ref(),
  loading = ref(!f.folder),
  editing = ref(props.mode === 'edit'),
  busy = ref(false)
const hash = ref(f.sha256),
  text = ref(null),
  draft = ref(''),
  error = ref(''),
  url = ref(''),
  copied = ref(false)
const version = f.version
let file,
  closed = false,
  bom = false,
  ending = '\n'
const dirty = computed(() => text.value !== null && draft.value !== text.value)
const location = computed(
  () =>
    '/' +
    ancestors(f)
      .map((i) => i.name + '/')
      .join(''),
)
const meta = computed(() => [
  ['type', f.folder ? t('folder') : f.mime || 'application/octet-stream'],
  [
    f.folder ? 'elements' : 'size',
    f.folder
      ? (f.entries?.length ?? children(f.id).length)
      : size(f.size) + ' (' + f.size.toLocaleString() + ' B)',
  ],
  ...(f.packed != null ? [['packed', size(f.packed)]] : []),
  ['location', location.value],
  ...(f.created ? [['created', date(f.created, true)]] : []),
  ['modified', date(f.modified, true)],
  ...(!f.folder && !f.zipParent ? [['version', String(f.version)]] : []),
])
function beforeUnload(e) {
  if (dirty.value) {
    e.preventDefault()
    e.returnValue = true
  }
}
function close() {
  if (!busy.value && (!dirty.value || confirm(t('unsaved')))) emit('close')
}
function encode() {
  const str = (bom ? '\uFEFF' : '') + draft.value.replaceAll('\n', ending)
  return new Blob([str], { type: f.mime || 'text/plain' })
}
async function save() {
  if (busy.value || !editing.value || !dirty.value) return
  busy.value = true
  error.value = ''
  try {
    const data = encode()
    if (data.size > 1024 * 1024) throw Error('large')
    await write(f.name, f.parent, data, f)
    file = data
    text.value = draft.value
    hash.value = f.sha256
    editing.value = false
    emit('message', t('saved'))
  } catch (e) {
    error.value = e.message === 'large' ? '1 MiB · UTF-8' : errorText(e)
  } finally {
    busy.value = false
  }
}
async function copyHash() {
  try {
    await navigator.clipboard.writeText(hash.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    error.value = t('unavailable')
  }
}
onMounted(async () => {
  box.value.showModal()
  window.addEventListener('beforeunload', beforeUnload)
  if (f.folder) return
  try {
    file = await content(f)
    if (closed) return
    if (!hash.value) hash.value = await sha(file)
    if (textual(f)) {
      const raw = await file.arrayBuffer()
      try {
        const str = new TextDecoder('utf-8', { fatal: true }).decode(raw)
        if (!str.includes('\0')) {
          bom = new Uint8Array(raw).slice(0, 3).join() === '239,187,191'
          if (str.includes('\r\n')) ending = '\r\n'
          text.value = draft.value = str.replace(/\r\n?/g, '\n')
        }
      } catch {
        /* Binary content stays downloadable. */
      }
    } else if (['image', 'audio', 'video'].includes(type) || ext(f) === 'pdf') {
      const suffix =
        { jpg: 'jpeg', mp3: 'mpeg', mov: 'quicktime', m4a: 'mp4', m4v: 'mp4' }[ext(f)] || ext(f)
      const mime = ext(f) === 'pdf' ? 'application/pdf' : type + '/' + suffix
      if (!closed) url.value = URL.createObjectURL(new Blob([file], { type: mime }))
    }
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
})
onBeforeUnmount(() => {
  closed = true
  if (url.value) URL.revokeObjectURL(url.value)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>
<template>
  <dialog ref="box" class="preview" @cancel.prevent="close" @click.self="close">
    <div class="previewShell">
      <div class="dialogHead">
        <component :is="icon(f)" :class="['fileIcon', type]" />
        <strong><T :text="f.name" />{{ dirty ? ' *' : '' }}</strong>
        <button
          v-if="text !== null && !f.trashed && !f.zipParent"
          class="btn primary slim"
          :disabled="busy"
          @click="editing ? (dirty ? save() : (editing = false)) : (editing = true)"
        >
          <component :is="editing ? Save : Pencil" /><T :k="editing ? 'save' : 'edit'" />
        </button>
        <button
          v-if="!f.folder"
          class="iconBtn"
          :disabled="loading || !file"
          :title="t(dirty ? 'localCopy' : 'download')"
          @click="download(dirty ? encode() : file, f.name)"
        >
          <Download />
        </button>
        <button
          class="iconBtn"
          :class="{ active: details }"
          :title="t('details')"
          @click="details = !details"
        >
          <Info />
        </button>
        <button class="iconBtn" :title="t('close')" @click="close"><X /></button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="previewBody">
        <div class="media">
          <LoaderCircle v-if="loading" class="spin" />
          <Editor
            v-else-if="text !== null"
            :key="version"
            :editing="editing && !busy"
            :text="text"
            :ext="ext(f)"
            @change="draft = $event"
            @save="save"
          />
          <img
            v-else-if="url && type === 'image'"
            :src="url"
            :alt="f.name"
            @error="error = t('unsupported')"
          />
          <iframe v-else-if="url && ext(f) === 'pdf'" :src="url" :title="f.name"></iframe>
          <video
            v-else-if="url && type === 'video'"
            controls
            :src="url"
            @error="error = t('unsupported')"
          ></video>
          <audio
            v-else-if="url && type === 'audio'"
            controls
            :src="url"
            @error="error = t('unsupported')"
          ></audio>
          <div v-else class="fallback">
            <component :is="icon(f)" :size="66" />
            <p v-if="!error"><T :text="f.folder ? f.name : t('unsupported')" /></p>
            <button v-if="file" class="btn" @click="download(file, f.name)">
              <Download /><T k="download" />
            </button>
          </div>
        </div>
        <aside v-if="details" class="details">
          <h3>
            <T k="details" /><button class="iconBtn" :title="t('close')" @click="details = false">
              <X />
            </button>
          </h3>
          <dl>
            <template v-for="[key, val] in meta" :key="key"
              ><dt>{{ t(key) }}</dt>
              <dd>{{ val }}</dd></template
            >
            <template v-if="text !== null"
              ><dt>UTF-8 · {{ ending === '\n' ? 'LF' : 'CRLF' }}</dt>
              <dd>{{ draft.split('\n').length }} {{ t('lines') }}</dd></template
            >
            <template v-if="hash"
              ><dt>
                SHA-256
                <button class="iconBtn" :title="t('copy')" @click="copyHash">
                  <Check v-if="copied" /><Copy v-else />
                </button>
              </dt>
              <dd class="hash">{{ hash }}</dd></template
            >
          </dl>
        </aside>
      </div>
    </div>
  </dialog>
</template>
