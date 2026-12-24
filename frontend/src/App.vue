<script setup>
import { computed, ref, shallowRef, onMounted, onBeforeUnmount, nextTick } from 'vue'
import {
  Folder,
  Star,
  Clock3,
  Trash2,
  Image,
  FileText,
  CodeXml,
  Film,
  Music2,
  Archive,
  HardDrive,
  CloudUpload,
  FolderPlus,
  FilePlus2,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Menu,
  Search,
  Languages,
  LayoutGrid,
  List,
  ArrowDownWideNarrow,
  X,
  Download,
  Info,
  RotateCcw,
  Pencil,
  FolderInput,
  ExternalLink,
  LogIn,
  LogOut,
  KeyRound,
  Check,
  LoaderCircle,
  RefreshCw,
  Eye,
  EyeOff,
  FolderOpen,
  LockKeyhole,
  ArrowUp,
  FolderOutput,
} from '@lucide/vue'
import {
  api,
  demo,
  items,
  initial,
  capacity,
  total,
  lookup,
  kind,
  ext,
  icon,
  children,
  ancestors,
  size,
  date,
  content,
  download,
  refresh,
  write,
  act,
  loadDemo,
} from './drive'
import { t, lang, setLanguage, errorText } from './i18n'
import Preview from './Preview.vue'
import Thumb from './Thumb.vue'

const nav = { home: Folder, recent: Clock3, stars: Star, trash: Trash2 }
const categories = {
  image: Image,
  document: FileText,
  code: CodeXml,
  video: Film,
  audio: Music2,
  archive: Archive,
}
const section = ref('home'),
  parent = ref(''),
  query = ref(''),
  search = ref(),
  drawer = ref(false),
  view = ref(localStorage.getItem('view') || 'grid')
const sort = ref('latest'),
  menu = ref(''),
  anchor = ref({}),
  target = ref(),
  modal = ref(),
  dialog = ref(''),
  preview = ref(null)
const entry = ref(''),
  destination = ref(''),
  password = ref(''),
  pass = ref(''),
  repeat = ref(''),
  showPass = ref(false)
const picker = ref(),
  busy = ref(false),
  uploading = ref(''),
  toast = ref(''),
  failure = ref(''),
  drag = ref(0),
  restoring = ref(localStorage.getItem('private') === 'yes')
const messageTimer = ref()
const zipFolder = shallowRef(null)
const zipBusy = ref(false)
const archiveOf = (dir) => (dir?.members ? dir : dir?.archive)
const zipRoot = computed(() => archiveOf(zipFolder.value))
const childCount = (i) => i.entries?.length ?? children(i.id).length
let navigation = 0
if (!restoring.value) loadDemo()

