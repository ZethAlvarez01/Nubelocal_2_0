import { BlobReader, ZipReader } from '@zip.js/zip.js/lib/zip-core-native.js'
import { markRaw } from 'vue'

const MAX_BYTES = 90 * 1024 * 1024
const MAX_ENTRIES = 5000
const MAX_DEPTH = 48

const mimeTypes = {
  __proto__: null,
  txt: 'text/plain',
  md: 'text/markdown',
  py: 'text/x-python',
  json: 'application/json',
  js: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  csv: 'text/csv',
  xml: 'application/xml',
  pdf: 'application/pdf',
  zip: 'application/zip',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
}

function pathParts(entry) {
  const path = entry.filename.replaceAll('\\', '/')
  if (entry.symlink || /^[A-Za-z]:|^\/|[\u0000-\u001f\u007f]/.test(path)) throw Error('zipPath')
  const parts = path.split('/').filter((part) => part && part !== '.')
  if (parts.includes('..') || (!parts.length && !entry.directory)) throw Error('zipPath')
  if (parts.length > MAX_DEPTH || path.length > 4096) throw Error('zipLimit')
  return parts
}

function timestamp(value, fallback) {
  return Number.isFinite(value?.getTime()) ? value.toISOString() : fallback
}

// Read a single member on demand. Bound actual output as well as the declared size.
async function unpack(entry, mime) {
  if (entry.encrypted) throw Error('zipLocked')
  if (entry.uncompressedSize > MAX_BYTES) throw Error('zipBig')
  const chunks = []
  let size = 0
  const output = new WritableStream({
    write(chunk) {
      size += chunk.byteLength
      if (size > MAX_BYTES || size > entry.uncompressedSize) throw Error('zipBig')
      chunks.push(chunk)
    },
  })
  try {
    await entry.getData(output, { checkSignature: true, useWebWorkers: false })
    if (size !== entry.uncompressedSize) throw Error('zipInvalid')
    return new Blob(chunks, { type: mime })
  } catch (error) {
    throw Error(error.message === 'zipBig' ? 'zipBig' : 'zipInvalid')
  }
}

// These objects only live in the browser. They never enter the drive catalog.
export async function readZip(source, blob) {
  const reader = new ZipReader(new BlobReader(blob), { useWebWorkers: false })
  const root = markRaw({
    ...source,
    entries: [],
    members: [],
    depth: (source.archive?.depth || 0) + 1,
    close: () => reader.close(),
  })
  const paths = new Map()
  let count = 0
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      if (++count > MAX_ENTRIES) throw Error('zipLimit')
      const parts = pathParts(entry)
      let dir = root
      let path = ''
      for (const [index, name] of parts.entries()) {
        path += '/' + name
        const last = index === parts.length - 1
        const folder = !last || entry.directory
        let node = paths.get(path)
        if (node && (!node.folder || !folder)) throw Error('zipPath')
        if (!node) {
          if (paths.size >= MAX_ENTRIES) throw Error('zipLimit')
          node = markRaw({
            id: 'zip-' + root.id + '-' + paths.size,
            name,
            folder,
            zipParent: dir,
            archive: root,
            modified: source.modified,
            entries: folder ? [] : undefined,
            size: 0,
          })
          dir.entries.push(node)
          root.members.push(node)
          paths.set(path, node)
        }
        if (last) {
          node.modified = timestamp(entry.lastModDate, source.modified)
          node.created = timestamp(entry.creationDate, null)
          if (!folder) {
            const mime = mimeTypes[name.split('.').pop().toLowerCase()] || 'application/octet-stream'
            Object.assign(node, {
              mime,
              size: entry.uncompressedSize,
              packed: entry.compressedSize,
              locked: entry.encrypted,
              read: () => unpack(entry, mime),
            })
          }
        }
        dir = node
      }
    }
    return root
  } catch (error) {
    await reader.close()
    throw Error(['zipPath', 'zipLimit'].includes(error.message) ? error.message : 'zipInvalid')
  }
}
