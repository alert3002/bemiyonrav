import { useEffect, useState } from 'react'
import { Dimensions, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { usePullControl, useRefreshTick } from '../refresh'
import { WebView } from 'react-native-webview'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useVideoPlayer, VideoView } from 'expo-video'
import { api, apiCached, media } from '../api'
import { cacheRead } from '../cache'
import { floorText, money, pick, postedWhen } from '../format'
import { errorText, useI18n } from '../i18n'
import { BackButton } from '../chrome'
import { Icon } from '../icons'
import { useAuth, usePrefs, useSaved } from '../state'
import { DetailSkeleton } from '../skeleton'
import { Btn, ListingCard, VerifyBadge, colors, useColors } from '../ui'

const W = Dimensions.get('window').width

const REPORT_REASONS = [
  ['sold', 'reportSold'],
  ['wrong_price', 'reportWrongPrice'],
  ['wrong_phone', 'reportWrongPhone'],
  ['bad_photo', 'reportBadPhoto'],
  ['spam', 'reportSpam'],
  ['scammer', 'reportScammer'],
]

function ListingReportBlock({ listingId, dark, ink, muted, card, line }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('sold')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function submit() {
    if (!reason) {
      setError(t('report_reason_required'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await api(`/api/listings/${listingId}/report/`, {
        method: 'POST',
        body: { reason, text: text.trim() },
      })
      setNote(t('reportOk'))
      setText('')
      setReason('sold')
      setOpen(false)
    } catch (err) {
      setError(errorText(err, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ marginHorizontal: 16, marginTop: 16, marginBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: dark ? '#1b2836' : '#f4f6f8', borderWidth: 1, borderColor: line }}>
        <Text style={{ flex: 1, color: muted, fontSize: 14, fontWeight: '500', lineHeight: 20 }}>{t('safetyTip')}</Text>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#8bc34a', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>✓</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
        {note ? <Text style={{ color: '#1f7a4d', fontWeight: '700', fontSize: 13, flex: 1 }}>{note}</Text> : <View style={{ flex: 1 }} />}
        <Pressable onPress={() => { setOpen(true); setNote(''); setError('') }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#9aa6b2', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#6b7785', fontWeight: '800', fontSize: 13 }}>!</Text>
          </View>
          <Text style={{ color: muted, fontWeight: '600', fontSize: 14 }}>{t('reportListing')}</Text>
        </Pressable>
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(20,32,48,0.45)', justifyContent: 'center', padding: 16 }} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: card, borderRadius: 22, padding: 18, maxHeight: '90%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ color: ink, fontSize: 20, fontWeight: '800' }}>{t('reportTitle')}</Text>
              <Pressable onPress={() => setOpen(false)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: dark ? '#243446' : '#f1f4f7', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: muted, fontSize: 22 }}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              {REPORT_REASONS.map(([value, labelKey]) => (
                <Pressable key={value} onPress={() => setReason(value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, paddingVertical: 6 }}>
                  <View style={{
                    width: 20, height: 20, borderRadius: 10,
                    borderWidth: reason === value ? 6 : 2,
                    borderColor: reason === value ? '#6b7785' : '#c5ced8',
                  }}
                  />
                  <Text style={{ color: ink, fontWeight: '600', flex: 1 }}>{t(labelKey)}</Text>
                </Pressable>
              ))}
              <Text style={{ color: muted, fontSize: 13, fontWeight: '600', marginTop: 10, marginBottom: 8 }}>{t('reportCommentLabel')}</Text>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('reportCommentPlaceholder')}
                placeholderTextColor="#8aa0b8"
                multiline
                maxLength={2000}
                style={{
                  minHeight: 96, borderWidth: 1, borderColor: line, borderRadius: 14,
                  paddingHorizontal: 14, paddingVertical: 12, color: ink,
                  backgroundColor: dark ? '#121c27' : '#fff', textAlignVertical: 'top',
                }}
              />
              {error ? <Text style={{ color: colors.bad, marginTop: 8 }}>{error}</Text> : null}
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <Pressable onPress={() => setOpen(false)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: line, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: ink, fontWeight: '700' }}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={submit} disabled={busy} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>{busy ? t('sending') : t('reportSubmit')}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

export function DetailScreen({ route, navigation }) {
  const { id } = route.params
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const { theme } = usePrefs()
  const dark = theme === 'dark'
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { favorites, compare, toggle } = useSaved()
  const ink = dark ? '#e8eef5' : '#1b2a3a'
  const muted = dark ? '#9aabbd' : '#7b8794'
  const card = dark ? '#324860' : '#fff'
  const dockBg = dark ? '#1b2836' : '#fff'
  const dockInk = dark ? '#fff' : colors.navy
  const [item, setItem] = useState(null)
  const [similar, setSimilar] = useState([])
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState(0)
  const [busy, setBusy] = useState(false)
  const [limitOpen, setLimitOpen] = useState(false)

  const refreshTick = useRefreshTick()
  const { refreshControl } = usePullControl()
  useEffect(() => {
    let stop = false
    setPhoto(0)
    setError('')
    const detailKey = `listing:${id}`
    cacheRead(detailKey).then((cached) => {
      if (stop || !cached?.data) return
      setItem(cached.data)
    }).catch(() => {})
    apiCached(`/api/listings/${id}/`, { key: detailKey, ttl: 20 * 60 * 1000, auth: false })
      .then(({ data }) => {
        if (stop) return
        setItem(data)
        if (data.district?.id) {
          apiCached(`/api/listings/?district=${data.district.id}&page_size=9`, {
            key: `similar:${data.district.id}`,
            ttl: 15 * 60 * 1000,
          }).then(({ data: list }) => {
            if (stop) return
            setSimilar((list.results || []).filter((row) => row.id !== data.id).slice(0, 8))
          }).catch(() => {})
        }
      })
      .catch(() => {
        if (stop) return
        setItem((current) => {
          if (current) return current
          setError(t('notFound'))
          return current
        })
      })
    return () => { stop = true }
  }, [id, refreshTick])

  if (!item) {
    return (
      <View style={[styles.page, { backgroundColor: c.paper, paddingTop: insets.top }]}>
        <DetailHead navigation={navigation} title="" dark={dark} />
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} refreshControl={refreshControl}>
          {error ? <Text style={[styles.muted, { color: muted }]}>{error}</Text> : <DetailSkeleton />}
        </ScrollView>
      </View>
    )
  }

  const photos = (item.photos || []).map((row) => media(typeof row === 'string' ? row : row.url)).filter(Boolean)
  const liked = favorites.some((row) => row.id === item.id)
  const digits = item.contact?.opened ? String(item.contact.phone_display || '').replace(/\D/g, '') : ''
  const roomBit = item.rooms
    ? `${item.rooms}-${lang === 'tj' ? 'ҳуҷра' : lang === 'zh' ? '室' : 'комн.'}`
    : ''
  const title = [
    [roomBit, t('flatWord')].filter(Boolean).join(' '),
    item.floor ? `${item.floor} ${t('floor')}` : '',
    item.area ? `${Number(item.area)} ${t('m2')}` : '',
    pick(item.district, lang) || item.street,
  ].filter(Boolean).join(', ')
  const specs = [
    [t('floor'), item.floor ? floorText(item) : ''],
    [t('detailArea'), item.area ? `${Number(item.area)} ${t('m2')}` : ''],
    [t('furniture'), pick(item.furniture, lang)],
    [t('repairLabel'), pick(item.specs?.repair, lang)],
    [t('heatFilter'), pick(item.specs?.heating, lang)],
    [t('bathFilter'), pick(item.specs?.bathroom, lang)],
    [t('detailUtilities'), pick(item.utilities, lang)],
    [t('detailAudience'), pick(item.audience, lang)],
    [t('detailPrepay'), item.prepayment ? `${money(item.prepayment)} ${t('somoniShort')}` : ''],
    [t('detailAvailable'), item.available_from || ''],
    [t('district'), pick(item.district, lang)],
    [t('street'), item.street],
    item.contact?.opened && item.contact.house_number ? [t('house'), item.contact.house_number] : null,
    item.contact?.opened && item.contact.landmark ? [t('landmark'), item.contact.landmark] : null,
  ].filter((row) => row && row[1])
  const description = lang === 'tj' ? (item.description_tj || item.description_ru) : (item.description_ru || item.description_tj)

  async function reveal() {
    if (!user) {
      navigation.navigate('Login')
      return
    }
    const quota = item.quota
    if (quota && !quota.unlimited && !item.contact?.opened && quota.limit != null && quota.used >= quota.limit) {
      setLimitOpen(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      const data = await api(`/api/listings/${id}/reveal/`, { method: 'POST' })
      setItem((current) => ({
        ...current,
        contact: {
          ...current.contact,
          opened: true,
          phone_display: data.phone_display,
          house_number: data.house_number,
          landmark: data.landmark,
        },
        quota: { used: data.used, limit: data.limit, unlimited: data.unlimited },
      }))
    } catch (err) {
      if (err.code === 'tariff_required') setLimitOpen(true)
      else setError(errorText(err, t))
    } finally {
      setBusy(false)
    }
  }

  function fav() {
    const added = !liked
    toggle('favorites', item)
    setItem((current) => current ? { ...current, favorite_count: Math.max(0, (current.favorite_count || 0) + (added ? 1 : -1)) } : current)
  }

  const tabSpace = 64 + insets.bottom
  return (
    <View style={[styles.page, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <DetailHead navigation={navigation} title={title} dark={dark} />
      <ScrollView contentContainerStyle={{ paddingBottom: tabSpace + 72 }} refreshControl={refreshControl}>
        <View style={styles.pad}>
          <View style={styles.bar}>
            <View style={styles.meta}>
              <Text style={[styles.metaText, { color: muted }]}>{postedWhen(item.published_at || item.created_at, lang)}</Text>
              <Text style={[styles.metaText, { color: muted }]}>{item.view_count || 0}</Text>
              <Text style={[styles.metaText, { color: muted }]}>ID: {item.id}</Text>
              <Pressable onPress={fav} style={styles.fav}>
                <Text style={{ color: liked ? '#d23b3b' : '#1b2a3a', fontWeight: '800' }}>{liked ? '♥' : '♡'} {item.favorite_count || 0}</Text>
              </Pressable>
            </View>
            <Text style={[styles.price, { color: ink }]}>
              {item.price_deal ? t('priceDeal') : money(item.price)}
              {!item.price_deal ? <Text style={[styles.per, { color: c.muted }]}> {t('perMonth')}</Text> : null}
            </Text>
          </View>
        </View>
        <View style={styles.gallery}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => setPhoto(Math.round(event.nativeEvent.contentOffset.x / (W - 32)))}
          >
            {(photos.length ? photos : ['']).map((url, index) => (
              <View key={`${url}-${index}`} style={{ width: W - 32, height: 280 }}>
                {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} blurRadius={28} /> : null}
                {url ? <Image source={{ uri: url }} style={{ width: '100%', height: 280 }} resizeMode="contain" /> : null}
              </View>
            ))}
          </ScrollView>
          {photos.length > 1 ? (
            <View style={styles.dots}>
              {photos.map((url, index) => <View key={url} style={[styles.dot, photo % photos.length === index && styles.dotOn]} />)}
            </View>
          ) : null}
        </View>
        {photos.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
            {photos.map((url, index) => (
              <Pressable key={url} onPress={() => setPhoto(index)}>
                <Image source={{ uri: url }} style={[styles.thumb, photo % photos.length === index && styles.thumbOn]} />
              </Pressable>
            ))}
          </ScrollView>
        )}
        <View style={styles.specs}>
          {specs.map(([label, value]) => (
            <View key={label} style={styles.spec}>
              <Text style={[styles.dt, { color: dark ? '#a9b8c8' : '#8aa0b8' }]}>{label}</Text>
              <Text style={[styles.dd, { color: ink }]}>{value}</Text>
            </View>
          ))}
        </View>
        {description ? (
          <View style={styles.pad}>
            <Text style={[styles.h2, { color: ink }]}>{t('detailDesc')}</Text>
            <Text style={[styles.prose, { color: dark ? '#e8eef5' : '#3e556b' }]}>{description}</Text>
          </View>
        ) : null}
        {item.point?.lat != null && (
          <View style={styles.pad}>
            <Text style={[styles.h2, { color: ink }]}>{t('map')}</Text>
            <DetailMap
              lat={item.point.lat}
              lon={item.point.lon}
              address={[item.street, item.contact?.opened ? item.contact.house_number : '', pick(item.district, lang)].filter(Boolean).join(', ')}
              route={t('route')}
            />
          </View>
        )}
        {item.video ? (
          <View style={styles.pad}>
            <Text style={[styles.h2, { color: ink }]}>{t('video')}</Text>
            <Clip url={media(item.video)} />
          </View>
        ) : null}
        <View style={[styles.phone, { backgroundColor: card, borderColor: c.line }]}>
          {item.author?.name ? <Text style={[styles.phoneName, { color: dark ? '#fff' : '#1b2a3a' }]}>{item.author.name}</Text> : null}
          {!item.contact?.opened ? (
            <Btn title={user ? t('showPhone') : t('loginToPhone')} disabled={busy} onPress={reveal} />
          ) : null}
          {item.contact?.opened ? (
            <Pressable onPress={() => Linking.openURL(`tel:+${digits}`)}>
              <Text style={[styles.phoneBig, { color: dark ? '#fff' : '#314a64' }]}>{item.contact.phone_display}</Text>
            </Pressable>
          ) : (
            <Text style={[styles.phoneBig, { color: dark ? '#fff' : '#314a64' }]}>{item.contact?.masked || ''}</Text>
          )}
          {item.author?.id ? (
            <Pressable onPress={() => navigation.navigate('Listings', { owner: item.author.id })}>
              <Text style={[styles.author, { color: dark ? '#fff' : '#314a64' }]}>{t('authorListings')}</Text>
            </Pressable>
          ) : null}
          <Btn ghost title={t('writeMessage')} onPress={() => navigation.navigate('Messages', { listingId: item.id })} />
          <View style={styles.msgs}>
            {item.whatsapp ? <Pressable onPress={() => digits && Linking.openURL(`https://wa.me/${digits}`)}><Text style={styles.wa}>WhatsApp</Text></Pressable> : null}
            {item.telegram ? <Pressable onPress={() => digits && Linking.openURL(`https://t.me/+${digits}`)}><Text style={styles.tg}>Telegram</Text></Pressable> : null}
          </View>
          {!item.contact?.opened ? <Text style={[styles.hint, { color: dark ? '#a9b8c8' : '#51667a' }]}>{t('houseHidden')}</Text> : null}
          <VerifyBadge item={item} />
          {item.quota && !item.quota.unlimited ? <Text style={[styles.hint, { color: dark ? '#a9b8c8' : '#51667a' }]}>{t('phoneLeft', { used: item.quota.used, limit: item.quota.limit ?? '—' })}</Text> : null}
          {error ? <Text style={styles.err}>{error}</Text> : null}
        </View>
        <ListingReportBlock
          listingId={item.id}
          dark={dark}
          ink={ink}
          muted={muted}
          card={card}
          line={c.line}
        />
        {similar.length > 0 && (
          <View style={styles.pad}>
            <Text style={[styles.h2, { color: ink }]}>{t('similar')}</Text>
            {similar.map((row) => (
              <ListingCard
                key={row.id}
                item={row}
                favored={favorites.some((saved) => saved.id === row.id)}
                chosen={compare.some((saved) => saved.id === row.id)}
                onPress={() => navigation.push('Detail', { id: row.id })}
                onFav={() => toggle('favorites', row)}
                onCompare={() => toggle('compare', row)}
              />
            ))}
          </View>
        )}
      </ScrollView>
      <View style={[styles.dock, { bottom: tabSpace + 8, backgroundColor: dockBg }]}>
        <Pressable style={styles.dockMain} onPress={item.contact?.opened ? () => Linking.openURL(`tel:+${digits}`) : reveal}>
          <Text style={[styles.dockText, { color: dockInk }]} numberOfLines={1}>
            {item.contact?.opened ? item.contact.phone_display : item.contact?.masked}
          </Text>
        </Pressable>
        {item.whatsapp ? (
          <Pressable
            style={[styles.dockMsg, { backgroundColor: dark ? '#12301f' : '#effaf3' }]}
            onPress={() => (digits ? Linking.openURL(`https://wa.me/${digits}`) : reveal())}
          >
            <Icon name="whatsapp" size={22} color="#25D366" />
          </Pressable>
        ) : null}
        {item.telegram ? (
          <Pressable
            style={[styles.dockMsg, { backgroundColor: dark ? '#102433' : '#eef8fd' }]}
            onPress={() => (digits ? Linking.openURL(`https://t.me/+${digits}`) : reveal())}
          >
            <Icon name="telegram" size={22} color="#2AABEE" />
          </Pressable>
        ) : null}
      </View>
      <DetailTabs navigation={navigation} />
      <Modal visible={limitOpen} transparent animationType="fade" onRequestClose={() => setLimitOpen(false)}>
        <Pressable style={styles.veil} onPress={() => setLimitOpen(false)}>
          <Pressable style={[styles.card, { backgroundColor: card }]} onPress={() => {}}>
            <Text style={[styles.h2, { color: ink }]}>{t('limitTitle')}</Text>
            <Text style={[styles.prose, { color: dark ? '#e8eef5' : '#3e556b' }]}>{t('tariff_required')}</Text>
            <Btn title={t('upgrade')} onPress={() => { setLimitOpen(false); navigation.navigate('Tariffs') }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

function DetailHead({ navigation, title, dark }) {
  const ink = dark ? '#e8eef5' : '#1b2a3a'
  return (
    <View style={styles.head}>
      <BackButton dark={dark} onPress={() => navigation.goBack()} />
      <Text numberOfLines={2} style={[styles.headTitle, { color: ink }]}>{title}</Text>
    </View>
  )
}

function DetailTabs({ navigation }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const { favorites } = useSaved()
  const dark = usePrefs().theme === 'dark'
  const c = useColors()
  const insets = useSafeAreaInsets()
  const muted = dark ? '#a9b8c8' : c.muted
  const items = [
    ['Home', t('footHome'), 'home'],
    ['Favorites', t('navFavorites'), 'heart'],
    ['Add', t('navAdd'), 'plus'],
    ['Offers', t('navOffers'), 'suggest'],
    ['Cabinet', user ? t('navProfile') : t('navLogin'), 'user'],
  ]
  function go(key) {
    if (key === 'Add') {
      if (!user) navigation.navigate('Login', { after: 'Add' })
      else if (user.can_post) navigation.navigate('Post')
      else navigation.navigate('Tariffs')
      return
    }
    if (key === 'Cabinet' && !user) {
      navigation.navigate('Login', { after: 'Cabinet' })
      return
    }
    navigation.navigate('Tabs', { screen: key })
  }
  return (
    <View style={[styles.tabs, { backgroundColor: dark ? 'rgba(16,24,32,0.96)' : 'rgba(255,255,255,0.96)', borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 6) }]}>
      {items.map(([key, label, icon]) => (
        <Pressable key={key} onPress={() => go(key)} style={styles.tab}>
          {key === 'Add' ? (
            <View style={[styles.plus, { backgroundColor: dark ? '#fff' : colors.navy }]}>
              <Icon name="plus" size={22} color={dark ? colors.navy : '#fff'} />
            </View>
          ) : (
            <View>
              <Icon name={icon} size={22} color={muted} filled={key === 'Favorites' && favorites.length > 0} />
              {key === 'Favorites' && favorites.length > 0 ? (
                <View style={[styles.badge, { backgroundColor: dark ? '#fff' : colors.navy }]}>
                  <Text style={{ color: dark ? colors.navy : '#fff', fontSize: 10, fontWeight: '800' }}>{favorites.length}</Text>
                </View>
              ) : null}
            </View>
          )}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: muted, fontSize: 11, fontWeight: '700', marginTop: key === 'Add' ? 0 : 2, textAlign: 'center' }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function mapText(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

function detailMapHtml(lat, lon, address, route) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#m{height:100%;margin:0}
.leaflet-control-attribution{display:none}
.pin-tip{background:#fff;border:0;border-radius:14px;color:#1b2a3a;box-shadow:0 8px 20px rgba(20,40,61,.16);padding:8px 10px}
.pin-tip strong{display:block}
.pin-tip span{display:block;margin-top:2px;color:#5c7590;font-size:12px;font-weight:600}
</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('m', { scrollWheelZoom: false }).setView([${lat}, ${lon}], 15);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }).addTo(map);
const icon = L.divIcon({
  className: 'map-pin',
  html: '<svg viewBox="0 0 32 42" width="32" height="42"><path fill="#1F3B5C" d="M16 0C7.2 0 0 7.2 0 16c0 12 16 26 16 26s16-14 16-26C32 7.2 24.8 0 16 0z"/><circle cx="16" cy="15" r="6" fill="#fff"/></svg>',
  iconSize: [32, 42],
  iconAnchor: [16, 42],
});
const marker = L.marker([${lat}, ${lon}], { icon }).addTo(map);
marker.bindTooltip('<strong>${mapText(address)}</strong><span>${mapText(route)}</span>', { direction: 'top', offset: [0, -36], opacity: 1, className: 'pin-tip', permanent: true }).openTooltip();
marker.on('click', () => window.ReactNativeWebView.postMessage('route'));
setTimeout(() => map.invalidateSize(), 200);
</script></body></html>`
}

function DetailMap({ lat, lon, address, route }) {
  return (
    <View style={styles.map}>
      <WebView
        originWhitelist={['*']}
        source={{ html: detailMapHtml(lat, lon, address, route) }}
        style={{ flex: 1, backgroundColor: '#e7eef3' }}
        onMessage={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`)}
        scrollEnabled={false}
      />
    </View>
  )
}

function Clip({ url }) {
  const player = useVideoPlayer(url, (value) => { value.loop = false })
  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      style={styles.player}
    />
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  head: { flexDirection: 'row', alignItems: 'center', paddingRight: 12, paddingLeft: 4, minHeight: 48 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1, fontSize: 16, fontWeight: '700', lineHeight: 20 },
  tabs: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, flexDirection: 'row', paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 48 },
  plus: { width: 46, height: 46, marginTop: -18, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -10, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  pad: { paddingHorizontal: 16, paddingTop: 8 },
  map: { height: 400, marginTop: 4, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#d7e0e8' },
  player: { width: '100%', height: 220, marginTop: 8, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000' },
  title: { fontSize: 22, fontWeight: '600', color: '#1b2a3a', letterSpacing: -0.3, lineHeight: 28 },
  bar: { marginTop: 8, marginBottom: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  metaText: { color: '#7b8794', fontSize: 13, fontWeight: '600' },
  fav: { backgroundColor: '#fff', minHeight: 32, borderRadius: 999, paddingHorizontal: 10, justifyContent: 'center' },
  price: { marginTop: 8, fontSize: 22, fontWeight: '700', color: '#1b2a3a' },
  per: { fontSize: 12, fontWeight: '600', color: colors.muted },
  gallery: { marginHorizontal: 16, height: 280, borderRadius: 28, overflow: 'hidden', backgroundColor: '#d5dde6' },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.75)' },
  dotOn: { width: 14, backgroundColor: '#fff' },
  thumbs: { gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  thumb: { width: 84, height: 64, borderRadius: 16 },
  thumbOn: { borderWidth: 2, borderColor: '#8aa0b8' },
  specs: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, marginTop: 14 },
  spec: { width: '50%', paddingVertical: 8, paddingRight: 10 },
  dt: { color: '#8aa0b8', fontSize: 13 },
  dd: { color: '#1b2a3a', fontWeight: '600', marginTop: 3 },
  h2: { fontSize: 22, fontWeight: '600', color: '#1b2a3a', marginBottom: 8, marginTop: 8 },
  prose: { color: '#3e556b', lineHeight: 24, fontWeight: '500' },
  phone: { margin: 16, backgroundColor: '#fff', borderRadius: 28, padding: 18, borderWidth: 1, borderColor: colors.line },
  phoneName: { fontSize: 18, fontWeight: '700', color: '#1b2a3a', marginBottom: 6 },
  phoneBig: { fontSize: 24, fontWeight: '600', color: '#314a64', marginVertical: 6 },
  author: { color: '#314a64', fontWeight: '600', marginBottom: 8 },
  msgs: { flexDirection: 'row', gap: 16, marginTop: 8 },
  wa: { color: '#25D366', fontWeight: '800' },
  tg: { color: '#2AABEE', fontWeight: '800' },
  hint: { color: '#51667a', marginTop: 8, lineHeight: 20 },
  err: { color: colors.bad, marginTop: 8 },
  dock: {
    position: 'absolute', left: 12, right: 12, bottom: 12, minHeight: 52, borderRadius: 18,
    backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingLeft: 14, paddingRight: 8, paddingVertical: 6,
    shadowColor: '#14283d', shadowOpacity: 0.18, shadowRadius: 12, elevation: 6,
  },
  dockMain: { flex: 1, minWidth: 0, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  dockText: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  dockMsg: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  veil: { flex: 1, backgroundColor: 'rgba(20,40,61,0.45)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18 },
  muted: { color: colors.muted, padding: 20 },
})