const searching = computed(() => query.value.trim().length > 0)
const trail = computed(() => {
  const dir = zipFolder.value || lookup.value.get(parent.value)
  return dir ? [...ancestors(dir), dir] : []
})
const title = computed(() => (searching.value ? 'results' : section.value))
const trash = computed(() => section.value === 'trash')
const visible = computed(() => {
  const q = query.value.trim().toLowerCase()
  const pool = zipFolder.value ? (q ? zipRoot.value.members : zipFolder.value.entries) : items.value
  const filtered = pool.filter((i) => {
    if (zipFolder.value) return i.name.toLowerCase().includes(q)
    if (trash.value) return i.trashed && i.name.toLowerCase().includes(q)
    if (i.trashed || ancestors(i).some((p) => p.trashed)) return false
    if (q) return i.name.toLowerCase().includes(q)
    if (section.value === 'home') return i.parent === parent.value
    if (section.value === 'stars') return i.star
    if (section.value === 'recent') return !i.folder
    return kind(i) === section.value
  })
  return filtered.sort((a, b) => {
    if (sort.value === 'alpha') return a.name.localeCompare(b.name)
    if (sort.value === 'biggest') return b.size - a.size
    return a.modified.localeCompare(b.modified) * (sort.value === 'oldest' ? 1 : -1)
  })
})
const folders = computed(() => visible.value.filter((i) => i.folder))
const files = computed(() => visible.value.filter((i) => !i.folder))
const destinations = computed(() =>
  items.value.filter(
    (i) =>
      i.folder &&
      !i.trashed &&
      i !== target.value &&
      !ancestors(i).some((a) => a.trashed || a === target.value),
  ),
)
const actions = computed(() => {
  if (trash.value)
    return [
      ['restore', RotateCcw],
      ['purge', Trash2],
    ]
  const result = [
    ['open', ExternalLink],
    ['details', Info],
  ]
  if (!target.value?.folder) result.push(['download', Download])
  if (zipFolder.value) {
    if (!target.value?.folder) result.push(['extract', FolderOutput])
    return result
  }
  return [
    ...result,
    [target.value?.star ? 'unstar' : 'star', Star],
    ['rename', Pencil],
    ['move', FolderInput],
    ['bin', Trash2],
  ]
})
function notify(s) {
  clearTimeout(messageTimer.value)
  toast.value = s
  messageTimer.value = setTimeout(() => (toast.value = ''), 3600)
}
function closeZips(keep) {
  let root = zipRoot.value
  while (root && root !== keep) {
    root.close()
    root = root.archive
  }
  target.value = null
}
function navigate(where = 'home', id = '', zip = null) {
  navigation++
  closeZips(archiveOf(zip))
  zipFolder.value = zip
  parent.value = id
  section.value = where
  query.value = ''
  drawer.value = false
  menu.value = ''
  window.scrollTo({ top: 0 })
}
function visit(dir) {
  if (dir?.entries) navigate('home', parent.value, dir)
  else navigate('home', dir?.id || '')
}
function up() {
  if (searching.value) query.value = ''
  else visit(trail.value.at(-2))
}
async function enterZip(item) {
  if (zipRoot.value?.depth >= 3) throw Error('zipNested')
  const start = navigation
  zipBusy.value = true
  try {
    const [{ readZip }, blob] = await Promise.all([import('./zip'), content(item)])
    if (start !== navigation) return
    const zip = await readZip(item, blob)
    if (start !== navigation) return zip.close()
    if (!zipFolder.value) parent.value = item.parent
    zipFolder.value = zip
    target.value = null
    section.value = 'home'
    query.value = ''
    window.scrollTo({ top: 0 })
  } finally {
    zipBusy.value = false
  }
}
function open(i) {
  menu.value = ''
  if (trash.value) return show('restore', i)
  if (i.folder) visit(i)
  else if (ext(i) === 'zip') perform(() => enterZip(i))
  else preview.value = { item: i, mode: 'preview' }
}
function show(which, item = null) {
  target.value = item
  menu.value = ''
  drawer.value = false
  dialog.value = which
  failure.value = ''
  entry.value = ['rename', 'extract'].includes(which) ? item.name : which === 'newFile' ? 'notas.md' : ''
  destination.value = which === 'extract' ? parent.value : item?.parent || ''
  pass.value = repeat.value = password.value = ''
  showPass.value = false
  nextTick(() => {
    modal.value?.showModal()
    modal.value?.querySelector('input')?.select()
  })
}
function dismiss() {
  if (busy.value) return
  modal.value?.close()
  dialog.value = ''
  failure.value = ''
  password.value = pass.value = repeat.value = ''
}
function report(err) {
  const msg = errorText(err)
  if (dialog.value) failure.value = msg
  else notify(msg)
}
async function perform(operation) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try {
    await operation()
  } catch (e) {
    report(e)
  } finally {
    busy.value = false
  }
}
function popup(event, name, item = null) {
  if (menu.value === name && target.value === item) {
    menu.value = ''
    return
  }
  target.value = item
  const rect = event.currentTarget.getBoundingClientRect()
  const w = name === 'account' ? 244 : 210
  const h = name === 'actions' ? 319 : name === 'account' ? 204 : 180
  const pos = event.type === 'contextmenu' ? event.clientX + w : rect.right
  const y = event.type === 'contextmenu' ? event.clientY : rect.bottom
  anchor.value = {
    width: w + 'px',
    left: Math.max(8, Math.min(innerWidth - w - 10, pos - w)) + 'px',
    top: Math.max(8, Math.min(innerHeight - h - 8, y + 7)) + 'px',
  }
  menu.value = name
}
function setView(mode) {
  view.value = mode
  localStorage.setItem('view', mode)
}
function toggleStar(i) {
  menu.value = ''
  return perform(() => act(i, 'star'))
}
async function action(op, i) {
  menu.value = ''
  if (op === 'open') return open(i)
  if (op === 'details') {
    preview.value = { item: i, mode: op }
    return
  }
  if (op === 'download') return perform(async () => download(await content(i), i.name))
  if (['star', 'unstar'].includes(op)) return toggleStar(i)
  if (op === 'bin')
    return perform(async () => {
      await act(i, 'trash')
      notify(t('trashed'))
    })
  return show(op, i)
}
function submit() {
  const op = dialog.value
  perform(async () => {
    let msg = '',
      created
    if (op === 'login' || op === 'change') {
      if (op === 'change' && pass.value !== repeat.value) throw Error('mismatch')
      const result = await api(op === 'login' ? 'login' : 'password', 'POST', {
        password: password.value,
        ...(op === 'change' ? { new: pass.value } : {}),
      })
      localStorage.setItem('private', 'yes')
      await refresh()
      navigate()
      if (result.initial) {
        dialog.value = 'change'
        showPass.value = false
        nextTick(() => modal.value?.querySelector('input[name="new"]')?.focus())
        return
      }
      if (op === 'change') msg = 'saved'
    } else if (op === 'extract') {
      const data = await content(target.value)
      await write(entry.value, destination.value, data)
      msg = 'extracted'
    } else if (op === 'newFolder' || op === 'newFile') {
      created = await write(
        entry.value,
        parent.value,
        op === 'newFile' ? new Blob([''], { type: 'text/plain' }) : null,
      )
      navigate('home', parent.value)
    } else {
      await act(target.value, op, op === 'move' ? destination.value : entry.value)
      msg = { rename: 'saved', move: 'moved', restore: 'restored', purge: 'deleted' }[op]
    }
    busy.value = false
    dismiss()
    if (created && !created.folder) preview.value = { item: created, mode: 'edit' }
    if (msg) notify(t(msg))
  })
}
function leave() {
  menu.value = ''
  perform(async () => {
    if (!demo.value || restoring.value) await api('logout', 'POST', {})
    localStorage.removeItem('private')
    restoring.value = false
    loadDemo()
    navigate()
  })
}
async function reload() {
  if (demo.value && !restoring.value) return
  try {
    await refresh()
    if (parent.value && !lookup.value.has(parent.value)) navigate()
    restoring.value = false
    failure.value = ''
    if (initial.value) show('change')
    else notify(t('updated'))
  } catch (e) {
    if (e.message === 'session') {
      restoring.value = false
      localStorage.removeItem('private')
      loadDemo()
      navigate()
      show('login')
      failure.value = t('session')
    } else report(e)
  }
}
function dropped(event) {
  drag.value = 0
  upload(event.dataTransfer.files)
}
function picked(event) {
  upload(event.target.files)
  event.target.value = ''
}
function selectOption(key) {
  if (menu.value === 'lang') setLanguage(key)
  else sort.value = key
  menu.value = ''
}
async function upload(list) {
  if (zipFolder.value) return notify(t('zipReadonly'))
  if (!list?.length || busy.value || preview.value || dialog.value || restoring.value) return
  const filesToSend = Array.from(list)
  const folder = parent.value
  busy.value = true
  drawer.value = false
  menu.value = ''
  let failed = []
  for (const [index, file] of filesToSend.entries()) {
    uploading.value = index + 1 + ' / ' + filesToSend.length + '   ' + file.name
    try {
      await write(file.name, folder, file)
    } catch (e) {
      failed.push(file.name + ' · ' + errorText(e))
    }
  }
  uploading.value = ''
  busy.value = false
  navigate('home', folder)
  notify(failed.length ? failed.join(' · ') : t('uploaded') + (demo.value ? ' · ' + t('demoOnly') : ''))
}
function keydown(e) {
  if (dialog.value || preview.value) return
  if (e.key === 'Escape') {
    if (zipFolder.value && !drawer.value && !menu.value && document.activeElement !== search.value) up()
    menu.value = ''
    drawer.value = false
    if (document.activeElement === search.value) search.value.blur()
  }
  if (
    (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) &&
    document.activeElement !== search.value
  ) {
    e.preventDefault()
    search.value?.focus()
  }
}
const closeMenu = () => (menu.value = '')
onMounted(() => {
  if (restoring.value) reload()
  else if (location.hash === '#acceso') show('login')
  if (location.hash === '#acceso') history.replaceState(null, '', location.pathname)
  window.addEventListener('keydown', keydown)
  window.addEventListener('scroll', closeMenu)
  window.addEventListener('resize', closeMenu)
})
onBeforeUnmount(() => {
  closeZips()
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('scroll', closeMenu)
  window.removeEventListener('resize', closeMenu)
})
</script>

