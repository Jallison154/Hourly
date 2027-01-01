import { useState } from 'react'
import Button from './Button'
import CopyField from './CopyField'
import { Notice, Segmented } from './ui'
import { employeesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { ROLE_LABELS } from '../utils/roles'
import type { UserRole } from '../types'

/** Add someone by invite link, or directly with a temporary password. */
export default function InviteForm({
  allowDirect = false,
  onAdded,
}: {
  allowDirect?: boolean
  onAdded?: () => void
}) {
  const [method, setMethod] = useState<'invite' | 'password'>('invite')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('EMPLOYEE')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ email: string; label: string; value: string; note: string } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (method === 'invite') {
        const link = await employeesAPI.invite(email, role)
        setResult({
          email,
          label: 'Invite link',
          value: link,
          note: 'Send this link to them. It works once and expires in 7 days.',
        })
      } else {
        const { temporaryPassword } = await employeesAPI.create({ name, email, role })
        setResult({
          email,
          label: 'Temporary password',
          value: temporaryPassword,
          note: 'Copy it now, it is not shown again. They choose their own when they first sign in.',
        })
      }
      onAdded?.()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (result) {
    return (
      <div className="space-y-4">
        <Notice tone="success" title={result.email}>
          {result.note}
        </Notice>
        <CopyField label={result.label} value={result.value} />
        <Button
          variant="outline"
          onClick={() => {
            setResult(null)
            setName('')
            setEmail('')
            setRole('EMPLOYEE')
          }}
        >
          Add another person
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {allowDirect && (
        <Segmented
          label="How to add them"
          value={method}
          onChange={setMethod}
          options={[
            { value: 'invite', label: 'Invite link' },
            { value: 'password', label: 'Temporary password' },
          ]}
        />
      )}
      {method === 'password' && (
        <div>
          <label htmlFor="invite-name" className="field-label">
            Name
          </label>
          <input
            id="invite-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoComplete="off"
            className="field"
          />
        </div>
      )}
      <div>
        <label htmlFor="invite-email" className="field-label">
          Email
        </label>
        <input
          id="invite-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="off"
          className="field"
        />
      </div>
      <div>
        <label htmlFor="invite-role" className="field-label">
          Role
        </label>
        <select
          id="invite-role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
          className="field"
        >
          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" fullWidth loading={saving}>
        {method === 'invite' ? 'Create invite link' : 'Create account'}
      </Button>
    </form>
  )
}
