
import DevicesSection from '../../features/messenger/components/DevicesSection'

function DevicesPage() {
  return (
    <main className="devices-page">
      <header className="devices-page__header">
        <h1>Устройства</h1>
        <p>
          Управление устройствами, подключёнными к вашему аккаунту.
        </p>
      </header>

      <DevicesSection />
    </main>
  )
}

export default DevicesPage
