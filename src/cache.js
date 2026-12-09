import AsyncStorage from '@react-native-async-storage/async-storage'

const PREFIX = 'bemiyona_cache_v1:'
const MAX_KEYS = 80
const INDEX_KEY = `${PREFIX}__index`

async function touchIndex(key) {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY)
    const list = raw ? JSON.parse(raw) : []
    const next = [key, ...list.filter((item) => item !== key)].slice(0, MAX_KEYS)
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(next))
    const drop = list.filter((item) => !next.includes(item))
    if (drop.length) await AsyncStorage.multiRemove(drop.map((item) => PREFIX + item))
  } catch {
    /* ignore cache index errors */
  }
}

export async function cacheRead(key) {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key)
    if (!raw) return null
    const row = JSON.parse(raw)
    if (!row || typeof row !== 'object') return null
    return row
  } catch {
    return null
  }
}

export async function cacheWrite(key, data) {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data }))
    await touchIndex(key)
  } catch {
    /* storage full / private mode */
  }
}

export function cacheFresh(row, ttlMs) {
  if (!row?.at) return false
  return Date.now() - row.at < ttlMs
}

export async function cacheClearPrefix(prefix = '') {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY)
    const list = raw ? JSON.parse(raw) : []
    const drop = list.filter((key) => key.startsWith(prefix))
    if (drop.length) await AsyncStorage.multiRemove(drop.map((key) => PREFIX + key))
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(list.filter((key) => !key.startsWith(prefix))))
  } catch {
    /* ignore */
  }
}
