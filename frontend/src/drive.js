import { computed, ref } from 'vue'
import { lang } from './i18n'
import {
  File,
  FileText,
  FileCode2,
  FileImage,
  FileMusic,
  FileVideo,
  FileArchive,
  Folder,
} from '@lucide/vue'

export const items = ref([])
export const demo = ref(true)
export const capacity = ref(5e9)
export const initial = ref(false)
export const lookup = computed(() => new Map(items.value.map((i) => [i.id, i])))
export const total = computed(() => items.value.reduce((n, i) => n + i.size, 0))
const blobs = new Map()
const code =
  'py js mjs ts tsx jsx vue css scss less json jsonl yaml yml toml xml html htm sh bash ps1 sql java kotlin kt swift rb go rs php c cpp h cs dart r lua graphql dockerfile gitignore env ini log ipynb bat'.split(
    ' ',
  )
const docs = 'txt md csv tsv mdx pdf xlsx doc docx xls ppt pptx rtf odt'.split(' ')
const image = 'png gif jpg jpeg webp avif bmp'.split(' ')
const video = 'mp4 webm mov m4v'.split(' ')
const audio = 'mp3 wav flac aac m4a ogg'.split(' ')
const archive = 'zip tar 7z rar gz bz2 tgz'.split(' ')
export const ext = (i) => i.name.split('.').pop().toLowerCase()
export const kind = (i) => {
  if (i.folder) return 'folder'
  const e = ext(i)
  return (
    Object.entries({ image, video, audio, code, document: docs, archive }).find(([, list]) =>
      list.includes(e),
    )?.[0] || 'other'
  )
}
export const textual = (i) =>
  i.size <= 1024 * 1024 &&
  (kind(i) === 'code' ||
    ['txt', 'md', 'csv', 'tsv', 'mdx', 'svg'].includes(ext(i)) ||
    i.mime?.startsWith('text/'))
export const icon = (i) =>
  ({
    image: FileImage,
    code: FileCode2,
    document: FileText,
    video: FileVideo,
    audio: FileMusic,
    archive: FileArchive,
    folder: Folder,
    other: File,
  })[kind(i)]
export function size(n) {
  if (!n) return '0 B'
  const p = Math.min(3, Math.floor(Math.log10(n) / 3))
  return Number((n / 1000 ** p).toFixed(1)) + ' ' + ['B', 'KB', 'MB', 'GB'][p]
}
export function date(iso, full = false) {
  const options = full
    ? { dateStyle: 'medium', timeStyle: 'medium' }
    : { day: 'numeric', month: 'short', year: 'numeric' }
  return new Intl.DateTimeFormat(lang.value === 'en' ? 'en-US' : 'es-MX', options).format(new Date(iso))
}
export function ancestors(i) {
  const chain = []
  while (i?.zipParent || i?.parent) {
    i = i.zipParent || lookup.value.get(i.parent)
    if (i) chain.unshift(i)
  }
  return chain
}
export function children(id) {
  return items.value.filter((i) => i.parent === id && !i.trashed)
}
export async function sha(blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
export async function api(path, method = 'GET', data, headers = {}) {
  const binary = data instanceof Blob
  const res = await fetch('/api/' + path, {
    method,
    cache: 'no-store',
    headers: {
      'X-Nube': '1',
      ...(data
        ? { 'Content-Type': binary ? data.type || 'application/octet-stream' : 'application/json' }
        : {}),
      ...headers,
    },
    body: binary ? data : JSON.stringify(data),
  })
  if (!res.ok) throw Error((await res.json().catch(() => ({}))).detail || 'unavailable')
  if (path.endsWith('/content')) return res.blob()
  return res.json()
}

export async function refresh() {
  const state = await api('files')
  items.value = state.items
  capacity.value = state.capacity
  initial.value = state.initial
  demo.value = false
  blobs.clear()
}
export async function content(i) {
  if (i.zipParent) return i.read()
  if (!demo.value) return api('files/' + i.id + '/content')
  if (blobs.has(i.id)) return blobs.get(i.id)
  const response = await fetch(i.src)
  if (!response.ok) throw Error('missing')
  return response.blob()
}
export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function validate(name, parent, id) {
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    /[\\/\u0000-\u001f]/.test(name) ||
    new Blob([name]).size > 255
  )
    throw Error('badName')
  if (children(parent).some((i) => i.id !== id && i.name.toLowerCase() === name.toLowerCase()))
    throw Error('duplicate')
}
const now = () => new Date().toISOString()
export async function write(name, parent, blob = null, old = null) {
  if (old?.zipParent) throw Error('zipReadonly')
  name = name.trim()
  validate(name, parent, old?.id)
  if (blob?.size > 90 * 1024 * 1024) throw Error('large')
  const hash = blob && (await sha(blob))
  let result
  if (demo.value) {
    if (total.value + (blob?.size || 0) - (old?.size || 0) > capacity.value) throw Error('quota')
    result = {
      name,
      parent,
      id: old?.id || crypto.randomUUID(),
      folder: !blob,
      size: blob?.size || 0,
      sha256: hash,
      version: (old?.version || 0) + 1,
      created: old?.created || now(),
      modified: now(),
      mime: blob?.type,
      star: old?.star || false,
      trashed: false,
    }
    if (blob) blobs.set(result.id, blob)
  } else if (!blob) result = await api('folders', 'POST', { name, parent })
  else
    result = await api(old ? 'files/' + old.id : 'files', old ? 'PUT' : 'POST', blob, {
      'x-sha256': hash,
      'x-name': encodeURIComponent(name),
      'x-parent': parent,
      'x-version': old?.version || 1,
    })
  if (old) Object.assign(old, result, { src: null, thumb: null, excerpt: null })
  else items.value.unshift(result)
  return old || lookup.value.get(result.id)
}
export async function act(item, op, value = '') {
  if (item.zipParent) throw Error('zipReadonly')
  if (op === 'purge') {
    if (!demo.value) await api('files/' + item.id, 'DELETE')
    const removed = new Set(
      items.value.filter((i) => i === item || ancestors(i).includes(item)).map((i) => i.id),
    )
    items.value = items.value.filter((i) => !removed.has(i.id))
    removed.forEach((id) => blobs.delete(id))
    return
  }
  if (!demo.value) {
    Object.assign(item, await api('files/' + item.id, 'PATCH', { op, value }))
    return
  }
  if (op === 'star') {
    item.star = !item.star
    return
  }
  if (op === 'rename') {
    validate(value.trim(), item.parent, item.id)
    item.name = value.trim()
  }
  if (op === 'move') {
    validate(item.name, value, item.id)
    item.parent = value
  }
  if (op === 'trash') item.trashed = true
  if (op === 'restore') {
    const parent = ancestors(item).some((i) => i.trashed) ? '' : item.parent
    validate(item.name, parent, item.id)
    item.parent = parent
    item.trashed = false
  }
  item.modified = now()
}

