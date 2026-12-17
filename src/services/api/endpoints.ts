
export const API_ENDPOINTS = {
  health: '/healthz',
  readiness: '/readyz',

  auth: {
    register: '/register',
    login: '/login',
    refresh: '/auth/refresh',
    logout: '/logout',
    changePassword: '/auth/change-password',
  },

  users: {
    list: '/users',
    keys: (userId: string) => `/users/${userId}/keys`,
  },

  devices: {
    list: '/devices',
    publishKey: '/devices',
    detail: (deviceId: string) => `/devices/${deviceId}`,
    keyBackup: (deviceId: string) =>
      `/devices/${deviceId}/key-backup`,
  },

  keyBackups: {
    list: '/me/key-backups',
  },

  chats: {
    list: '/chats',
    detail: (chatId: string) => `/chats/${chatId}`,
    notifications: (chatId: string) =>
      `/chats/${chatId}/notifications`,
  },

  groups: {
    list: '/groups',
    create: '/groups',
    detail: (chatId: string) => `/groups/${chatId}`,
    members: (chatId: string) => `/groups/${chatId}/members`,
    member: (chatId: string, userId: string) =>
      `/groups/${chatId}/members/${userId}`,
  },

  history: '/history',
  historyRecovery: '/history/recovery',
  sync: '/sync',

  files: {
    upload: '/files',
    download: (fileId: string) => `/files/${fileId}`,
  },

  push: {
    config: '/push/config',
    subscribe: '/push/subscribe',
    unsubscribe: '/push/subscribe',
  },

  me: {
    export: '/me/export',
    delete: '/me',
  },

  websocket: '/ws',
} as const
