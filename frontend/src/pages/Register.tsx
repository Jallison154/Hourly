import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/Button'
import AuthLayout from '../components/AuthLayout'
import { Notice } from '../components/ui'

export default function Register() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hourlyRate, setHourlyRate] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await register(
        email,
        password,
        name,
        hourlyRate ? parseFloat(hourlyRate) : undefined
      )
      navigate('/')
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      setError((axiosError as { userMessage?: string }).userMessage || axiosError.response?.data?.error || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Track shifts, overtime and take-home pay."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-accent-ink hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {error && (
        <Notice tone="danger" className="mb-5">
          {error}
        </Notice>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="register-name" className="field-label">
            Name
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="field"
          />
        </div>

        <div>
          <label htmlFor="register-email" className="field-label">
            Email
          </label>
          <input
            id="register-email"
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
          <label htmlFor="register-password" className="field-label">
            Password
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={10}
            aria-describedby="register-password-hint"
            className="field"
          />
          <p id="register-password-hint" className="field-hint">At least 10 characters.</p>
        </div>

        <div>
          <label htmlFor="register-rate" className="field-label">
            Hourly rate <span className="font-normal text-ink-subtle">(optional)</span>
          </label>
          <input
            id="register-rate"
            type="number"
            inputMode="decimal"
            min={0}
            placeholder="0.00"
            step="0.01"
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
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
          {loading ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
