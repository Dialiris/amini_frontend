
import type { AuthUser } from '../types/login'

export interface AuthSession {
  accessToken: string
  deviceId?: string
  user?: AuthUser
}

interface StoredDevice {
  userId: string
  username: string
  deviceId: string
}

type StoredDevices = Record<string, StoredDevice>

const USER_STORAGE_KEY = 'amini_user'
const DEVICE_STORAGE_KEY = 'amini_device'
const DEVICES_STORAGE_KEY = 'amini_devices'

let currentSession: AuthSession | null = null

function normalizeUsername(username: string): string {
  return username.trim().toLowerCase()
}

function getStoredUser(): AuthUser | undefined {
  try {
    const storedUser = sessionStorage.getItem(USER_STORAGE_KEY)

    if (!storedUser) {
      return undefined
    }

    const user: unknown = JSON.parse(storedUser)

    if (
      typeof user === 'object' &&
      user !== null &&
      'id' in user &&
      'username' in user &&
      'created_at' in user &&
      typeof user.id === 'string' &&
      typeof user.username === 'string' &&
      typeof user.created_at === 'number'
    ) {
      return user as AuthUser
    }

    return undefined
  } catch {
    return undefined
  }
}

function getStoredDevices(): StoredDevices {
  try {
    const storedDevices = localStorage.getItem(DEVICES_STORAGE_KEY)

    if (!storedDevices) {
      return {}
    }

    const devices: unknown = JSON.parse(storedDevices)

    if (
      typeof devices === 'object' &&
      devices !== null &&
      !Array.isArray(devices)
    ) {
      return devices as StoredDevices
    }

    return {}
  } catch {
    return {}
  }
}

function saveStoredDevices(devices: StoredDevices): void {
  localStorage.setItem(
    DEVICES_STORAGE_KEY,
    JSON.stringify(devices),
  )
}

function migrateLegacyDevice(): void {
  const devices = getStoredDevices()

  try {
    const storedDevice = localStorage.getItem(DEVICE_STORAGE_KEY)

    if (!storedDevice) {
      return
    }

    const device: unknown = JSON.parse(storedDevice)

    if (
      typeof device === 'object' &&
      device !== null &&
      'userId' in device &&
      'username' in device &&
      'deviceId' in device &&
      typeof device.userId === 'string' &&
      typeof device.username === 'string' &&
      typeof device.deviceId === 'string'
    ) {
      const key = normalizeUsername(device.username)

      if (!devices[key]) {
        devices[key] = {
          userId: device.userId,
          username: device.username,
          deviceId: device.deviceId,
        }

        saveStoredDevices(devices)
      }
    }
  } catch {
    // Повреждённая старая запись не должна мешать авторизации.
  }
}

export function getRememberedDeviceId(
  username: string,
): string | null {
  migrateLegacyDevice()

  const devices = getStoredDevices()
  const key = normalizeUsername(username)
  const device = devices[key]

  if (
    device &&
    typeof device.deviceId === 'string' &&
    device.deviceId.length > 0
  ) {
    return device.deviceId
  }

  return null
}

export function setSession(session: AuthSession): void {
  currentSession = session

  if (session.user) {
    sessionStorage.setItem(
      USER_STORAGE_KEY,
      JSON.stringify(session.user),
    )
  }

  if (session.user && session.deviceId) {
    migrateLegacyDevice()

    const devices = getStoredDevices()
    const key = normalizeUsername(session.user.username)

    devices[key] = {
      userId: session.user.id,
      username: session.user.username,
      deviceId: session.deviceId,
    }

    saveStoredDevices(devices)
  }
}

export function getAccessToken(): string | null {
  return currentSession?.accessToken ?? null
}

export function getCurrentSession(): AuthSession | null {
  if (!currentSession) {
    return null
  }

  return {
    ...currentSession,
    user: currentSession.user ?? getStoredUser(),
  }
}

export function clearSession(): void {
  currentSession = null
  sessionStorage.removeItem(USER_STORAGE_KEY)
}
