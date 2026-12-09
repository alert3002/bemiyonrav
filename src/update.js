import { useEffect, useState } from 'react'
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native'
import Constants from 'expo-constants'
import { api } from './api'
import { useI18n } from './i18n'
import { colors, useColors } from './ui'

const PLAY = 'https://play.google.com/store/apps/details?id=tj.bemiyonrav.app'
const APP_STORE = 'https://apps.apple.com/uz/app/%D0%B1%D0%B5%D0%BC%D0%B8%D1%91%D0%BD%D1%80%D0%B0%D0%B2/id67538729114'

export function currentAppVersion() {
  return (
    Constants.expoConfig?.version
    || Constants.nativeAppVersion
    || '1.0.0'
  )
}

export function versionLess(a, b) {
  const left = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0)
  const right = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(left.length, right.length)
  for (let i = 0; i < len; i += 1) {
    const x = left[i] || 0
    const y = right[i] || 0
    if (x < y) return true
    if (x > y) return false
  }
  return false
}

export function UpdateGate() {
  const { t } = useI18n()
  const c = useColors()
  const [open, setOpen] = useState(false)
  const [forced, setForced] = useState(false)
  const [storeUrl, setStoreUrl] = useState(Platform.OS === 'ios' ? APP_STORE : PLAY)
  const [latest, setLatest] = useState('')

  useEffect(() => {
    let alive = true
    api('/api/settings/', { auth: false })
      .then((data) => {
        if (!alive) return
        const mine = currentAppVersion()
        const min = data.app_min_version || '1.0.0'
        const last = data.app_latest_version || min
        const url = Platform.OS === 'ios'
          ? (data.ios_store_url || APP_STORE)
          : (data.android_store_url || PLAY)
        setStoreUrl(url)
        setLatest(last)
        const needMin = versionLess(mine, min)
        const needLatest = versionLess(mine, last)
        if (needMin || needLatest) {
          setForced(needMin)
          setOpen(true)
        }
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  if (!open) return null
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!forced) setOpen(false) }}>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,32,48,0.55)', justifyContent: 'center', padding: 22 }}>
        <View style={{ backgroundColor: c.paper, borderRadius: 28, padding: 26, gap: 12, alignItems: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>↑</Text>
          </View>
          <Text style={{ color: colors.navy, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t('updateTitle')}</Text>
          <Text style={{ color: c.muted, fontSize: 15, fontWeight: '600', lineHeight: 22, textAlign: 'center' }}>
            {t('updateText', { version: latest || currentAppVersion() })}
          </Text>
          <Pressable
            onPress={() => Linking.openURL(storeUrl)}
            style={{ marginTop: 8, alignSelf: 'stretch', minHeight: 52, borderRadius: 999, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{t('updateNow')}</Text>
          </Pressable>
          {!forced ? (
            <Pressable onPress={() => setOpen(false)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: c.muted, fontWeight: '700' }}>{t('updateLater')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}
