
import { Navigate, createBrowserRouter } from 'react-router-dom'

import { ProtectedRoute } from './router/ProtectedRoute'

import LoginPage from '../pages/LoginPage/LoginPage'
import RegisterPage from '../pages/RegisterPage/RegisterPage'
import MessengerPage from '../pages/MessengerPage/MessengerPage'
import SettingsPage from '../pages/SettingsPage/SettingsPage'
import DevicesPage from '../pages/DevicesPage/DevicesPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/login" replace />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/register',
    element: <RegisterPage />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/messenger',
        element: <MessengerPage />,
      },
      {
        path: '/settings',
        element: <SettingsPage />,
      },
      {
        path: '/devices',
        element: <DevicesPage />,
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/login" replace />,
  },
])
