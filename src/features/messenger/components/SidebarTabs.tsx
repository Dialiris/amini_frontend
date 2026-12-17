
import './SidebarTabs.css'

type SidebarTab = 'chats' | 'users'

interface SidebarTabsProps {
  activeTab: SidebarTab
  onTabChange: (tab: SidebarTab) => void
}

function SidebarTabs({
  activeTab,
  onTabChange,
}: SidebarTabsProps) {
  return (
    <div className="sidebar-tabs">
      <button
        type="button"
        className={`sidebar-tabs__button ${
          activeTab === 'chats' ? 'is-active' : ''
        }`}
        onClick={() => onTabChange('chats')}
      >
        Чаты
      </button>

      <button
        type="button"
        className={`sidebar-tabs__button ${
          activeTab === 'users' ? 'is-active' : ''
        }`}
        onClick={() => onTabChange('users')}
      >
        Пользователи
      </button>
    </div>
  )
}

export default SidebarTabs
