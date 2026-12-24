// The client never receives the Worker secret, a storage key or a bearer token.
const cookie = '__Host-nube'
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; sandbox",
}
const json = (value, status = 200, extra = {}) =>
  Response.json(value, { status, headers: { ...headers, ...extra } })
const fail = (detail, status = 400) => json({ detail }, status)
const sessionCookie = (token, ttl) =>
  cookie + '=' + token + '; Max-Age=' + ttl + '; Path=/; HttpOnly; Secure; SameSite=Strict'

async function collect(api, files) {
  for (let i = 0; i < 10; i++) {
    const keys = await api('/cleanup')
    if (!keys.length) return
    await files.delete(keys)
    if (!(await api('/cleanup', 'POST', { keys })).more) return
  }
}

async function handle(request, env, ctx) {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
  const path = url.pathname.slice(4)
  const method = request.method
  const length = Number(request.headers.get('content-length') || 0)
  if (
    method !== 'GET' &&
    (request.headers.get('origin') !== url.origin || request.headers.get('x-nube') !== '1')
  )
    return fail('origin', 403)
  const token = (request.headers.get('cookie') || '')
    .split(/;\s*/)
    .find((s) => s.startsWith(cookie + '='))
    ?.slice(cookie.length + 1)
  if (path === '/logout' && method === 'POST')
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) })
  if (path !== '/login' && !token) return fail('session', 401)
  if (!env.NUBE_KEY) return fail('unavailable', 503)

  async function api(route, verb = 'GET', body) {
    const response = await fetch(env.ORIGIN + '/api/nube' + route, {
      method: verb,
      redirect: 'manual',
      headers: {
        'X-Nube-Key': env.NUBE_KEY,
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (token || ''),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (response.status >= 300 && response.status < 400) throw fail('unavailable', 502)
    if (!response.ok) {
      const result = await response.json().catch(() => ({}))
      throw fail(typeof result.detail === 'string' ? result.detail : 'invalid', response.status)
    }
    return response.json()
  }

  const content = /^\/files\/[a-f0-9]{32}\/content$/.test(path)
  const item = /^\/files\/[a-f0-9]{32}$/.test(path)
  if (content && method === 'GET') {
    const obj = await api(path)
    const file = await env.FILES.get(obj.key)
    if (!file) return fail('missing', 404)
    return new Response(file.body, {
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(file.size),
        'Content-Disposition':
          "attachment; filename*=UTF-8''" + encodeURIComponent(obj.name).replace(/'/g, '%27'),
      },
    })
  }

  if ((path === '/files' && method === 'POST') || (item && method === 'PUT')) {
    if (length > 90 * 1024 * 1024) return fail('large', 413)
    const sha256 = request.headers.get('x-sha256')
    if (!/^[a-f0-9]{64}$/.test(sha256)) return fail('invalid')
    if (request.body && !request.headers.has('content-length')) return fail('invalid', 411)
    const name = item ? null : decodeURIComponent(request.headers.get('x-name') || '')
    await api('/session')
    const key = crypto.randomUUID().replaceAll('-', '')
    const obj = await env.FILES.put(key, request.body || new Uint8Array(), { sha256 })
    const data = {
      key,
      size: obj.size,
      sha256,
      mime: (request.headers.get('content-type') || 'application/octet-stream').split(';')[0],
    }
    if (item) data.version = Number(request.headers.get('x-version'))
    else {
      data.name = name
      data.parent = request.headers.get('x-parent') || ''
    }
    try {
      const result = await api(path, method, data)
      if (item) ctx.waitUntil(collect(api, env.FILES).catch(() => {}))
      return json(result)
    } catch (err) {
      // Never remove an object after a timeout with an unknown commit outcome.
      if (err instanceof Response && err.status >= 400 && err.status < 500) await env.FILES.delete(key)
      throw err
    }
  }

  if (length > 4096 || (['POST', 'PATCH'].includes(method) && !length)) return fail('invalid', 413)
  if (method === 'POST' && ['/login', '/password'].includes(path)) {
    const ip = request.headers.get('cf-connecting-ip') || 'local'
    if (!(await env.LOGIN.limit({ key: ip })).success) return fail('rate', 429)
    const result = await api(path, method, await request.json())
    return json({ initial: result.initial }, 200, { 'Set-Cookie': sessionCookie(result.token, result.ttl) })
  }
  if (path === '/files' && method === 'GET') return json(await api(path))
  if ((path === '/folders' && method === 'POST') || (item && method === 'PATCH'))
    return json(await api(path, method, await request.json()))
  if (item && method === 'DELETE') {
    const result = await api(path, method)
    await collect(api, env.FILES).catch(() => {})
    return json(result)
  }
  return fail('missing', 404)
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx)
    } catch (e) {
      if (e instanceof Response) return e
      if (e instanceof SyntaxError || e instanceof URIError) return fail('invalid')
      return fail('unavailable', 503)
    }
  },
}
