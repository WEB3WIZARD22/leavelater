// Shows the messages of this page, also when the page is open behind another app. It saves nothing and sends nothing.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(clients.matchAll({ type: 'window' }).then((pages) => {
    const page = pages.find((p) => p.url === event.notification.data) ?? pages[0]
    return page ? page.focus() : clients.openWindow(event.notification.data)
  }))
})
