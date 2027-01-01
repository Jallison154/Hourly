import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { authAPI, userAPI } from '../services/api'
import type { User } from '../types'

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, name: string, inviteToken?: string) => Promise<void>
  logout: () => Promise<void>
  updateUser: (updates: Partial<User>) => Promise<void>
  refreshUser: () => Promise<void>
  completeSetup: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      userAPI.getProfile()
        .then(setUser)
        .catch((err: { response?: { status?: number }; isSessionExpired?: boolean }) => {
          if (err?.response?.status === 401 || (err as { isSessionExpired?: boolean }).isSessionExpired) {
            try {
              sessionStorage.setItem('sessionExpired', '1')
            } catch {
              /* ignore quota / private mode */
            }
          }
          localStorage.removeItem('token')
          setUser(null)
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const refreshUser = async () => setUser(await userAPI.getProfile())

  const completeSetup = async () => setUser(await userAPI.completeSetup())

  const login = async (email: string, password: string) => {
    await authAPI.login(email, password)
    // The sign-in response is only a summary; screens need the full profile (pay period, timezone…)
    await refreshUser()
  }

  const register = async (email: string, password: string, name: string, inviteToken?: string) => {
    await authAPI.register(email, password, name, inviteToken)
    await refreshUser()
  }

  const logout = async () => {
    await authAPI.logout()
    setUser(null)
  }

  const updateUser = async (updates: Partial<User>) => {
    const updated = await userAPI.updateProfile(updates)
    setUser(updated)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser, completeSetup }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}


