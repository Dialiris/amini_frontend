
import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../providers/auth-context'

export function ProtectedRoute() {
  const { status } = useAuth()

  if (status === 'loading') {
    return <div>Проверяем авторизацию...</div>
  }

  if (status === 'error') {
    return (
      <div>
        <p>
          Не удалось проверить авторизацию.
          Проверьте подключение к серверу.
        </p>
        <button onClick={() => window.location.reload()}>
          Повторить
        </button>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
