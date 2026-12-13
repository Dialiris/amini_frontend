
import type { ReactNode } from 'react'

import './MessengerLayout.css'

interface MessengerLayoutProps {
  sidebar: ReactNode
  children: ReactNode
  profile?: ReactNode
  isProfileOpen?: boolean
  isChatOpen?: boolean
}

function MessengerLayout({
  sidebar,
  children,
  profile,
  isProfileOpen = false,
  isChatOpen = false,
}: MessengerLayoutProps) {
  const layoutClassName = [
    'messenger-layout',
    isProfileOpen && 'messenger-layout--profile-open',
    isChatOpen && 'messenger-layout--chat-open',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <main className={layoutClassName}>
      <aside className="messenger-layout__sidebar">
        {sidebar}
      </aside>

      <section className="messenger-layout__content">
        {children}
      </section>

      {isProfileOpen && profile && (
        <aside className="messenger-layout__profile">
          {profile}
        </aside>
      )}
    </main>
  )
}

export default MessengerLayout
