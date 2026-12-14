import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { SITE } from './api'

const SID = 'bm_sid'
const REF = 'bm_ref'
const PROMO = 'bm_promo'

async function sessionId() {
  let id = await AsyncStorage.getItem(SID)
  if (!id) {
    id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
    await AsyncStorage.setItem(SID, id)
  }
  return id
}

export async function rememberSource({ ref, promo } = {}) {
  if (ref) await AsyncStorage.setItem(REF, String(ref).slice(0, 80))
  if (promo) await AsyncStorage.setItem(PROMO, String(promo).toUpperCase().slice(0, 32))
}

export async function track(event = {}) {
  try {
    const [sid, source, promo, token] = await Promise.all([
      sessionId(),
      AsyncStorage.getItem(REF),
      AsyncStorage.getItem(PROMO),
      AsyncStorage.getItem('bemiyona_access'),
    ])
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    await fetch(`${SITE}/api/track/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        session_id: sid,
        platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'unknown',
        source: source || '',
        promo_code: promo || '',
        kind: event.kind || 'pageview',
        path: String(event.path || event.screen || '').slice(0, 300),
        title: String(event.title || event.screen || '').slice(0, 120),
        listing_id: event.listing_id || null,
        meta: event.meta || {},
      }),
    })
  } catch {
    /* ignore analytics errors */
  }
}

export function trackScreen(name, params) {
  const listingId = params?.id || params?.listingId || null
  return track({
    kind: listingId ? 'listing' : 'pageview',
    path: `app/${name}${listingId ? `/${listingId}` : ''}`,
    title: name,
    listing_id: listingId,
  })
}
