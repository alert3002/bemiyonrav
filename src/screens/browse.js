import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Easing, FlatList, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { api, apiCached } from '../api'
import { cacheRead, cacheWrite } from '../cache'
import { pick, qs } from '../format'
import { errorText, useI18n } from '../i18n'
import { Icon } from '../icons'
import { useAuth, useMenu, usePrefs, useSaved } from '../state'
import { LangSwitch } from '../chrome'
import { Btn, Field, ListingCard, Screen, colors, useColors } from '../ui'
import { usePullControl, useRefreshTick } from '../refresh'
import { FeedSkeleton } from '../skeleton'
import { StoriesRail } from './stories'

const logo = require('../../assets/logo-classic.png')

function useFeed(query) {
  const street = (query.street || '').trim().toLowerCase()
  const server = { ...query }
  delete server.street
  const [items, setItems] = useState([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [ready, setReady] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const tick = useRefreshTick()
  const key = JSON.stringify(server)
  const path = `/api/listings/${qs({ ...server, page: 1, page_size: 12 })}`
  const cacheKey = `feed:${key}`

  useEffect(() => {
    let stop = false
    cacheRead(cacheKey).then((cached) => {
      if (stop || !cached?.data) return
      setItems(cached.data.results || [])
      setCount(cached.data.count || 0)
      setPage(1)
      setReady(true)
    }).catch(() => {})
    apiCached(path, { auth: false, key: cacheKey, ttl: 15 * 60 * 1000 })
      .then(({ data }) => {
        if (stop) return
        setItems(data.results || [])
        setCount(data.count || 0)
        setPage(1)
      })
      .catch(() => {})
      .finally(() => { if (!stop) setReady(true) })
    return () => { stop = true }
  }, [key, reloadToken, tick])

  async function more() {
    if (items.length >= count) return
    const next = page + 1
    const morePath = `/api/listings/${qs({ ...server, page: next, page_size: 12 })}`
    try {
      const data = await api(morePath, { auth: false })
      setPage(next)
      setItems((rows) => {
        const seen = new Set(rows.map((row) => row.id))
        const merged = [...rows, ...(data.results || []).filter((row) => !seen.has(row.id))]
        cacheWrite(cacheKey, { results: merged.slice(0, 48), count: data.count || count }).catch(() => {})
        return merged
      })
      setCount(data.count || 0)
    } catch {
      /* keep current page offline */
    }
  }

  async function reload() {
    setReloadToken((value) => value + 1)
  }

  const shown = street ? items.filter((item) => `${item.street || ''} ${item.district?.name_ru || ''}`.toLowerCase().includes(street)) : items
  return { items: shown, ready, more, count, reload }
}

function Feed({ navigation, query, header, footer, padBottom = 28, onScrollY }) {
  const { favorites, compare, toggle } = useSaved()
  const c = useColors()
  const { items, ready, more, reload } = useFeed(query)
  const { refreshControl } = usePullControl(reload)
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.paper }}
      contentContainerStyle={{ padding: 16, paddingBottom: padBottom }}
      data={items}
      keyExtractor={(item) => String(item.id)}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={ready ? <Text style={{ color: colors.muted }} /> : <FeedSkeleton />}
      onEndReached={more}
      onEndReachedThreshold={0.55}
      refreshControl={refreshControl}
      scrollEventThrottle={32}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={7}
      removeClippedSubviews
      updateCellsBatchingPeriod={50}
      onScroll={onScrollY ? (event) => onScrollY(event.nativeEvent.contentOffset.y) : undefined}
      renderItem={({ item }) => (
        <ListingCard
          item={item}
          favored={favorites.some((row) => row.id === item.id)}
          chosen={compare.some((row) => row.id === item.id)}
          onPress={() => navigation.navigate('Detail', { id: item.id })}
          onFav={() => toggle('favorites', item)}
          onCompare={() => toggle('compare', item)}
        />
      )}
    />
  )
}

const ROOM_NAMES = {
  ru: { 1: '1-комнатные', 2: '2-комнатные', 3: '3-комнатные', 4: '4-комнатные', 5: '5-комнатные', 6: '6 и более комнат' },
  tj: { 1: '1-ҳуҷра', 2: '2-ҳуҷра', 3: '3-ҳуҷра', 4: '4-ҳуҷра', 5: '5-ҳуҷра', 6: '6 ва бештар' },
  zh: { 1: '1室', 2: '2室', 3: '3室', 4: '4室', 5: '5室', 6: '6室及以上' },
}

