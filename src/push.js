import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { api, hasSession } from './api'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

const PROJECT_ID =
  Constants.easConfig?.projectId
  || Constants.expoConfig?.extra?.eas?.projectId
  || '37b054e3-3f9f-4771-a9a1-ecae196fbeb2'

let androidChannelReady = false

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android' || androidChannelReady) return
  await Notifications.setNotificationChannelAsync('listings', {
    name: 'Объявления',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 180, 250],
    lightColor: '#1F3B5C',
  })
  await Notifications.setNotificationChannelAsync('news', {
    name: 'Новости',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 180, 250],
    lightColor: '#1F3B5C',
  })
  androidChannelReady = true
}

export async function registerPushToken() {
  if (!Device.isDevice) return null
  if (!(await hasSession())) return null
  await ensureAndroidChannel()
  const current = await Notifications.getPermissionsAsync()
  let status = current.status
  if (status !== 'granted') {
    const asked = await Notifications.requestPermissionsAsync()
    status = asked.status
  }
  if (status !== 'granted') return null
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID })).data
  if (!token) return null
  await api('/api/me/push-token/', {
    method: 'POST',
    body: {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : (Platform.OS === 'android' ? 'android' : 'unknown'),
      device_name: Device.modelName || Device.deviceName || '',
    },
  })
  return token
}

export async function unregisterPushToken(token) {
  if (!(await hasSession())) return
  try {
    await api('/api/me/push-token/', {
      method: 'DELETE',
      body: token ? { token } : {},
    })
  } catch {
    /* ignore logout race */
  }
}

export function listingIdFromNotification(notification) {
  const data = notification?.request?.content?.data || notification?.data || {}
  const raw = data.listingId || data.listing_id
  if (raw != null && String(raw).trim()) return Number(raw)
  const href = String(data.href || '')
  const match = href.match(/\/listings\/(\d+)/)
  return match ? Number(match[1]) : null
}

export function addNotificationListeners({ onReceive, onRespond }) {
  const received = Notifications.addNotificationReceivedListener((item) => {
    if (onReceive) onReceive(item)
  })
  const responded = Notifications.addNotificationResponseReceivedListener((response) => {
    if (onRespond) onRespond(response)
  })
  return () => {
    received.remove()
    responded.remove()
  }
}

export async function getLastNotificationListingId() {
  const response = await Notifications.getLastNotificationResponseAsync()
  if (!response) return null
  return listingIdFromNotification(response.notification)
}