export function loadDemo() {
  demo.value = true
  initial.value = false
  capacity.value = 5e9
  blobs.clear()
  const data = []
  function add(name, src, bytes, mime, parent = '', star = false, thumb = null) {
    const id = 'demo-' + data.length
    const modified = new Date(Date.now() - data.length * 86400000).toISOString()
    const folder = !src
    const text = mime?.startsWith('text/') || mime === 'application/json'
    if (text) {
      const b = new Blob([src], { type: mime })
      bytes = b.size
      blobs.set(id, b)
    }
    data.push({
      id,
      name,
      parent,
      star,
      folder,
      modified,
      created: modified,
      size: bytes || 0,
      mime,
      src: folder || text ? null : '/demo/' + src,
      excerpt: text ? src : null,
      thumb,
      version: 1,
    })
    return id
  }
  const projects = add('Proyectos')
  const documents = add('Documentos')
  const gallery = add('Fotografía')
  const resources = add('Recursos')
  add('Monte Fuji.jpg', 'fuji.jpg', 82997, 'image/jpeg', '', true)
  const python = [
    'from fastapi import FastAPI',
    'from pathlib import Path',
    '',
    'app = FastAPI()',
    '',
    '@app.get("/files")',
    'def list_files():',
    '    root = Path("data")',
    '    return [p.name for p in root.iterdir()]',
    '',
  ].join('\n')
  add('main.py', python, 0, 'text/x-python')
  add(
    'Arquitectura API.pdf',
    'arquitectura.pdf',
    2731,
    'application/pdf',
    '',
    false,
    '/demo/arquitectura.png',
  )
  add('Aura violeta.jpg', 'aura.jpg', 93729, 'image/jpeg', '', true)
  add('Recursos.zip', 'recursos.zip', 173070, 'application/zip')
  add('Tokio.jpg', 'tokio.jpg', 860323, 'image/jpeg')
  const config = JSON.stringify(
    { name: 'cloude-zeth', version: '2.0.0', private: true, scripts: { dev: 'vite', build: 'vite build' } },
    null,
    2,
  )
  add('package.json', config, 0, 'application/json')
  add('Pacífico.jpg', 'mar.jpg', 302936, 'image/jpeg')
  add('api.py', python, 0, 'text/x-python', projects)
  add('config.json', config, 0, 'application/json', projects)
  add(
    'README.md',
    '# Cloude Zeth\n\n## Tareas\n\n- [x] Conectar la API\n- [ ] Revisar las fotos',
    0,
    'text/markdown',
    projects,
  )
  add('Guía.pdf', 'arquitectura.pdf', 2731, 'application/pdf', documents, false, '/demo/arquitectura.png')
  add('Notas.txt', 'Revisar las versiones y ordenar las carpetas.', 0, 'text/plain', documents)
  add('Japón.jpg', 'tokio.jpg', 860323, 'image/jpeg', gallery)
  add('Costa.jpg', 'mar.jpg', 302936, 'image/jpeg', gallery)
  add('Kit.zip', 'recursos.zip', 173070, 'application/zip', resources)
  items.value = data
}
