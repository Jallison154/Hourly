import { useEffect, useState } from 'react'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Button from '../components/Button'
import AuthLayout from '../components/AuthLayout'
import { LoadingState, Notice } from '../components/ui'
import { authAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

type Mode =
  | { kind: 'loading' }
  | { kind: 'first' }
  | { kind: 'open' }
  | { kind: 'invite'; companyName: string }
  | { kind: 'closed'; reason?: string }

const HEADINGS: Record<'first' | 'open' | 'closed', [string, string]> = {
  first: ['Set up Hourly', 'Create the first account. It will be the administrator.'],
  open: ['Create your account', 'Track shifts, overtime and take-home pay.'],
  closed: ['Invite only', 'You need an invite link to join.'],
}

export default function Register() {
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite') ?? undefined
  const [mode, setMode] = useState<Mode>({ kind: 'loading' })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    const load = async (): Promise<Mode> => {
      if (inviteToken) {
        try {
          const invite = await authAPI.inviteInfo(inviteToken)
          if (!cancelled) setEmail(invite.email)
          return { kind: 'invite', companyName: invite.companyName }
        } catch (err) {
          return { kind: 'closed', reason: errorMessage(err) }
        }
      }
      try {
        const status = await authAPI.status()
        if (status.needsFirstUser) return { kind: 'first' }
        return status.registrationEnabled ? { kind: 'open' } : { kind: 'closed' }
      } catch (err) {
        return { kind: 'closed', reason: errorMessage(err) }
      }
    }
    void load().then((next) => {
      if (!cancelled) setMode(next)
    })
    return () => {
      cancelled = true
    }
  }, [inviteToken])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(email, password, name, inviteToken)
      navigate('/')
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }

  if (mode.kind === 'loading') return <LoadingState />

  const [title, subtitle] =
    mode.kind === 'invite'
      ? [`Join ${mode.companyName}`, 'Create your account to start tracking your hours.']
      : HEADINGS[mode.kind]

  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      footer={
        mode.kind === 'first' ? null : (
          <>
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-accent-ink hover:underline">
              Sign in
            </Link>
          </>
        )
      }
    >
      {mode.kind === 'closed' ? (
        <Notice tone="warning">
          {mode.reason ?? 'Ask your administrator to send you an invite link, then open it here.'}
        </Notice>
      ) : (
        <>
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
                readOnly={mode.kind === 'invite'}
                className="field read-only:text-ink-muted"
              />
              {mode.kind === 'invite' && <p className="field-hint">Your invite is for this address.</p>}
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
              <p id="register-password-hint" className="field-hint">
                At least 10 characters.
              </p>
            </div>

            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? 'Creating account…' : 'Create account'}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
