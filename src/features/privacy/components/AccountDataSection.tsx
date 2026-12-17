
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../../app/providers/auth-context'
import { getCurrentSession } from '../../auth/model/session'
import {
  deleteAccount,
  exportAccountData,
} from '../api/account-data'
import { clearLocalAccountData } from '../services/local-account-data'

import './AccountDataSection.css'

function formatExportDate(timestamp: number): string {
  const date = new Date(timestamp)

  if (!Number.isFinite(date.getTime())) {
    return 'unknown-date'
  }

  return date.toISOString().replace(/[:.]/g, '-')
}

function downloadExport(data: Awaited<ReturnType<typeof exportAccountData>>) {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: 'application/json;charset=utf-8' },
  )

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = `amini-account-export-${formatExportDate(data.exported_at)}.json`

  document.body.appendChild(link)
  link.click()
  link.remove()

  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function AccountDataSection() {
  const navigate = useNavigate()
  const { unauthenticate } = useAuth()

  const session = getCurrentSession()
  const user = session?.user

  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportMessage, setExportMessage] = useState('')

  const [confirmationUsername, setConfirmationUsername] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  async function handleExport() {
    setIsExporting(true)
    setExportError('')
    setExportMessage('')

    try {
      const data = await exportAccountData()

      downloadExport(data)
      setExportMessage('Экспорт аккаунта подготовлен и скачан.')
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : 'Не удалось экспортировать данные аккаунта',
      )
    } finally {
      setIsExporting(false)
    }
  }

  async function handleDeleteAccount() {
    if (!user?.id || !user.username) {
      setDeleteError('Не удалось определить текущий аккаунт.')
      return
    }

    if (confirmationUsername.trim() !== user.username) {
      setDeleteError('Введённое имя пользователя не совпадает.')
      return
    }

    const confirmed = window.confirm(
      'Удаление аккаунта необратимо. Сервер отзовёт устройства и сессии, ' +
        'отключит Push и запланирует окончательную очистку данных. ' +
        'Продолжить?',
    )

    if (!confirmed) {
      return
    }

    setIsDeleting(true)
    setDeleteError('')

    try {
      await deleteAccount()

      const cleanupErrors = await clearLocalAccountData(
        user.id,
        user.username,
      )

      unauthenticate()
      navigate('/login', { replace: true })

      if (cleanupErrors.length > 0) {
        window.alert(
          'Аккаунт удалён на сервере, но локальная очистка выполнена не полностью:\n\n' +
            cleanupErrors.join('\n'),
        )
      } else {
        window.alert(
          'Аккаунт удалён. Локальные данные этого аккаунта на текущем устройстве очищены.',
        )
      }
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : 'Не удалось удалить аккаунт',
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section className="settings-page__section account-data">
      <h2>Данные аккаунта</h2>

      <div className="account-data__block">
        <div>
          <h3>Экспорт данных</h3>
          <p>
            Скачать JSON-файл с данными аккаунта, устройствами,
            чатами, отправленными сообщениями и метаданными.
          </p>
          <p className="account-data__hint">
            Экспорт не является резервной копией переписки:
            он не содержит ключи расшифровки и содержимое файлов.
          </p>
        </div>

        <button
          type="button"
          className="settings-page__primary"
          onClick={() => void handleExport()}
          disabled={isExporting || isDeleting}
        >
          {isExporting ? 'Подготовка…' : 'Скачать мои данные'}
        </button>
      </div>

      {exportError && (
        <p className="settings-page__feedback settings-page__feedback--error">
          {exportError}
        </p>
      )}

      {exportMessage && (
        <p className="settings-page__feedback settings-page__feedback--success">
          {exportMessage}
        </p>
      )}

      <div className="account-data__danger">
        <h3>Удаление аккаунта</h3>

        <p>
          Это действие необратимо. Сервер отзовёт все устройства
          и сессии, удалит Push-подписки и запланирует окончательную
          очистку данных через 30 суток.
        </p>

        <p>
          Уже скачанные экспорты и копии переписки на других устройствах
          этим действием не удаляются. Перед продолжением сохраните
          всё, что может понадобиться.
        </p>

        <label className="account-data__field">
          <span>
            Для подтверждения введи имя пользователя:{' '}
            <strong>{user?.username ?? 'не определено'}</strong>
          </span>

          <input
            type="text"
            value={confirmationUsername}
            onChange={(event) => {
              setConfirmationUsername(event.target.value)
              setDeleteError('')
            }}
            placeholder="Имя пользователя"
            autoComplete="off"
            disabled={isDeleting}
          />
        </label>

        <button
          type="button"
          className="account-data__delete"
          onClick={() => void handleDeleteAccount()}
          disabled={
            isDeleting ||
            !user?.username ||
            confirmationUsername.trim() !== user.username
          }
        >
          {isDeleting ? 'Удаление аккаунта…' : 'Удалить аккаунт'}
        </button>

        {deleteError && (
          <p className="settings-page__feedback settings-page__feedback--error">
            {deleteError}
          </p>
        )}
      </div>
    </section>
  )
}

export default AccountDataSection
