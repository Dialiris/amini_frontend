
self.addEventListener('push', (event) => {
  let payload = {}

  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = {}
  }

  const title =
    typeof payload.title === 'string'
      ? payload.title
      : 'Новое сообщение'

  const options = {
    body: 'Откройте Amini, чтобы прочитать сообщение.',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag:
      typeof payload.chat_id === 'string'
        ? `amini-${payload.chat_id}`
        : 'amini-message',
    data: {
      url: '/messenger',
      chatId:
        typeof payload.chat_id === 'string'
          ? payload.chat_id
          : null,
      messageId:
        typeof payload.message_id === 'string'
          ? payload.message_id
          : null,
    },
  }

  event.waitUntil(
    self.registration.showNotification(title, options),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = new URL(
    event.notification.data?.url || '/messenger',
    self.location.origin,
  ).href

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then(async (clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin)) {
          await client.navigate(targetUrl)
          await client.focus()
          return
        }
      }

      await self.clients.openWindow(targetUrl)
    }),
  )
})
