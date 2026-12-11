const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const FILE = 'legion-settings.json'
const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'

export const driveEnabled = !!CLIENT_ID

let gsi = null
let client = null
let token = null
let expires = 0

// вызывайте заранее (onMounted), чтобы popup открывался сразу по клику
export function preloadGsi() {
  gsi ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve()
    const s = Object.assign(document.createElement('script'), {
      src: 'https://accounts.google.com/gsi/client',
      async: true,
      onload: resolve,
      onerror: () => reject(new Error('GSI load failed')),
    })
    document.head.append(s)
  })
  return gsi
}

async function getToken() {
  if (token && Date.now() < expires - 60_000) return token
  if (!window.google?.accounts?.oauth2) await preloadGsi()
  
  return new Promise((resolve, reject) => {
    client ??= window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: () => {},
    })
    client.callback = (r) => {
      if (r.error) return reject(new Error(r.error))
      token = r.access_token
      expires = Date.now() + r.expires_in * 1000
      resolve(token)
    }
    client.error_callback = (e) => reject(new Error(e.type))
    client.requestAccessToken() // согласие покажет только в первый раз
  })
}

async function api(url, opts = {}, retry = true) {
  const res = await fetch(url, {
    ...opts,
    headers: { Authorization: `Bearer ${await getToken()}`, ...opts.headers },
  })
  if (res.status === 401 && retry) {
    token = null
    return api(url, opts, false)
  }
  if (!res.ok) throw new Error(`Drive ${res.status}`)
  return res
}

async function findFile() {
  const q = encodeURIComponent(`name='${FILE}'`)
  const res = await api(`${API}?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`)
  return (await res.json()).files[0]?.id ?? null
}

export async function driveRead() {
  const id = await findFile()
  return id ? (await api(`${API}/${id}?alt=media`)).text() : null
}

export async function driveWrite(text) {
  const id = await findFile()
  if (id) {
    await api(`${UPLOAD}/${id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: text,
    })
    return
  }
  const b = 'b' + Date.now()
  const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'] })
  await api(`${UPLOAD}?uploadType=multipart`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`,
  })
}
