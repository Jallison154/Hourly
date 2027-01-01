import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/Button'
import AuthLayout from '../components/AuthLayout'
import { Input, Notice } from '../components/ui'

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
      subtitle="Start tracking your hours"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-okami-accent hover:text-okami-accent-hover font-semibold">
            Sign in
          </Link>
        </>
      }
    >
      {error && (
        <Notice tone="danger" className="mb-4">{error}</Notice>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-okami-text mb-2">
            Name
          </label>
          <Input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-okami-text mb-2">
            Email
          </label>
          <Input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="register-password" className="block text-sm font-medium text-okami-text mb-2">
            Password
          </label>
          <Input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={10}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-okami-text mb-2">
            Hourly Rate (optional)
          </label>
          <Input
            type="number"
            step="0.01"
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={loading}
        >
          {loading ? 'Creating account...' : 'Sign Up'}
        </Button>
      </form>
    </AuthLayout>
  )
}


