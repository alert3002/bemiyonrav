import { useEffect, useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import Svg, { Circle, Polygon, Rect } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api } from './api'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useAuth, useMenu, usePrefs, useSaved } from './state'
import { colors, useColors } from './ui'

const LANGS = [
  { code: 'ru', labelKey: 'langRu' },
  { code: 'tj', labelKey: 'langTj' },
  { code: 'zh', labelKey: 'langZh' },
]

function FlagMark({ code }) {
  if (code === 'tj') {
    return (
      <Svg width={22} height={15} viewBox="0 0 24 16">
        <Rect width="24" height="16" rx="2" fill="#D32011" />
        <Rect y="4.5" width="24" height="7" fill="#fff" />
        <Rect y="11.5" width="24" height="4.5" fill="#006600" />
        <Circle cx="12" cy="8" r="2.1" fill="#F8C300" />
      </Svg>
    )
  }
  if (code === 'zh') {
    return (
      <Svg width={22} height={15} viewBox="0 0 24 16">
        <Rect width="24" height="16" rx="2" fill="#DE2910" />
        <Polygon points="5.2,3.2 5.9,5.4 8.2,5.4 6.35,6.7 7,8.9 5.2,7.55 3.4,8.9 4.05,6.7 2.2,5.4 4.5,5.4" fill="#FFDE00" />
      </Svg>
    )
  }
  return (
    <Svg width={22} height={15} viewBox="0 0 24 16">
      <Rect width="24" height="16" rx="2" fill="#fff" />
      <Rect y="5.33" width="24" height="5.34" fill="#0039A6" />
      <Rect y="10.67" width="24" height="5.33" fill="#D52B1E" />
    </Svg>
  )
}

