import AsyncStorage from '@react-native-async-storage/async-storage'
import { cacheFresh, cacheRead, cacheWrite } from './cache'

export const SITE = 'https://bemiyonrav.tj'
const ACCESS = 'bemiyona_access'
const REFRESH = 'bemiyona_refresh'
const DEFAULT_TIMEOUT = 14000
const UPLOAD_TIMEOUT = 120000

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.code || body?.detail || 'error')
    this.status = status
    this.body = body || {}
    this.code = body?.code || body?.detail || 'error'
  }
}

export class NetworkError extends Error {
  constructor(message = 'network_error') {
    super(message)
    this.code = 'network_error'
    this.body = { code: 'network_error' }
  }
}

async function read(res) {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { detail: text }
  }
}

export async function saveSession(data) {
  await AsyncStorage.setItem(ACCESS, data.access)
  await AsyncStorage.setItem(REFRESH, data.refresh)
}

export async function clearSession() {
  await AsyncStorage.multiRemove([ACCESS, REFRESH])
}

export async function hasSession() {
  return Boolean(await AsyncStorage.getItem(ACCESS))
}

async function refreshToken() {
  const refresh = await AsyncStorage.getItem(REFRESH)
  if (!refresh) return false
  const res = await fetch(`${SITE}/api/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
  if (!res.ok) {
    await clearSession()
    return false
  }
  const data = await res.json()
  await AsyncStorage.setItem(ACCESS, data.access)
  if (data.refresh) await AsyncStorage.setItem(REFRESH, data.refresh)
  return true
}

function skipRefresh(path) {
  return /\/auth\/(refresh|request-code|verify)\//.test(path)
}

function sendXhr(url, method, headers, body, timeoutMs = UPLOAD_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    xhr.timeout = timeoutMs
    Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value))
    xhr.onload = () => resolve({
      status: xhr.status,
      ok: xhr.status >= 200 && xhr.status < 300,
      text: async () => xhr.responseText || '',
    })
    xhr.onerror = () => reject(new NetworkError('network_error'))
    xhr.ontimeout = () => reject(new NetworkError('network_error'))
    xhr.send(body)
  })
}

async function fetchWithTimeout(url, options, timeoutMs = DEFAULT_TIMEOUT) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null
  try {
    return await fetch(url, controller ? { ...options, signal: controller.signal } : options)
  } catch (err) {
    if (err?.name === 'AbortError' || /network request failed/i.test(String(err?.message || ''))) {
      throw new NetworkError('network_error')
    }
    throw err
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function api(path, { method = 'GET', body, form, auth = true, retry = true, timeout } = {}) {
  const headers = { Accept: 'application/json' }
  const token = auth ? await AsyncStorage.getItem(ACCESS) : null
  if (token) headers.Authorization = `Bearer ${token}`
  let payload
  if (form) payload = form
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const url = `${SITE}${path}`
  const wait = timeout ?? (form ? UPLOAD_TIMEOUT : DEFAULT_TIMEOUT)
  let res
  try {
    res = form
      ? await sendXhr(url, method, headers, payload, wait)
      : await fetchWithTimeout(url, { method, headers, body: payload }, wait)
  } catch (err) {
    if (err?.code === 'network_error') throw err
    throw new NetworkError('network_error')
  }
  if (res.status === 401 && auth && retry && !skipRefresh(path)) {
    const ok = await refreshToken()
    if (ok) return api(path, { method, body, form, auth, retry: false, timeout: wait })
  }
  const data = await read(res)
  if (!res.ok) throw new ApiError(res.status, data)
  return data
}

/** GET with disk cache: show stale data offline / while refreshing. */
export async function apiCached(path, {
  auth = false,
  ttl = 10 * 60 * 1000,
  key,
  timeout = DEFAULT_TIMEOUT,
} = {}) {
  const cacheKey = key || `get:${path}`
  const cached = await cacheRead(cacheKey)
  try {
    const data = await api(path, { method: 'GET', auth, timeout })
    cacheWrite(cacheKey, data).catch(() => {})
    return { data, fromCache: false, stale: false }
  } catch (err) {
    if (cached?.data != null) {
      return {
        data: cached.data,
        fromCache: true,
        stale: !cacheFresh(cached, ttl),
        error: err,
      }
    }
    throw err
  }
}

export function media(url) {
  if (!url) return null
  const value = String(url)
  if (value.startsWith('http')) return value
  return `${SITE}${value.startsWith('/') ? '' : '/'}${value}`
}
