import { createContext, useContext, useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import { useI18n } from './i18n'
import { usePrefs } from './state'
import { colors } from './ui'

const NetContext = createContext({ online: true, ready: false })

export function NetProvider({ children }) {
  const [online, setOnline] = useState(true)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const apply = (state) => {
      const next = state.isConnected !== false && state.isInternetReachable !== false
      setOnline(next)
      setReady(true)
    }
    NetInfo.fetch().then(apply).catch(() => setReady(true))
    return NetInfo.addEventListener(apply)
  }, [])

  return <NetContext.Provider value={{ online, ready }}>{children}</NetContext.Provider>
}

export function useNet() {
  return useContext(NetContext)
}

export function OfflineBanner() {
  const { online, ready } = useNet()
  const { t } = useI18n()
  const dark = usePrefs().theme === 'dark'
  if (!ready || online) return null
  return (
    <View style={{
      backgroundColor: dark ? '#3a3120' : '#fff4d6',
      borderBottomWidth: 1,
      borderBottomColor: dark ? '#5a4a28' : '#f0d78a',
      paddingHorizontal: 12,
      paddingVertical: 8,
    }}>
      <Text style={{ color: dark ? '#f5e6b8' : '#6a5418', textAlign: 'center', fontWeight: '700', fontSize: 12 }}>
        {t('offlineBanner')}
      </Text>
    </View>
  )
}