export function LangSwitch({ dark }) {
  const { t, lang, setLang } = useI18n()
  const [open, setOpen] = useState(false)
  const current = LANGS.find((item) => item.code === lang) || LANGS[0]
  return (
    <View style={{ position: 'relative', zIndex: 40 }}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        style={[round, dark && { backgroundColor: '#fff', borderColor: '#fff' }]}
      >
        <FlagMark code={current.code} />
      </Pressable>
      {open ? (
        <View style={{ position: 'absolute', top: 52, right: 0, width: 168, borderRadius: 16, borderWidth: 1, borderColor: dark ? '#3d5268' : '#d7e0ea', backgroundColor: dark ? '#1b2836' : '#fff', overflow: 'hidden', elevation: 8 }}>
          {LANGS.map((item) => (
            <Pressable
              key={item.code}
              onPress={() => { setLang(item.code); setOpen(false) }}
              style={{ minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: item.code === lang ? (dark ? '#2a4460' : '#eef3f8') : 'transparent' }}
            >
              <FlagMark code={item.code} />
              <Text style={{ color: dark ? '#e8eef5' : colors.navy, fontWeight: '700', fontSize: 14 }}>{t(item.labelKey)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  )
}

export function AppFrame({ navigation, title, back, children }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const { favorites, compare } = useSaved()
  const { setOpen } = useMenu()
  const c = useColors()
  const prefs = usePrefs()
  const dark = prefs.theme === 'dark'
  const insets = useSafeAreaInsets()
  const [menu, setMenu] = useState(false)
  const [pushOpen, setPushOpen] = useState(false)
  const [pushes, setPushes] = useState([])
  const ink = dark ? '#fff' : colors.navy

  function closeMenu() {
    setMenu(false)
    setOpen(false)
  }
  useEffect(() => { setOpen(menu) }, [menu, setOpen])

  const links = [
    ['home', t('navListings'), () => navigation.navigate('Listings')],
    ['message', t('navMessages'), () => navigation.navigate('Messages')],
    ['scale', compare.length ? `${t('navCompare')} (${compare.length})` : t('navCompare'), () => navigation.navigate('Compare')],
    ['reels', t('navReels'), () => navigation.navigate('Reels')],
    ['heart', favorites.length ? `${t('navFavorites')} (${favorites.length})` : t('navFavorites'), () => navigation.navigate('Favorites'), favorites.length > 0],
    ['user', user ? t('navProfile') : t('navLogin'), () => navigation.navigate(user ? 'Cabinet' : 'Login', user ? undefined : { after: 'Cabinet' })],
  ]

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingHorizontal: 16, paddingTop: insets.top, backgroundColor: dark ? 'rgba(16,24,32,0.92)' : 'rgba(255,255,255,0.92)', borderBottomWidth: 1, borderBottomColor: c.line }}>
        {back ? (
          <BackButton
            dark={dark}
            onPress={() => {
              closeMenu()
              if (navigation.canGoBack()) navigation.goBack()
              else navigation.navigate('Home')
            }}
          />
        ) : null}
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, color: dark ? '#fff' : colors.navy }} numberOfLines={1}>{title}</Text>
        <LangSwitch dark={dark} />
        <Pressable style={[round, dark && { backgroundColor: '#fff', borderColor: '#fff' }]} onPress={async () => {
          closeMenu()
          setPushOpen((value) => !value)
          if (!user) return
          try {
            const rows = (await api('/api/me/pushes/')).results || []
            setPushes(rows.filter((item) => item.kind !== 'listing' || prefs.notifyPush))
          } catch { setPushes([]) }
        }}>
          <Icon name="bell" size={20} color="#111" />
        </Pressable>
        <Pressable style={[round, dark && { backgroundColor: '#fff', borderColor: '#fff' }, menu && { backgroundColor: '#111', borderColor: '#111' }]} onPress={() => { setPushOpen(false); setMenu((value) => !value) }}>
          {menu ? <Icon name="x" size={20} color="#fff" /> : (
            <View style={{ width: 18, gap: 4 }}>
              <View style={bar} />
              <View style={bar} />
              <View style={bar} />
            </View>
          )}
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        {children}
        {menu ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 20, backgroundColor: dark ? '#101820' : '#fff', justifyContent: 'center', paddingHorizontal: 16 }}>
            <View style={{ width: '100%', maxWidth: 360, alignSelf: 'center', gap: 10 }}>
              <Pressable style={{ minHeight: 54, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: dark ? '#243446' : '#e7eef6' }} onPress={() => { closeMenu(); navigation.navigate('Offers') }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(255,255,255,0.16)' : '#fff' }}>
                  <Icon name="assist" size={18} color={ink} />
                </View>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ color: ink, fontWeight: '700', fontSize: 13 }}>{t('navAssist')}</Text>
                  <Text style={{ color: dark ? '#a9b8c8' : colors.muted, fontWeight: '600', fontSize: 11 }}>{t('navAssistHint')}</Text>
                </View>
              </Pressable>
              {links.map(([icon, label, go, filled]) => (
                <Pressable key={label} style={{ minHeight: 48, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: dark ? '#1b2836' : '#f3f6fa' }} onPress={() => { closeMenu(); go() }}>
                  <Icon name={icon} size={20} color={ink} filled={Boolean(filled)} />
                  <Text style={{ color: ink, fontWeight: '700', fontSize: 16 }}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {pushOpen ? (
          <View style={{ position: 'absolute', right: 12, top: 8, width: 300, zIndex: 50, borderRadius: 16, borderWidth: 1, overflow: 'hidden', backgroundColor: dark ? '#1b2836' : '#fff', borderColor: c.line }}>
            {!user ? <Text style={{ color: c.muted, padding: 16, textAlign: 'center' }}>{t('pushLogin')}</Text> : null}
            {user && !pushes.length ? <Text style={{ color: c.muted, padding: 16, textAlign: 'center' }}>{t('pushEmpty')}</Text> : null}
            {pushes.map((item) => {
              const time = item.at ? new Date(item.at) : null
              const hhmm = time && !Number.isNaN(time.getTime())
                ? `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
                : ''
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setPushOpen(false)
                    if (item.kind === 'listing' && item.href) {
                      const id = Number(String(item.href).split('/').filter(Boolean).pop())
                      if (id) navigation.navigate('Detail', { id })
                      return
                    }
                    navigation.navigate('Messages')
                  }}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: dark ? '#3d5268' : '#e3e8ee' }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: dark ? '#2a4d73' : colors.navy, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#fff', fontWeight: '800' }}>{item.kind === 'listing' ? 'Б' : 'М'}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={2} style={{ color: dark ? '#fff' : c.ink, fontWeight: '700', fontSize: 13 }}>{item.title}</Text>
                    {(item.price || item.text) ? <Text numberOfLines={1} style={{ color: c.muted, fontWeight: '700', fontSize: 12, marginTop: 2 }}>{item.price || item.text}</Text> : null}
                  </View>
                  {hhmm ? <Text style={{ color: c.muted, fontSize: 11, fontWeight: '600' }}>{hhmm}</Text> : null}
                  {item.cover ? (
                    <Image source={{ uri: item.cover }} style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: dark ? '#243446' : '#e7eef6' }} />
                  ) : (
                    <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: dark ? '#243446' : '#e7eef6' }} />
                  )}
                </Pressable>
              )
            })}
            <Pressable onPress={() => { setPushOpen(false); navigation.navigate(user ? 'Notifications' : 'Login', user ? undefined : { after: 'Notifications' }) }}>
              <Text style={{ color: dark ? '#fff' : colors.navy, textAlign: 'center', fontWeight: '700', padding: 12 }}>{t('pushSettings')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  )
}

export function BackButton({ onPress, dark }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={{
        width: 36,
        height: 36,
        flexGrow: 0,
        flexShrink: 0,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: dark ? '#3d4c5e' : '#e4eaf0',
      }}
    >
      <View style={{ transform: [{ rotate: '180deg' }] }}>
        <Icon name="chevron" size={18} color={dark ? '#fff' : '#1f3b5c'} />
      </View>
    </Pressable>
  )
}

const round = {
  width: 44,
  height: 44,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: '#111',
  backgroundColor: '#fff',
  alignItems: 'center',
  justifyContent: 'center',
}
const bar = { height: 2, borderRadius: 1, backgroundColor: '#111' }
