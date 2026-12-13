
import { useCallback, useEffect, useRef, useState } from 'react'

import { getChats } from '../api/get-chats'
import { getUsers } from '../api/get-users'

import type { Chat } from '../types/chat'
import type { MessengerUser } from '../types/user'

interface MessengerData {
  chats: Chat[]
  users: MessengerUser[]
  isLoadingChats: boolean
  isLoadingUsers: boolean
  chatsError: string
  usersError: string
  searchUsers: (query: string) => Promise<void>
}

export function useMessengerData(): MessengerData {
  const [chats, setChats] = useState<Chat[]>([])
  const [users, setUsers] = useState<MessengerUser[]>([])
  const [isLoadingChats, setIsLoadingChats] = useState(true)
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [chatsError, setChatsError] = useState('')
  const [usersError, setUsersError] = useState('')

  const searchRequestId = useRef(0)

  const searchUsers = useCallback(async (query: string) => {
    const requestId = ++searchRequestId.current

    setIsLoadingUsers(true)
    setUsersError('')

    try {
      const response = await getUsers({
        q: query.trim() || undefined,
        limit: 50,
      })

      if (requestId !== searchRequestId.current) return

      setUsers(response.items)
    } catch (requestError) {
      if (requestId !== searchRequestId.current) return

      setUsersError(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось загрузить пользователей',
      )
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoadingUsers(false)
      }
    }
  }, [])

  useEffect(() => {
    let isActive = true

    async function loadChats() {
      try {
        const response = await getChats()

        if (isActive) {
          setChats(response.items)
        }
      } catch (requestError) {
        if (isActive) {
          setChatsError(
            requestError instanceof Error
              ? requestError.message
              : 'Не удалось загрузить чаты',
          )
        }
      } finally {
        if (isActive) {
          setIsLoadingChats(false)
        }
      }
    }

    void loadChats()
    void Promise.resolve().then(() => searchUsers(''))

    return () => {
      isActive = false
      searchRequestId.current += 1
    }
  }, [searchUsers])

  return {
    chats,
    users,
    isLoadingChats,
    isLoadingUsers,
    chatsError,
    usersError,
    searchUsers,
  }
}
