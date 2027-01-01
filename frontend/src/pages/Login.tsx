import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/Button'
import AuthLayout from '../components/AuthLayout'
import { Notice } from '../components/ui'
import { authAPI } from '../services/api'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [canRegister, setCanRegister] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    try {
      if (sessionStorage.getItem('sessionExpired')) {
        sessionStorage.removeItem('sessionExpired')
        setSessionExpiredMessage('Session expired. Please log in again.')
      }
    } catch {
      /* ignore storage errors */
    }
  }, [])

  useEffect(() => {
    authAPI
      .status()
      .then((status) => {
        if (status.needsFirstUser) navigate('/register', { replace: true })
        setCanRegister(status.registrationEnabled)
      })
      .catch(() => {
        /* signing in still works without this */
      })
  }, [navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (import.meta.env.DEV) {
        console.log('Attempting login with email:', email)
      }
      await login(email, password)
      if (import.meta.env.DEV) {
        console.log('Login successful')
      }
      navigate('/')
    } catch (err: unknown) {
      const axiosError = err as { userMessage?: string; response?: { data?: { error?: string }; status?: number }; message?: string; code?: string }
      console.error('Login error:', err)
      console.error('Error response:', axiosError.response?.data)
      console.error('Error status:', axiosError.response?.status)
      console.error('Error code:', axiosError.code)
      
      // Use user-friendly error message if available, otherwise fall back to response error
      const errorMessage = axiosError.userMessage || 
                          axiosError.response?.data?.error || 
                          axiosError.message || 
                          'Login failed. Please check your connection and try again.'
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to keep tracking your hours."
      footer={
        canRegister ? (
          <>
            New to Hourly?{' '}
            <Link to="/register" className="font-semibold text-accent-ink hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          'Need an account or a new password? Ask your administrator.'
        )
      }
    >
      {sessionExpiredMessage && (
        <Notice tone="warning" className="mb-5">
          {sessionExpiredMessage}
        </Notice>
      )}
      {error && (
        <Notice tone="danger" className="mb-5">
          {error}
        </Notice>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="field-label">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="field"
          />
        </div>

        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="field"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={loading}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