<template>
  <div
    class="app"
    :class="{ digimoji: lang === 'digi' }"
    @click="menu = ''"
    @dragover.prevent
    @dragenter.prevent="drag++"
    @dragleave.prevent="drag = Math.max(0, drag - 1)"
    @drop.prevent="dropped"
  >
    <div v-if="drawer" class="veil" @click="drawer = false"></div>
    <aside class="sidebar" :class="{ drawer }">
      <button class="brand" @click="navigate()">
        <img src="/nube.svg" alt="" /><T text="Cloude " /><T class="brandZeth" text="Zeth" />
      </button>
      <nav>
        <button
          v-for="(ic, k) in nav"
          :key="k"
          :class="{ selected: section === k && !searching }"
          @click="navigate(k)"
        >
          <component :is="ic" /><T :k="k" />
        </button>
        <div class="navTitle"><T k="categories" /></div>
        <button
          v-for="(ic, k) in categories"
          :key="k"
          :class="{ selected: section === k && !searching }"
          @click="navigate(k)"
        >
          <component :is="ic" /><T :k="k" />
        </button>
      </nav>
      <div class="usage">
        <div><HardDrive /><T k="used" /></div>
        <div class="progress">
          <i :style="{ width: Math.min(100, (total / capacity) * 100) + '%' }"></i>
        </div>
        <small><T :text="size(total)" /> <T k="of" /> <T :text="size(capacity)" /></small>
      </div>
    </aside>
    <main>
      <header class="top">
        <button class="iconBtn mobile" @click="drawer = true" aria-label="Menu"><Menu /></button>
        <label class="search">
          <Search /><input
            ref="search"
            v-model="query"
            :aria-label="t(zipFolder ? 'zipSearch' : 'search')"
            autocomplete="off"
          />
          <span v-if="!query" class="placeholder"><T :k="zipFolder ? 'zipSearch' : 'search'" /></span>
          <button v-if="query" :title="t('clear')" class="iconBtn" @click="query = ''"><X /></button>
          <kbd v-else>/</kbd>
        </label>
        <div class="tools">
          <button class="language" :aria-label="t('language')" @click.stop="popup($event, 'lang')">
            <Languages /><T :text="lang === 'digi' ? 'DG' : lang.toUpperCase()" /><ChevronDown />
          </button>
          <div class="divider"></div>
          <button
            v-if="demo && !restoring"
            class="demoLabel"
            :title="t('temporary')"
            @click.stop="popup($event, 'account')"
          >
            <i></i><T k="demo" />
          </button>
          <button
            class="profile"
            @click.stop="demo && !restoring ? show('login') : popup($event, 'account')"
            :aria-label="t(demo ? 'enter' : 'account')"
          >
            <template v-if="demo && !restoring"><LogIn /><T k="enter" /></template>
            <template v-else
              ><b><T text="ZA" /></b><T text="Zeth Álvarez" /><ChevronDown
            /></template>
          </button>
        </div>
      </header>

      <section v-if="restoring" class="empty">
        <template v-if="failure"
          ><p>{{ failure }}</p>
          <button class="btn" @click="reload"><T k="retry" /></button
          ><button class="btn" @click="leave"><T k="exit" /></button
        ></template>
        <template v-else><LoaderCircle class="spin" /><T k="loading" /></template>
      </section>
      <section v-else class="workspace">
        <div class="intro">
          <h1 v-if="!trail.length || (searching && !zipFolder)">
            <T :k="title" /><button v-if="demo" class="miniDemo" @click.stop="popup($event, 'account')">
              <T text="Demo" />
            </button>
          </h1>
          <div v-else class="crumbs">
            <button
              v-if="zipFolder"
              class="iconBtn zipUp"
              :title="t('zipUp')"
              :aria-label="t('zipUp')"
              @click="up"
            >
              <ArrowUp />
            </button>
            <button @click="navigate()"><T k="home" /></button>
            <template v-for="i in trail" :key="i.id"
              ><ChevronRight /><button @click="visit(i)"><T :text="i.name" /></button
            ></template>
          </div>
          <div class="buttons archiveTools" v-if="zipFolder">
            <span class="readonly"><LockKeyhole :size="14" /><T k="zipReadonly" /></span>
            <button class="btn" @click="action('download', zipRoot)">
              <Download /><T k="zipDownload" />
            </button>
          </div>
          <div class="buttons" v-else-if="!trash">
            <button class="btn" @click="show('newFolder')"><FolderPlus /><T k="newFolder" /></button>
            <button class="btn primary" :disabled="busy" @click="picker.click()" :title="t('limit')">
              <CloudUpload /><T k="upload" />
            </button>
          </div>
          <input type="file" multiple hidden ref="picker" @change="picked" />
        </div>

        <template v-if="folders.length">
          <div class="heading">
            <h2>
              <T k="folders" /><span><T :text="folders.length" /></span>
            </h2>
          </div>
          <div class="cards folderGrid">
            <div
              v-for="f in folders"
              :key="f.id"
              class="folderCard"
              @contextmenu.prevent.stop="popup($event, 'actions', f)"
            >
              <button class="stretch" @click="open(f)" :title="f.name">
                <svg class="folderArt" viewBox="0 0 56 46" fill="none" aria-hidden="true">
                  <defs>
                    <linearGradient :id="'back' + f.id" x1="0" x2="0.4" y1="0" y2="1">
                      <stop stop-color="#E2BFFF" />
                      <stop offset="1" stop-color="#8542C1" />
                    </linearGradient>
                    <linearGradient :id="'front' + f.id" x1=".05" x2=".85" y1="0" y2="1">
                      <stop stop-color="#D4A5FF" />
                      <stop offset=".55" stop-color="#AC6DE7" />
                      <stop offset="1" stop-color="#7840B4" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M2 9a6 6 0 0 1 6-6h11c6 0 6 6 11 6h16q6 0 6 6v20q0 7-6 7H9a7 7 0 0 1-7-7Z"
                    :fill="'url(#back' + f.id + ')'"
                  />
                  <rect x="6" y="12" width="43" height="22" rx="4" fill="#ECD8FF" />
                  <path
                    d="M2 20a5 5 0 0 1 5-5h42q6 0 5 6l-2 15q-1 7-8 7H11q-7 0-8-7Z"
                    :fill="'url(#front' + f.id + ')'"
                  />
                  <path d="M4 17q1-2 5-2h39q4 0 5 3" stroke="#F4DAFF" opacity=".7" />
                </svg>
                <span class="label"
                  ><strong><T :text="f.name" /></strong
                  ><small
                    ><T :text="childCount(f)" />{{ ' ' }}<T :k="childCount(f) === 1 ? 'element' : 'elements'" /></small
                ></span>
              </button>
              <button
                class="iconBtn more"
                :aria-label="t('actions') + ' ' + f.name"
                @click.stop="popup($event, 'actions', f)"
              >
                <MoreHorizontal />
              </button>
            </div>
          </div>
        </template>
        <div class="heading fileHeading">
          <h2>
            <T k="files" /><span><T :text="files.length" /></span>
          </h2>
          <div class="controls">
            <button
              v-if="!trash && !zipFolder"
              class="iconBtn"
              :aria-label="t('newFile')"
              :title="t('newFile')"
              @click="show('newFile')"
            >
              <FilePlus2 />
            </button>
            <button v-if="!demo && !zipFolder" class="iconBtn" :title="t('refresh')" @click="reload">
              <RefreshCw />
            </button>
            <button class="sort" :title="t('sort')" @click.stop="popup($event, 'sort')">
              <ArrowDownWideNarrow /><T :k="sort" /><ChevronDown />
            </button>
            <div class="segmented">
              <button
                v-for="(ic, key) in { grid: LayoutGrid, list: List }"
                class="iconBtn"
                :class="{ active: view === key }"
                :title="t(key)"
                :aria-label="t(key)"
                :key="key"
                @click="setView(key)"
              >
                <component :is="ic" />
              </button>
            </div>
          </div>
        </div>
        <div v-if="!visible.length" class="empty">
          <FolderOpen :size="48" />
          <h3>
            <T :k="searching ? 'noMatch' : trash ? 'emptyTrash' : section === 'home' ? 'empty' : 'blank'" />
          </h3>
          <p v-if="section === 'home' && !searching && !zipFolder"><T k="hint" /></p>
        </div>
        <div v-else-if="files.length" :class="view === 'grid' ? 'cards' : 'table'">
          <div v-if="view === 'list'" class="columns"><T k="name" /><T k="modified" /><T k="size" /></div>
          <div
            v-for="f in files"
            :key="f.id"
            class="fileCard"
            @contextmenu.prevent.stop="popup($event, 'actions', f)"
          >
            <button class="stretch" :title="f.name" @click="open(f)">
              <Thumb v-if="view === 'grid'" :key="f.version" :item="f" />
              <span class="fileName">
                <component :is="icon(f)" :class="['fileIcon', kind(f), ext(f) === 'pdf' ? 'pdf' : '']" />
                <span class="label"
                  ><strong><T :text="f.name" /></strong
                  ><small v-if="view === 'grid'"
                    ><T :text="size(f.size)" /> <i>·</i> <T :text="date(f.modified)" /></small
                ></span>
              </span>
              <template v-if="view === 'list'"
                ><small><T :text="date(f.modified)" /></small><small><T :text="size(f.size)" /></small
              ></template>
            </button>
            <button
              v-if="!trash && !zipFolder"
              class="iconBtn favorite"
              :class="{ starred: f.star }"
              :aria-label="t(f.star ? 'unstar' : 'star') + ' ' + f.name"
              @click="toggleStar(f)"
            >
              <Star />
            </button>
            <LockKeyhole v-if="f.locked" class="zipLock" :size="16" />
            <button
              class="iconBtn more"
              :aria-label="t('actions') + ' ' + f.name"
              @click.stop="popup($event, 'actions', f)"
            >
              <MoreHorizontal />
            </button>
          </div>
        </div>
      </section>
    </main>

    <div v-if="menu" class="popup" :style="anchor" @click.stop>
      <template v-if="menu === 'actions'">
        <button
          v-for="[k, ic] in actions"
          :key="k"
          :class="{ danger: ['purge', 'bin'].includes(k) }"
          @click="action(k, target)"
        >
          <component :is="ic" /><T :k="k" />
        </button>
      </template>
      <template v-if="menu === 'lang'">
        <button
          v-for="(label, k) in { es: 'Español', en: 'English', digi: 'Digimoji' }"
          :key="k"
          :title="label"
          @click="selectOption(k)"
        >
          {{ label }} <span v-if="k === 'digi'" class="digi">A B C</span><Check v-if="lang === k" />
        </button>
      </template>
      <template v-if="menu === 'sort'">
        <button v-for="k in ['latest', 'oldest', 'alpha', 'biggest']" :key="k" @click="selectOption(k)">
          <T :k="k" /><Check v-if="sort === k" />
        </button>
      </template>
      <template v-if="menu === 'account'">
        <p>{{ t(demo ? 'temporary' : 'account') }}</p>
        <button @click="show(demo ? 'login' : 'change')">
          <KeyRound /><T :k="demo ? 'enter' : 'change'" />
        </button>
        <button @click="leave">
          <RotateCcw v-if="demo" /><LogOut v-else /><T :k="demo ? 'reset' : 'exit'" />
        </button>
      </template>
    </div>

    <dialog ref="modal" class="formDialog" @cancel.prevent="dismiss" @click.self="dismiss">
      <form v-if="dialog" @submit.prevent="submit">
        <div class="dialogHead">
          <LockKeyhole v-if="['login', 'change'].includes(dialog)" /><strong
            ><T :k="dialog === 'login' ? 'enter' : dialog" /></strong
          ><button type="button" class="iconBtn" :title="t('close')" @click="dismiss"><X /></button>
        </div>
        <div class="fields">
          <template v-if="['login', 'change'].includes(dialog)">
            <p v-if="dialog === 'login' || initial">{{ t(dialog === 'login' ? 'private' : 'initial') }}</p>
            <input name="username" value="Zeth" autocomplete="username" hidden />
            <label
              >{{ t('password')
              }}<span class="passBox">
                <input
                  name="password"
                  required
                  maxlength="256"
                  :type="showPass ? 'text' : 'password'"
                  v-model="password"
                  autocomplete="current-password"
                />
                <button
                  type="button"
                  class="iconBtn"
                  aria-label="Mostrar / ocultar"
                  @click="showPass = !showPass"
                >
                  <EyeOff v-if="showPass" /><Eye v-else />
                </button> </span
            ></label>
            <template v-if="dialog === 'change'">
              <label
                >{{ t('newPass')
                }}<input
                  name="new"
                  required
                  minlength="12"
                  maxlength="256"
                  type="password"
                  v-model="pass"
                  autocomplete="new-password"
              /></label>
              <label
                >{{ t('confirmPass')
                }}<input required type="password" v-model="repeat" autocomplete="new-password"
              /></label>
            </template>
          </template>
          <template v-else-if="['purge', 'restore'].includes(dialog)"
            ><strong><T :text="target?.name" /></strong>
            <p v-if="dialog === 'purge'"><T k="irreversible" /></p
          ></template>
          <template v-else-if="dialog === 'move' || dialog === 'extract'">
            <label v-if="dialog === 'extract'"
              >{{ t('name') }}<input v-model="entry" maxlength="200" required
            /></label>
            <label
              >{{ t('location') }}
              <select v-model="destination">
                <option value="">{{ t('home') }}</option>
                <option v-for="f in destinations" :key="f.id" :value="f.id">
                  {{ [...ancestors(f), f].map((i) => i.name).join(' / ') }}
                </option>
              </select>
            </label>
            <p v-if="dialog === 'extract'">{{ t('changedCopy') }}</p>
          </template>
          <label v-else>{{ t('name') }}<input v-model="entry" maxlength="200" required /></label>
          <p v-if="demo && dialog !== 'login'" class="muted">{{ t('temporary') }}</p>
          <p v-if="failure" class="error" role="alert">{{ failure }}</p>
        </div>
        <div class="formActions">
          <button type="button" class="btn" @click="dismiss"><T k="cancel" /></button>
          <button class="btn primary" :disabled="busy">
            <LoaderCircle v-if="busy" class="spin" /><T
              :k="
                busy
                  ? 'loading'
                  : dialog === 'login'
                    ? 'enter'
                    : dialog.startsWith('new')
                      ? 'create'
                      : ['rename', 'change'].includes(dialog)
                        ? 'save'
                        : dialog
              "
            />
          </button>
        </div>
      </form>
    </dialog>
    <Preview v-if="preview" v-bind="preview" @close="preview = null" @message="notify" />
    <div class="toast" role="status" v-if="toast || uploading || zipBusy">
      <LoaderCircle v-if="uploading || zipBusy" class="spin" />{{
        zipBusy ? t('zipLoading') : uploading || toast
      }}
    </div>
    <div class="drop" v-if="drag > 0">
      <CloudUpload :size="58" />
      <h2><T :k="zipFolder ? 'zipReadonly' : 'drop'" /></h2>
      <p v-if="!zipFolder">{{ t('limit') }}</p>
    </div>
  </div>
</template>