function PushRows({ pushes, dark, muted, ink, onOpen, empty, login, settings, user, onSettings }) {
  if (!user) return <Text style={{ color: muted, padding: 16, textAlign: 'center' }}>{login}</Text>
  if (!pushes.length) return <Text style={{ color: muted, padding: 16, textAlign: 'center' }}>{empty}</Text>
  return (
    <>
      {pushes.map((item) => {
        const time = item.at ? new Date(item.at) : null
        const hhmm = time && !Number.isNaN(time.getTime())
          ? `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
          : ''
        return (
          <Pressable
            key={item.id}
            onPress={() => onOpen(item)}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: dark ? '#3d5268' : '#e3e8ee' }}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: item.kind === 'listing' ? '#e85d04' : (dark ? '#2a4d73' : colors.navy), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{item.kind === 'listing' ? 'Б' : 'М'}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={{ color: ink, fontWeight: '700', fontSize: 13 }}>{item.title}</Text>
              {(item.price || item.text) ? <Text numberOfLines={1} style={{ color: muted, fontWeight: '700', fontSize: 12, marginTop: 2 }}>{item.price || item.text}</Text> : null}
            </View>
            {hhmm ? <Text style={{ color: muted, fontSize: 11, fontWeight: '600' }}>{hhmm}</Text> : null}
            {item.cover ? (
              <Image source={{ uri: item.cover }} style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: dark ? '#243446' : '#e7eef6' }} />
            ) : (
              <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: dark ? '#243446' : '#e7eef6' }} />
            )}
          </Pressable>
        )
      })}
      <Pressable onPress={onSettings}>
        <Text style={{ color: dark ? '#fff' : colors.navy, textAlign: 'center', fontWeight: '700', padding: 12 }}>{settings}</Text>
      </Pressable>
    </>
  )
}

export function HomeScreen({ navigation }) {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const [rooms, setRooms] = useState('')
  const [catalog, setCatalog] = useState([])
  const [counts, setCounts] = useState({})
  const [total, setTotal] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [subMode, setSubMode] = useState(false)
  const [draft, setDraft] = useState({ district: '', rooms: '', sort: 'random', price_min: '', price_max: '', plan: '' })
  const [applied, setApplied] = useState({ sort: 'random' })
  const [geo, setGeo] = useState({ districts: [] })
  const [somonUrl, setSomonUrl] = useState('')
  const [somonPhone, setSomonPhone] = useState('')
  const [needSomonPhone, setNeedSomonPhone] = useState(false)
  const [somonNote, setSomonNote] = useState('')
  const [menu, setMenu] = useState(false)
  const [pushOpen, setPushOpen] = useState(false)
  const [pushes, setPushes] = useState([])
  const [subs, setSubs] = useState([])
  const [subNote, setSubNote] = useState('')
  const [quickOpen, setQuickOpen] = useState(false)
  const [quickLinks, setQuickLinks] = useState({ wa: '', tg: '' })
  const [subDocked, setSubDocked] = useState(false)
  const [seed] = useState(() => Math.floor(Math.random() * 1000003) + 1)
  const subBob = useRef(new Animated.Value(0)).current
  const botBob = useRef(new Animated.Value(0)).current
  function openHomeSub() {
    setSubMode(true)
    setSubNote('')
    setDraft({
      district: applied.district || '',
      rooms: rooms || applied.rooms || '',
      sort: applied.sort || 'random',
      price_min: applied.price_min || '',
      price_max: applied.price_max || '',
      plan: '',
    })
    setFiltersOpen(true)
  }

  function applyHomeFilters(next = draft) {
    setRooms(next.rooms || '')
    setApplied({
      district: next.district || '',
      rooms: next.rooms || '',
      sort: next.sort || 'random',
      price_min: next.price_min || '',
      price_max: next.price_max || '',
      plan: next.plan || '',
    })
    setFiltersOpen(false)
    setSubMode(false)
  }
  const insets = useSafeAreaInsets()
  const c = useColors()
  const prefs = usePrefs()
  const dark = prefs.theme === 'dark'
  const { favorites, compare } = useSaved()
  const { setOpen } = useMenu()
  const ink = dark ? '#fff' : colors.navy
  const subKey = ['district', 'rooms', 'plan', 'price_min', 'price_max'].map((key) => `${key}=${draft[key] || ''}`).join('&')
  const alreadySub = subs.some((row) => ['district', 'rooms', 'plan', 'price_min', 'price_max'].map((key) => `${key}=${row.filters?.[key] || ''}`).join('&') === subKey)
  function closeMenu() {
    setMenu(false)
    setOpen(false)
  }
  function toggleMenu() {
    setPushOpen(false)
    setMenu((value) => !value)
  }
  useEffect(() => { setOpen(menu) }, [menu, setOpen])
  useEffect(() => {
    const loop = (value, to, duration) => Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: to, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    )
    const a = loop(subBob, -3, 1400)
    const b = loop(botBob, -4, 1600)
    a.start()
    b.start()
    return () => { a.stop(); b.stop() }
  }, [subBob, botBob])
  const refreshTick = useRefreshTick()
  useEffect(() => {
    apiCached('/api/listings/room-counts/', { key: 'room-counts', ttl: 20 * 60 * 1000 }).then(({ data }) => {
      const next = {}
      Object.entries(data.rooms || {}).forEach(([key, value]) => { next[Number(key)] = value })
      setCounts(next)
      setTotal(data.total || 0)
    }).catch(() => {})
    apiCached('/api/geo/', { key: 'geo', ttl: 60 * 60 * 1000 }).then(({ data }) => setGeo(data)).catch(() => {})
    apiCached('/api/catalog/', { key: 'catalog', ttl: 60 * 60 * 1000 }).then(({ data }) => setCatalog(data.rooms || [])).catch(() => {})
    apiCached('/api/settings/', { key: 'settings', ttl: 30 * 60 * 1000 }).then(({ data }) => setQuickLinks({
      wa: data.whatsapp_url || (data.support_whatsapp ? `https://wa.me/${data.support_whatsapp}` : ''),
      tg: data.telegram_url || (data.support_telegram ? `https://t.me/${String(data.support_telegram).replace(/^@/, '')}` : ''),
    })).catch(() => {})
  }, [refreshTick])
  useEffect(() => {
    if (!user) {
      setSubs([])
      return undefined
    }
    api('/api/me/subscriptions/').then((rows) => setSubs(Array.isArray(rows) ? rows : [])).catch(() => setSubs([]))
    return undefined
  }, [user, refreshTick])
  const names = ROOM_NAMES[lang] || ROOM_NAMES.ru
  const roomLabel = (value) => pick(catalog.find((item) => Number(item.value) === Number(value)), lang) || names[value]
  const sortKey = { random: 'sortRandom', new: 'sortNew', price_asc: 'sortPriceAsc', price_desc: 'sortPriceDesc' }
  async function saveHomeSub() {
    setRooms(draft.rooms || '')
    setApplied({
      district: draft.district || '',
      rooms: draft.rooms || '',
      sort: draft.sort || 'random',
      price_min: draft.price_min || '',
      price_max: draft.price_max || '',
      plan: draft.plan || '',
    })
    if (!user) {
      setFiltersOpen(false)
      setSubMode(false)
      navigation.navigate('Login')
      return
    }
    if (alreadySub) {
      setSubNote(t('alreadySubscribed'))
      setFiltersOpen(false)
      setSubMode(false)
      return
    }
    try {
      const filters = {}
      ;['district', 'rooms', 'plan', 'price_min', 'price_max'].forEach((key) => { if (draft[key]) filters[key] = draft[key] })
      const row = await api('/api/me/subscriptions/', { method: 'POST', body: { filters, notify: true } })
      setSubs((list) => (list.some((item) => item.id === row.id) ? list : [row, ...list]))
      setSubNote(t('subSaved'))
      setTimeout(() => { setFiltersOpen(false); setSubMode(false) }, 500)
    } catch (err) {
      setSubNote(errorText(err, t))
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
    {user?.somon_enabled && (
      <View style={[styles.somon, dark && { backgroundColor: '#15202b' }]}>
        <TextInput value={somonUrl} onChangeText={setSomonUrl} placeholder="https://somon.tj/adv/..." placeholderTextColor="#8aa0b8" style={[styles.somonInput, dark && { backgroundColor: '#121c27', color: '#e8eef5', borderColor: '#3d5268' }]} />
        {needSomonPhone ? (
          <TextInput value={somonPhone} onChangeText={setSomonPhone} placeholder="+992..." keyboardType="phone-pad" placeholderTextColor="#8aa0b8" style={[styles.somonInput, { maxWidth: 130 }, dark && { backgroundColor: '#121c27', color: '#e8eef5', borderColor: '#3d5268' }]} />
        ) : null}
        <Pressable style={styles.somonBtn} onPress={async () => {
          try {
            const body = { url: somonUrl }
            if (somonPhone.trim()) body.phone = somonPhone.trim()
            const result = await api('/api/me/somon/', { method: 'POST', body })
            setSomonNote(result.path || 'OK')
            setSomonUrl('')
            setSomonPhone('')
            setNeedSomonPhone(false)
            if (result.path) {
              const id = String(result.path).split('/').filter(Boolean).pop()
              if (id) navigation.navigate('Detail', { id: Number(id) })
            }
          } catch (err) {
            if (err.code === 'need_phone') {
              setNeedSomonPhone(true)
              setSomonNote(t('somonNoPhone'))
            } else {
              setSomonNote(String(err.code || '').includes(' ') ? err.code : t('somonFail'))
            }
          }
        }}>
          <Text style={styles.mapFabText}>OK</Text>
        </Pressable>
      </View>
    )}
    {somonNote ? <Text style={[styles.lead, { paddingHorizontal: 16 }]}>{somonNote}</Text> : null}
    <View style={[styles.top, { backgroundColor: dark ? 'rgba(16,24,32,0.92)' : 'rgba(255,255,255,0.92)', borderBottomColor: c.line }]}>
      <Image source={logo} style={styles.logo} />
      <Text style={[styles.word, { color: dark ? '#e8eef5' : colors.navy }]} numberOfLines={1}>{t('brand')}</Text>
      <LangSwitch dark={dark} />
      <Pressable style={[styles.round, dark && { backgroundColor: '#fff', borderColor: '#fff' }]} onPress={async () => {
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
      <Pressable style={[styles.round, dark && { backgroundColor: '#fff', borderColor: menu ? '#fff' : '#fff' }, menu && styles.roundOn]} onPress={toggleMenu}>
        {menu ? <Icon name="x" size={20} color="#fff" /> : (
          <View style={styles.bars}>
            <View style={styles.bar} />
            <View style={styles.bar} />
            <View style={styles.bar} />
          </View>
        )}
      </Pressable>
    </View>
    <View style={{ flex: 1 }}>
    <Feed
      navigation={navigation}
      padBottom={96}
      onScrollY={(y) => setSubDocked(y > 210)}
      query={{ rooms, ...applied, ...(applied.sort === 'random' || !applied.sort ? { seed } : {}) }}
      header={(
        <View style={{ marginBottom: 12 }}>
          <View>
          <StoriesRail navigation={navigation} />
          <View style={styles.hero}>
            <Image source={logo} style={styles.heroMark} />
            <Text style={styles.heroLine}>{t('heroLine1')}</Text>
            <Text style={styles.heroLine}>{t('heroLine2')}</Text>
          </View>
          <View style={styles.boardHead}>
            <View style={styles.boardTitle}>
              <Text style={[styles.rent, { color: c.ink }]}>{t('rentTitle')}</Text>
              <Text style={[styles.rent, { color: c.ink }]}>{total}</Text>
            </View>
            <View style={styles.boardActions}>
              {!subDocked ? (
                <Animated.View style={{ transform: [{ translateY: subBob }] }}>
                  <Pressable
                    style={[styles.subHeadBtn, dark && { backgroundColor: '#1b2836', borderColor: c.line }]}
                    onPress={openHomeSub}
                  >
                    <Icon name="bell" size={14} color={dark ? '#e8eef5' : colors.navy} />
                    <Text style={[styles.subFabText, dark && { color: '#e8eef5' }]} numberOfLines={1}>{t('subscribe')}</Text>
                  </Pressable>
                </Animated.View>
              ) : null}
            </View>
          </View>
          <View style={styles.roomGrid}>
            {[[1, 2, 3], [4, 5, 6]].map((column) => (
              <View key={column[0]} style={{ flex: 1 }}>
                {column.map((value) => {
                  const on = rooms === String(value)
                  return (
                    <Pressable key={value} onPress={() => setRooms(on ? '' : String(value))} style={[styles.roomCell, on && { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(31,59,92,0.08)' }]}>
                      <View style={[styles.radio, { borderColor: dark ? '#6d7f93' : '#c3ccd6', backgroundColor: dark ? 'transparent' : '#fff' }, on && { borderWidth: 5, borderColor: dark ? '#fff' : colors.navy }]} />
                      <Text style={[styles.roomName, { color: on ? (dark ? '#fff' : colors.navy) : c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62}>{roomLabel(value)}</Text>
                      <Text style={[styles.roomCount, { color: on ? (dark ? '#fff' : colors.navy) : (dark ? '#9aabbd' : '#8b97a6') }]}>{counts[value] || 0}</Text>
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </View>
          </View>
        </View>
      )}
      footer={(
        <View style={{ marginTop: 8 }}>
          <Text style={styles.rent}>{t('howTitle')}</Text>
          {['1', '2', '3'].map((n) => (
            <View key={n} style={[styles.step, n === '2' && { backgroundColor: '#2a4d73' }, n === '3' && { backgroundColor: colors.navy900 }]}>
              <Text style={styles.stepN}>{n}</Text>
              <Text style={styles.stepT}>{t(`step${n}t`)}</Text>
              <Text style={styles.stepD}>{t(`step${n}d`)}</Text>
            </View>
          ))}
          <View style={styles.cta}>
            <Text style={styles.stepT}>{t('ctaTitle')}</Text>
            <Text style={styles.stepD}>{t('ctaText')}</Text>
            <Pressable style={styles.ctaBtn} onPress={() => navigation.navigate(user ? 'Post' : 'Login', user ? undefined : { after: 'Add' })}>
              <Text style={styles.chipText}>{t('ctaButton')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    />
      {!menu && !filtersOpen && subDocked && (
        <Animated.View style={[styles.subFabWrap, { transform: [{ translateY: subBob }] }]}>
          <Pressable
            style={[styles.subHeadBtn, styles.subFabFloat, dark && { backgroundColor: '#1b2836', borderColor: c.line }]}
            onPress={openHomeSub}
          >
            <Icon name="bell" size={14} color={dark ? '#e8eef5' : colors.navy} />
            <Text style={[styles.subFabText, dark && { color: '#e8eef5' }]} numberOfLines={1}>{t('subscribe')}</Text>
          </Pressable>
        </Animated.View>
      )}
      {!menu && !filtersOpen && (
        <Animated.View style={[styles.botFabWrap, { bottom: subDocked ? 88 : 28, transform: [{ translateY: botBob }] }]}>
          <Pressable style={[styles.botFab, dark && { backgroundColor: '#fff' }]} onPress={() => setQuickOpen(true)}>
            <Icon name="bot" size={24} color={dark ? colors.navy : '#fff'} />
          </Pressable>
        </Animated.View>
      )}
      {!menu && !filtersOpen && (
        <Pressable style={[styles.mapFab, dark && { backgroundColor: '#fff' }]} onPress={() => navigation.navigate('Map')}>
          <Icon name="pin" size={18} color={dark ? colors.navy : '#fff'} />
          <Text style={[styles.mapFabText, dark && { color: colors.navy }]}>{t('mapFab')}</Text>
        </Pressable>
      )}
      <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => { setFiltersOpen(false); setSubMode(false) }}>
        <View style={styles.subModalRoot}>
          <Pressable style={styles.subModalDim} onPress={() => { setFiltersOpen(false); setSubMode(false) }} />
          <View style={[styles.subModalCard, dark && { backgroundColor: '#1b2836', borderColor: c.line }]}>
            <View style={styles.subModalHead}>
              <Text style={[styles.rent, { color: ink, marginBottom: 0 }]}>{t('subscribe')}</Text>
              <Pressable
                onPress={() => { setFiltersOpen(false); setSubMode(false) }}
                style={[styles.subModalClose, dark && { backgroundColor: '#243446' }]}
              >
                <Icon name="x" size={18} color={ink} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12, gap: 4 }}>
              <Text style={[styles.lead, { color: c.muted }]}>{t('district')}</Text>
              <View style={styles.chips}>
                <Pressable onPress={() => setDraft((d) => ({ ...d, district: '' }))} style={[styles.chip, !draft.district && styles.chipOn, dark && !draft.district && { backgroundColor: colors.navy }]}>
                  <Text style={[styles.chipText, !draft.district && styles.chipTextOn]}>{t('allDistricts')}</Text>
                </Pressable>
                {(geo.districts || []).map((item) => (
                  <Pressable key={item.id} onPress={() => setDraft((d) => ({ ...d, district: String(item.id) }))} style={[styles.chip, String(draft.district) === String(item.id) && styles.chipOn]}>
                    <Text style={[styles.chipText, String(draft.district) === String(item.id) && styles.chipTextOn]}>{pick(item, lang)}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.lead, { color: c.muted }]}>{t('rooms')}</Text>
              <View style={styles.chips}>
                {['', '1', '2', '3', '4', '5', '6'].map((value) => (
                  <Pressable key={value || 'any'} onPress={() => setDraft((d) => ({ ...d, rooms: value }))} style={[styles.chip, draft.rooms === value && styles.chipOn]}>
                    <Text style={[styles.chipText, draft.rooms === value && styles.chipTextOn]}>{value ? roomLabel(value) : t('anyRooms')}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.lead, { color: c.muted }]}>{t('sortLabel')}</Text>
              <View style={styles.chips}>
                {['random', 'new', 'price_asc', 'price_desc'].map((sort) => (
                  <Pressable key={sort} onPress={() => setDraft((d) => ({ ...d, sort }))} style={[styles.chip, draft.sort === sort && styles.chipOn]}>
                    <Text style={[styles.chipText, draft.sort === sort && styles.chipTextOn]}>{t(sortKey[sort])}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.lead, { color: c.muted }]}>{t('planFilter')}</Text>
              <View style={styles.chips}>
                {[['','anyPlan'], ['top','planTop'], ['vip','planVip']].map(([value, key]) => (
                  <Pressable key={value || 'any'} onPress={() => setDraft((d) => ({ ...d, plan: value }))} style={[styles.chip, (draft.plan || '') === value && styles.chipOn]}>
                    <Text style={[styles.chipText, (draft.plan || '') === value && styles.chipTextOn]}>{t(key)}</Text>
                  </Pressable>
                ))}
              </View>
              <Field placeholder={t('from')} value={draft.price_min} onChangeText={(value) => setDraft((d) => ({ ...d, price_min: value.replace(/\D/g, '') }))} keyboardType="number-pad" />
              <Field placeholder={t('to')} value={draft.price_max} onChangeText={(value) => setDraft((d) => ({ ...d, price_max: value.replace(/\D/g, '') }))} keyboardType="number-pad" />
              {subNote ? <Text style={{ color: c.muted, textAlign: 'center', marginTop: 6 }}>{subNote}</Text> : null}
            </ScrollView>
            <View style={{ gap: 8, paddingTop: 8 }}>
              <Btn title={t('apply')} onPress={() => applyHomeFilters(draft)} />
              <Btn title={alreadySub ? t('alreadySubscribed') : t('subscribe')} onPress={saveHomeSub} disabled={alreadySub} />
              <Btn ghost title={t('reset')} onPress={() => {
                const empty = { district: '', rooms: '', sort: 'random', price_min: '', price_max: '', plan: '' }
                setDraft(empty)
                setSubNote('')
                applyHomeFilters(empty)
              }} />
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={quickOpen} transparent animationType="fade" onRequestClose={() => setQuickOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(20,32,48,0.45)', justifyContent: 'flex-end', padding: 16, paddingBottom: 100 }} onPress={() => setQuickOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: dark ? '#1b2836' : '#fff', borderRadius: 24, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: dark ? '#fff' : colors.navy, fontSize: 22, fontWeight: '800' }}>{t('quickAddTitle')}</Text>
                <Text style={{ color: c.muted, marginTop: 6, fontWeight: '600', lineHeight: 20 }}>{t('quickAddLead')}</Text>
              </View>
              <Pressable onPress={() => setQuickOpen(false)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: dark ? '#243446' : '#eef2f6', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.muted, fontSize: 22 }}>×</Text>
              </Pressable>
            </View>
            <View style={{ gap: 10, marginTop: 18 }}>
              <Pressable
                onPress={() => {
                  setQuickOpen(false)
                  navigation.navigate(
                    user?.can_post ? 'Post' : (user ? 'Tariffs' : 'Login'),
                    user?.can_post ? { wizard: true } : (user ? undefined : { after: 'Add' }),
                  )
                }}
                style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{t('postTitle')}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: '600', marginTop: 3 }}>{t('quickAddPostHint')}</Text>
              </Pressable>
              {quickLinks.tg ? (
                <Pressable
                  onPress={() => { setQuickOpen(false); Linking.openURL(`${quickLinks.tg}${quickLinks.tg.includes('?') ? '&' : '?'}start=add`) }}
                  style={{ minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: dark ? '#102433' : '#f4f8fc', borderWidth: 1, borderColor: dark ? c.line : '#d7e3ef', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: dark ? '#fff' : colors.navy, fontWeight: '700' }}>Telegram</Text>
                  <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>{t('quickAddTgHint')}</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {menu && (
        <View style={[styles.sheetFull, { backgroundColor: dark ? '#101820' : '#fff' }]}>
          <View style={styles.sheetPanel}>
            <Pressable style={[styles.assist, { backgroundColor: dark ? '#243446' : '#e7eef6' }]} onPress={() => { closeMenu(); navigation.navigate('Offers') }}>
              <View style={[styles.assistBadge, { backgroundColor: dark ? 'rgba(255,255,255,0.16)' : '#fff' }]}>
                <Icon name="assist" size={18} color={ink} />
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: ink, fontWeight: '700', fontSize: 13 }}>{t('navAssist')}</Text>
                <Text style={{ color: dark ? '#a9b8c8' : colors.muted, fontWeight: '600', fontSize: 11 }}>{t('navAssistHint')}</Text>
              </View>
            </Pressable>
            {[
              ['home', t('navListings'), () => navigation.navigate('Listings')],
              ['message', t('navMessages'), () => navigation.navigate('Messages')],
              ['scale', compare.length ? `${t('navCompare')} (${compare.length})` : t('navCompare'), () => navigation.navigate('Compare')],
              ['reels', t('navReels'), () => navigation.navigate('Reels')],
              ['heart', favorites.length ? `${t('navFavorites')} (${favorites.length})` : t('navFavorites'), () => navigation.navigate('Favorites'), favorites.length > 0],
              ['user', user ? t('navProfile') : t('navLogin'), () => navigation.navigate(user ? 'Cabinet' : 'Login', user ? undefined : { after: 'Cabinet' })],
            ].map(([icon, label, go, filled]) => (
              <Pressable key={label} style={[styles.sheetLink, { backgroundColor: dark ? '#1b2836' : '#f3f6fa' }]} onPress={() => { closeMenu(); go() }}>
                <Icon name={icon} size={20} color={ink} filled={Boolean(filled)} />
                <Text style={{ color: ink, fontWeight: '700', fontSize: 16 }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {pushOpen && (
        <View style={[styles.push, { top: 8, backgroundColor: dark ? '#1b2836' : '#fff', borderColor: c.line }]}>
          <PushRows
            pushes={pushes}
            dark={dark}
            muted={c.muted}
            ink={dark ? '#fff' : c.ink}
            user={user}
            empty={t('pushEmpty')}
            login={t('pushLogin')}
            settings={t('pushSettings')}
            onOpen={(item) => {
              setPushOpen(false)
              if (item.kind === 'listing' && item.href) {
                const id = Number(String(item.href).split('/').filter(Boolean).pop())
                if (id) navigation.navigate('Detail', { id })
                return
              }
              navigation.navigate('Messages')
            }}
            onSettings={() => { setPushOpen(false); navigation.navigate(user ? 'Notifications' : 'Login', user ? undefined : { after: 'Notifications' }) }}
          />
        </View>
      )}
    </View>
    </View>
  )
}

const EMPTY_FILTERS = {
  district: '', rooms: '', plan: '', sort: '', price_min: '', price_max: '',
  area_min: '', area_max: '', floor_min: '', floor_max: '',
  build: '', prepay: '', heating: '', bathroom: '', street: '',
}

const FILTER_KEYS = ['district', 'rooms', 'plan', 'sort', 'price_min', 'price_max', 'area_min', 'area_max', 'floor_min', 'floor_max', 'build', 'prepay', 'heating', 'bathroom']

function FilterMenu({ label, value, options, open, onToggle, onPick, dark, ink }) {
  const current = options.find((item) => item.value === value) || options[0]
  const field = dark ? '#121c27' : '#f7f9fb'
  const border = dark ? '#3d5268' : '#e3e8ee'
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: ink, fontWeight: '700', fontSize: 13, marginBottom: 6 }}>{label}</Text>
      <Pressable onPress={onToggle} style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: field, paddingLeft: 14, paddingRight: 34, justifyContent: 'center' }}>
        <Text numberOfLines={1} style={{ color: dark ? '#e8eef5' : '#2f455c', fontWeight: '500' }}>{current?.label}</Text>
        <View style={{ position: 'absolute', right: 16, top: 18, width: 8, height: 8, borderRightWidth: 2, borderBottomWidth: 2, borderColor: dark ? '#c5d4e4' : '#6d8296', transform: [{ rotate: '45deg' }] }} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 6, borderRadius: 16, borderWidth: 1, borderColor: border, backgroundColor: dark ? '#1b2836' : '#fff', padding: 6 }}>
          {options.map((item) => {
            const on = item.value === value
            return (
              <Pressable key={item.value || 'all'} onPress={() => onPick(item.value)} style={{ minHeight: 40, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: on ? (dark ? '#2a4460' : '#eef3f7') : 'transparent' }}>
                <Text style={{ flex: 1, color: dark ? '#e8eef5' : '#34506a', fontWeight: '500' }}>{item.label}</Text>
                {on ? <Text style={{ color: dark ? '#fff' : '#1f3b5c', fontWeight: '700' }}>✓</Text> : null}
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}

export function ListingsScreen({ navigation, route }) {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const c = useColors()
  const dark = usePrefs().theme === 'dark'
  const ink = dark ? '#e8eef5' : '#1b2a3a'
  const [geo, setGeo] = useState({ districts: [] })
  const [draft, setDraft] = useState(EMPTY_FILTERS)
  const [applied, setApplied] = useState({})
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState('')
  const [note, setNote] = useState('')
  const [subs, setSubs] = useState([])
  const count = FILTER_KEYS.filter((key) => applied[key]).length
  const currentKey = FILTER_KEYS.map((key) => `${key}=${draft[key] || ''}`).join('&')
  const already = subs.some((row) => FILTER_KEYS.map((key) => `${key}=${row.filters?.[key] || ''}`).join('&') === currentKey)
  const refreshTick = useRefreshTick()
  useEffect(() => { api('/api/geo/').then(setGeo).catch(() => {}) }, [refreshTick])
  useEffect(() => {
    if (!user) {
      setSubs([])
      return undefined
    }
    api('/api/me/subscriptions/').then((rows) => setSubs(Array.isArray(rows) ? rows : [])).catch(() => setSubs([]))
    return undefined
  }, [user, refreshTick])
  useEffect(() => {
    const incoming = route.params?.filters
    if (!incoming || typeof incoming !== 'object') return undefined
    const next = { ...EMPTY_FILTERS }
    FILTER_KEYS.forEach((key) => {
      if (incoming[key] != null && incoming[key] !== '') next[key] = String(incoming[key])
    })
    setDraft(next)
    setApplied(next)
    return undefined
  }, [route.params?.stamp])
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRightContainerStyle: { paddingRight: 12 },
      headerRight: () => (
        <Pressable onPress={() => setFiltersOpen(true)} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: dark ? c.line : colors.line, backgroundColor: dark ? '#1b2836' : '#fff', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="filter" size={16} color={dark ? '#e8eef5' : colors.navy} />
          <Text style={{ color: dark ? '#e8eef5' : colors.navy, fontWeight: '700' }}>{t('filters')}</Text>
          {count > 0 ? (
            <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{count}</Text>
            </View>
          ) : null}
        </Pressable>
      ),
    })
  }, [navigation, dark, c.line, t, count])
  function set(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
    setNote('')
  }
  function toggleMenu(key) { setOpenMenu((current) => (current === key ? '' : key)) }
  async function subscribe() {
    if (!user) {
      setFiltersOpen(false)
      navigation.navigate('Login')
      return
    }
    try {
      if (already) return
      const filters = {}
      FILTER_KEYS.forEach((key) => { if (draft[key]) filters[key] = draft[key] })
      const row = await api('/api/me/subscriptions/', { method: 'POST', body: { filters, notify: true } })
      setSubs((list) => (list.some((item) => item.id === row.id) ? list : [row, ...list]))
      setNote(t('alreadySubscribed'))
    } catch (err) {
      setNote(errorText(err, t))
    }
  }
  const menu = (key, label, options) => (
    <FilterMenu
      label={label}
      value={draft[key]}
      options={options}
      open={openMenu === key}
      dark={dark}
      ink={ink}
      onToggle={() => toggleMenu(key)}
      onPick={(value) => { set(key, value); setOpenMenu('') }}
    />
  )
  const fieldBg = dark ? '#121c27' : '#f7f9fb'
  const fieldBorder = dark ? '#3d5268' : '#e3e8ee'
  const sheet = dark ? '#1b2836' : '#fff'
  return (
    <View style={{ flex: 1 }}>
      <Feed navigation={navigation} query={{ ...applied, owner: route.params?.owner || '' }} />
      {!filtersOpen ? (
        <Pressable
          style={{
            position: 'absolute', left: 12, bottom: 18, zIndex: 15,
            minHeight: 34, maxWidth: 148, paddingHorizontal: 10,
            borderRadius: 999, borderWidth: 1, borderColor: dark ? c.line : colors.line,
            backgroundColor: dark ? '#1b2836' : '#fff', flexDirection: 'row', alignItems: 'center', gap: 5,
          }}
          onPress={() => setFiltersOpen(true)}
        >
          <Icon name="bell" size={14} color={dark ? '#e8eef5' : colors.navy} />
          <Text numberOfLines={1} style={{ color: dark ? '#e8eef5' : colors.navy, fontWeight: '700', fontSize: 12 }}>{already ? t('alreadySubscribed') : t('subscribe')}</Text>
        </Pressable>
      ) : null}
      {filtersOpen ? (
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20 }}>
          <Pressable style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20,40,61,0.45)' }} onPress={() => setFiltersOpen(false)} />
          <View style={{ position: 'absolute', left: 6, right: 6, top: 8, bottom: 8, backgroundColor: sheet, borderRadius: 28, borderWidth: 1, borderColor: dark ? c.line : colors.line, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={{ color: ink, fontSize: 18, fontWeight: '700' }}>{t('filters')}</Text>
              <Pressable onPress={() => setFiltersOpen(false)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? '#243446' : '#eef3f8' }}>
                <Icon name="x" size={18} color={dark ? '#e8eef5' : colors.navy} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>
              {menu('district', t('district'), [{ value: '', label: t('allDistricts') }, ...(geo.districts || []).map((item) => ({ value: String(item.id), label: pick(item, lang) }))])}
              {menu('rooms', t('anyRooms'), [{ value: '', label: t('anyRooms') }, ...[1, 2, 3, 4, 5, 6].map((value) => ({ value: String(value), label: String(value) }))])}
              {menu('plan', t('planFilter'), [{ value: '', label: t('anyPlan') }, { value: 'top', label: t('planTop') }, { value: 'vip', label: t('planVip') }])}
              {menu('sort', t('sortLabel'), [
                { value: '', label: t('sortRecommended') },
                { value: 'new', label: t('sortNew') },
                { value: 'price_asc', label: t('sortPriceAsc') },
                { value: 'price_desc', label: t('sortPriceDesc') },
              ])}
              {[[t('priceLabel'), 'price_min', 'price_max'], [t('areaLabel'), 'area_min', 'area_max'], [t('floorLabel'), 'floor_min', 'floor_max']].map(([label, fromKey, toKey]) => (
                <View key={label} style={{ marginBottom: 12 }}>
                  <Text style={{ color: ink, fontWeight: '700', fontSize: 13, marginBottom: 6 }}>{label}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[fromKey, toKey].map((key, index) => (
                      <TextInput
                        key={key}
                        value={draft[key]}
                        onChangeText={(value) => set(key, value.replace(/\D/g, ''))}
                        placeholder={index ? t('to') : t('from')}
                        placeholderTextColor={dark ? '#8ea3b8' : '#8b97a6'}
                        keyboardType="number-pad"
                        style={{ flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: fieldBorder, backgroundColor: fieldBg, color: ink, paddingHorizontal: 14 }}
                      />
                    ))}
                  </View>
                </View>
              ))}
              {menu('build', t('buildType'), [{ value: '', label: t('buildAll') }, { value: 'soviet', label: t('buildSoviet') }, { value: 'new', label: t('buildNew') }])}
              {menu('prepay', t('prepayTerm'), [
                { value: '', label: t('buildAll') },
                { value: '0', label: t('prepayNone') },
                { value: '2', label: t('prepay2') },
                { value: '3', label: t('prepay3') },
                { value: '6', label: t('prepay6') },
                { value: '12', label: t('prepay12') },
              ])}
              {menu('heating', t('heatFilter'), [{ value: '', label: t('buildAll') }, { value: 'yes', label: t('heatYes') }, { value: 'no', label: t('heatNo') }])}
              {menu('bathroom', t('bathFilter'), [{ value: '', label: t('buildAll') }, { value: 'separate', label: t('bathSeparate') }, { value: 'combined', label: t('bathCombined') }])}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, paddingTop: 8 }}>
              <Pressable onPress={() => { setApplied({ ...draft }); setFiltersOpen(false) }} style={{ flex: 1, minHeight: 46, borderRadius: 999, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>{t('showListings')}</Text>
              </Pressable>
              <Pressable disabled={already} onPress={subscribe} style={{ flex: 1, minHeight: 46, borderRadius: 999, borderWidth: 1, borderColor: already ? colors.navy : (dark ? c.line : colors.line), backgroundColor: already ? colors.navy : 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 8 }}>
                <Icon name="bell" size={16} color={already ? '#fff' : ink} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: already ? '#fff' : ink, fontWeight: '700' }}>{already ? t('alreadySubscribed') : t('subscribe')}</Text>
              </Pressable>
            </View>
            {note ? <Text style={{ color: c.muted, textAlign: 'center', marginTop: 6 }}>{note}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function mapHtml(rows) {
  const points = rows.filter((row) => row.point?.lat != null).map((row) => ({
    id: row.id,
    lat: Number(row.point.lat),
    lon: Number(row.point.lon),
    title: row.street || '',
  }))
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('m').setView([38.5598, 68.787], 12);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }).addTo(map);
const rows = ${JSON.stringify(points)};
rows.forEach((row) => L.marker([row.lat, row.lon]).addTo(map).bindPopup(row.title).on('click', () => {
  window.ReactNativeWebView.postMessage(String(row.id));
}));
</script></body></html>`
}

export function MapScreen({ navigation }) {
  const [rows, setRows] = useState([])
  const refreshTick = useRefreshTick()
  const { refreshControl } = usePullControl()
  useEffect(() => {
    api('/api/listings/?page_size=100').then((data) => setRows(data.results || [])).catch(() => {})
  }, [refreshTick])
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} refreshControl={refreshControl}>
      <WebView
        style={{ flex: 1, minHeight: 520 }}
        originWhitelist={['*']}
        source={{ html: mapHtml(rows) }}
        onMessage={(event) => {
          const id = Number(event.nativeEvent.data)
          if (id) navigation.navigate('Detail', { id })
        }}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  top: { zIndex: 40, overflow: 'visible', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingHorizontal: 16, marginBottom: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderBottomWidth: 1, borderBottomColor: colors.line },
  logo: { width: 44, height: 44, borderRadius: 12 },
  somon: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#f4f7fb' },
  somonBtn: { backgroundColor: colors.navy, borderRadius: 999, minHeight: 36, paddingHorizontal: 16, justifyContent: 'center' },
  somonInput: { flex: 1, height: 36, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 14, backgroundColor: '#fff', color: colors.ink },
  sheet: { marginHorizontal: 16, marginTop: 8, backgroundColor: '#fff', borderRadius: 22, padding: 14, borderWidth: 1, borderColor: colors.line },
  word: { flex: 1, fontWeight: '800', fontSize: 16, letterSpacing: -0.6 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#111', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: '#111', borderColor: '#111' },
  bars: { width: 18, gap: 4 },
  bar: { height: 2, borderRadius: 1, backgroundColor: '#111' },
  sheetFull: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, zIndex: 20, paddingHorizontal: 16, justifyContent: 'center' },
  sheetPanel: { width: '100%', maxWidth: 360, alignSelf: 'center', gap: 10 },
  assist: { minHeight: 54, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  assistBadge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheetLink: { minHeight: 48, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  push: { position: 'absolute', right: 12, zIndex: 50, width: 280, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  hero: { backgroundColor: colors.navy, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18, marginTop: 8, marginBottom: 14, overflow: 'hidden', alignItems: 'center' },
  heroMark: { position: 'absolute', right: -6, top: 6, width: 72, height: 72, opacity: 0.1 },
  heroLine: { color: '#fff', fontSize: 18, fontWeight: '700', lineHeight: 24, letterSpacing: -0.36, textAlign: 'center' },
  rent: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  lead: { color: colors.muted, marginTop: 4, marginBottom: 8 },
  roomGrid: { flexDirection: 'row', marginBottom: 8 },
  roomCell: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12 },
  roomOn: { backgroundColor: 'rgba(31,59,92,0.08)' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#c3ccd6', backgroundColor: '#fff' },
  radioOn: { borderWidth: 5, borderColor: colors.navy },
  roomName: { flex: 1, flexShrink: 1, color: colors.ink, fontWeight: '600', fontSize: 14 },
  roomNameOn: { color: colors.navy },
  roomCount: { flexShrink: 0, color: '#8b97a6', fontWeight: '700', fontSize: 14 },
  mapFab: { position: 'absolute', alignSelf: 'center', bottom: 16, backgroundColor: colors.navy, borderRadius: 999, minHeight: 44, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mapFabText: { color: '#fff', fontWeight: '700' },
  boardTitle: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1, minWidth: 0 },
  boardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  subHeadBtn: {
    minHeight: 34, maxWidth: 148, paddingHorizontal: 12,
    borderRadius: 999, borderWidth: 1, borderColor: colors.line,
    backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 5,
    shadowColor: '#1f3b5c', shadowOpacity: 0.12, shadowRadius: 8, elevation: 2,
  },
  subFabWrap: { position: 'absolute', left: 10, bottom: 18, zIndex: 30 },
  subFabFloat: { elevation: 4, shadowOpacity: 0.18 },
  subFabText: { color: colors.navy, fontWeight: '700', fontSize: 12, flexShrink: 1 },
  botFabWrap: { position: 'absolute', right: 12, bottom: 28, zIndex: 31 },
  botFab: {
    width: 54, height: 54, borderRadius: 999, backgroundColor: colors.navy,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#1f3b5c', shadowOpacity: 0.34, shadowRadius: 14, elevation: 5,
  },
  step: { backgroundColor: colors.navy, borderRadius: 28, padding: 22, marginTop: 12 },
  stepN: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', color: '#fff', textAlign: 'center', lineHeight: 42, fontWeight: '700', overflow: 'hidden', marginBottom: 12 },
  stepT: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 6 },
  stepD: { color: 'rgba(255,255,255,0.82)', lineHeight: 20 },
  cta: { backgroundColor: colors.navy, borderRadius: 28, padding: 22, marginTop: 16 },
  ctaBtn: { alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  chip: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.navy, fontWeight: '700' },
  chipTextOn: { color: '#fff' },
  mapRow: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 10 },
  mapTitle: { color: colors.ink, fontWeight: '700', fontSize: 16 },
  boardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 },
  filterOpen: { minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', justifyContent: 'center' },
  roomRow: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.line },
  subModalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,32,48,0.45)' },
  subModalDim: { ...StyleSheet.absoluteFillObject },
  subModalCard: {
    maxHeight: '88%',
    marginHorizontal: 10,
    marginBottom: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
  },
  subModalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 12 },
  subModalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#eef2f6', alignItems: 'center', justifyContent: 'center' },
})
