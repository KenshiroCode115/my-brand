import { useState, useEffect, useCallback } from 'react'
import { api } from '../lib/api'
import { useGameStore } from '../store/gameStore'
import { connectSocket, disconnectSocket } from '../socket'

export function useAuth() {
  const [loading, setLoading] = useState(true)
  const { token, user, setAuth, clearAuth } = useGameStore()

  useEffect(() => {
    async function restoreSession() {
      const storedToken = localStorage.getItem('qr_token')
      if (!storedToken) {
        setLoading(false)
        return
      }
      try {
        const userData = await api.getMe(storedToken)
        setAuth(storedToken, userData)
        connectSocket(storedToken)
      } catch (err) {
        // Token is invalid or expired
        localStorage.removeItem('qr_token')
      } finally {
        setLoading(false)
      }
    }

    restoreSession()
  }, [])

  const login = useCallback(async (email, password) => {
    const { token: newToken, user: newUser } = await api.login(email, password)
    localStorage.setItem('qr_token', newToken)
    setAuth(newToken, newUser)
    connectSocket(newToken)
    return newUser
  }, [setAuth])

  const register = useCallback(async (username, email, password) => {
    const { token: newToken, user: newUser } = await api.register(username, email, password)
    localStorage.setItem('qr_token', newToken)
    setAuth(newToken, newUser)
    connectSocket(newToken)
    return newUser
  }, [setAuth])

  const logout = useCallback(() => {
    localStorage.removeItem('qr_token')
    clearAuth()
    disconnectSocket()
  }, [clearAuth])

  return { loading, user, token, login, register, logout }
}
