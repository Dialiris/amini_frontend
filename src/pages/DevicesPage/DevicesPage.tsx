
import { useNavigate } from 'react-router-dom'

import DevicesSection from '../../features/messenger/components/DevicesSection'

import './DevicesPage.css'

function DevicesPage() {
  const navigate = useNavigate()

  return (
    <main className="devices-page">
      <header className="devices-page__header">
        <div className="devices-page__heading">
          <div>
            <span className="devices-page__eyebrow">
              НАСТРОЙКИ / БЕЗОПАСНОСТЬ
            </span>
            <h1>Мои устройства</h1>
            <p>
              Здесь можно просмотреть устройства, подключённые к аккаунту,
              изменить их названия или отозвать доступ.
            </p>
          </div>

          <button
            type="button"
            className="devices-page__close"
            onClick={() => navigate('/settings')}
            aria-label="Закрыть управление устройствами"
            title="Вернуться в настройки"
          >
            ×
          </button>
        </div>
      </header>

      <DevicesSection />
    </main>
  )
}

export default DevicesPage
