
import {
  getPushConfig,
  subscribePush,
  unsubscribePush,
} from '../api/push'

function ensurePushSupport(): void {
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    throw new Error(
      'Этот браузер не поддерживает Web Push уведомления',
    )
  }
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value
    .replace(/-/g, '+')
    .replace(/_/g, '/')

  const padded = normalized.padEnd(
    Math.ceil(normalized.length / 4) * 4,
    '=',
  )

  let binary: string

  try {
    binary = atob(padded)
  } catch {
    throw new Error('Сервер вернул некорректный VAPID-ключ')
  }

  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  if (bytes.length !== 65) {
    throw new Error('Некорректная длина VAPID-ключа')
  }

  return bytes
}

function areKeysEqual(
  first: ArrayBuffer | null,
  second: Uint8Array<ArrayBuffer>,
): boolean {
  if (!first) return false

  const firstBytes = new Uint8Array(first)

  if (firstBytes.length !== second.length) {
    return false
  }

  return firstBytes.every(
    (value, index) => value === second[index],
  )
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/service-worker.js')

  return navigator.serviceWorker.ready
}

export async function isPushLocallyEnabled(): Promise<boolean> {
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return false
  }

  const registration =
    await navigator.serviceWorker.getRegistration('/')

  if (!registration) {
    return false
  }

  const subscription =
    await registration.pushManager.getSubscription()

  return Boolean(subscription)
}

export async function enableWebPush(): Promise<void> {
  ensurePushSupport()

  const config = await getPushConfig()

  if (!config.enabled || !config.vapid_public_key) {
    throw new Error(
      'Web Push отключён на сервере. Обратитесь к администратору.',
    )
  }

  let permission = Notification.permission

  if (permission === 'default') {
    permission = await Notification.requestPermission()
  }

  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Разрешение на уведомления запрещено в настройках браузера.'
        : 'Разрешение на уведомления не получено.',
    )
  }

  const applicationServerKey = decodeBase64Url(
    config.vapid_public_key,
  )

  const registration = await getReadyRegistration()

  let subscription =
    await registration.pushManager.getSubscription()

  if (
    subscription &&
    !areKeysEqual(
      subscription.options.applicationServerKey,
      applicationServerKey,
    )
  ) {
    await subscription.unsubscribe()
    subscription = null
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    })
  }

  const json = subscription.toJSON()

  if (
    !subscription.endpoint ||
    !json.keys?.p256dh ||
    !json.keys.auth
  ) {
    throw new Error(
      'Браузер вернул неполные данные Push-подписки',
    )
  }

  await subscribePush({
    endpoint: subscription.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  })
}

export async function disableWebPush(): Promise<void> {
  ensurePushSupport()

  const registration =
    await navigator.serviceWorker.getRegistration('/')

  const subscription = registration
    ? await registration.pushManager.getSubscription()
    : null

  // Сначала удаляем серверную подписку.
  // Если запрос завершится ошибкой, локальная подписка останется.
  await unsubscribePush()

  if (subscription) {
    await subscription.unsubscribe()
  }
}
