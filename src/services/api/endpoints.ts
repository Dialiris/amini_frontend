export const API_ENDPOINTS = {
  health: '/healthz',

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
    create: '/devices',
    detail: (deviceId: string) => `/devices/${deviceId}`,
  },

  chats: {
    list: '/chats',
    detail: (chatId: string) => `/chats/${chatId}`,
  },

  groups: {
    list: '/groups',
    create: '/groups',
    detail: (chatId: string) => `/groups/${chatId}`,
  },

  history: '/history',
  sync: '/sync',

  files: {
    upload: '/files',
    download: (fileId: string) => `/files/${fileId}`,
  },

  push: {
    subscribe: '/push/subscribe',
  },

  websocket: '/ws',
} as const