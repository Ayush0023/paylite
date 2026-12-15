import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, onUnauthorized, tokenStore } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => !!tokenStore.get())

  useEffect(() => {
    let alive = true
    if (tokenStore.get()) {
      api.me()
        .then((u) => { if (alive) setUser(u) })
        .catch(() => { if (alive) { tokenStore.set(null); setUser(null) } })
        .finally(() => { if (alive) setLoading(false) })
    }
    const off = onUnauthorized(() => setUser(null))
    return () => { alive = false; off() }
  }, [])

  const acceptAuth = useCallback((res) => {
    tokenStore.set(res.token)
    setUser(res.user)
    return res.user
  }, [])

  const login = useCallback(async (identifier, password) => acceptAuth(await api.login(identifier, password)), [acceptAuth])
  const register = useCallback(async (data) => acceptAuth(await api.register(data)), [acceptAuth])
  const logout = useCallback(() => {
    tokenStore.set(null)
    setUser(null)
  }, [])
  const refresh = useCallback(async () => {
    try {
      const u = await api.me()
      setUser(u)
      return u
    } catch {
      return null
    }
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, logout, refresh, setUser }), [user, loading, login, register, logout, refresh])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
