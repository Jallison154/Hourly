import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { EnvelopeIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import Button from '../components/Button'
import CopyField from '../components/CopyField'
import Dialog from '../components/Dialog'
import InviteForm from '../components/InviteForm'
import Sheet from '../components/Sheet'
import { Badge, Card, LoadingState, Notice, Page, PageHeader, Segmented } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useDialog } from '../hooks/useDialog'
import { companyAPI, employeesAPI, type Employee, type PendingInvite } from '../services/api'
import type { UserRole } from '../types'
import { errorMessage } from '../utils/errors'
import { ROLE_LABELS, ROLE_NAMES } from '../utils/roles'

export default function Users() {
  const { user } = useAuth()
  const { dialog, showAlert, showConfirm, closeDialog } = useDialog()
  const [people, setPeople] = useState<Employee[] | null>(null)
  const [invites, setInvites] = useState<PendingInvite[]>([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)

  const load = useCallback(async () => {
    try {
      const [list, pending] = await Promise.all([employeesAPI.list(), employeesAPI.listInvites()])
      setPeople(list)
      setInvites(pending)
      setError('')
    } catch (err) {
      setError(errorMessage(err, 'Could not load users'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const revoke = async (invite: PendingInvite) => {
    const ok = await showConfirm('Cancel invite', `The link sent to ${invite.email} will stop working.`, 'Cancel invite', 'Keep it')
    if (!ok) return
    try {
      await employeesAPI.revokeInvite(invite.id)
    } catch (err) {
      await showAlert('Could not cancel invite', errorMessage(err))
    }
    await load()
  }

  return (
    <Page>
      <PageHeader
        title="Users"
        subtitle="Who can sign in, and what they can do."
        eyebrow={
          <Link to="/settings" className="hover:underline">
            Settings
          </Link>
        }
        actions={
          <Button leftIcon={<UserPlusIcon className="h-5 w-5" aria-hidden />} onClick={() => setAdding(true)}>
            Add person
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" className="mb-5">
          {error}
        </Notice>
      )}
      {!people && !error && <LoadingState />}

      {people && (
        <div className="space-y-5">
          <Card padding="none">
            <ul className="divide-y divide-line">
              {people.map((person) => (
                <li key={person.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold text-ink">
                      {person.name}
                      {person.id === user?.id && <span className="font-normal text-ink-muted"> (you)</span>}
                    </p>
                    <p className="break-all text-sm text-ink-muted">{person.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={person.role === 'EMPLOYEE' ? 'neutral' : 'accent'}>{ROLE_NAMES[person.role]}</Badge>
                      {!person.isActive && <Badge tone="danger">Deactivated</Badge>}
                      {person.isActive && person.mustResetPassword && (
                        <Badge tone="warning">Temporary password</Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEditing(person)} aria-label={`Edit ${person.name}`}>
                    Edit
                  </Button>
                </li>
              ))}
            </ul>
          </Card>

          {invites.length > 0 && (
            <Card padding="none">
              <h2 className="border-b border-line px-4 py-3 font-semibold text-ink sm:px-5">Waiting to join</h2>
              <ul className="divide-y divide-line">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <EnvelopeIcon className="h-5 w-5 shrink-0 text-ink-subtle" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="break-all font-medium text-ink">{invite.email}</p>
                      <p className="text-sm text-ink-muted">
                        {ROLE_NAMES[invite.role]}, link expires {format(parseISO(invite.expiresAt), 'MMM d')}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void revoke(invite)}
                      aria-label={`Cancel invite for ${invite.email}`}
                    >
                      Cancel
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <CompanyCard />
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add person">
        <InviteForm allowDirect onAdded={() => void load()} />
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.name ?? ''}>
        {editing && (
          <EditPerson
            key={editing.id}
            person={editing}
            isSelf={editing.id === user?.id}
            managers={(people ?? []).filter((p) => p.isActive && p.role !== 'EMPLOYEE' && p.id !== editing.id)}
            onChanged={load}
            onClose={() => setEditing(null)}
          />
        )}
      </Sheet>

      <Dialog
        open={dialog.open}
        onClose={closeDialog}
        title={dialog.title}
        message={dialog.message}
        type={dialog.type}
        confirmText={dialog.confirmText}
        cancelText={dialog.cancelText}
        onConfirm={dialog.onConfirm}
        onCancel={dialog.onCancel}
      />
    </Page>
  )
}

function EditPerson({
  person,
  isSelf,
  managers,
  onChanged,
  onClose,
}: {
  person: Employee
  isSelf: boolean
  managers: Employee[]
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const { refreshUser } = useAuth()
  const [form, setForm] = useState({
    name: person.name,
    email: person.email,
    role: person.role,
    managerId: person.managerId ?? '',
    hourlyRate: String(person.hourlyRate),
  })
  const [busy, setBusy] = useState<'save' | 'reset' | 'active' | null>(null)
  const [confirming, setConfirming] = useState<'reset' | 'active' | null>(null)
  const [error, setError] = useState('')
  const [tempPassword, setTempPassword] = useState('')

  const run = async (action: 'save' | 'reset' | 'active', work: () => Promise<void>) => {
    setError('')
    setBusy(action)
    try {
      await work()
      await onChanged()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
      setConfirming(null)
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    void run('save', async () => {
      await employeesAPI.update(person.id, {
        name: form.name.trim(),
        email: form.email.trim(),
        managerId: form.managerId || null,
        hourlyRate: Number(form.hourlyRate) || 0,
        ...(isSelf ? {} : { role: form.role }),
      })
      if (isSelf) await refreshUser()
      onClose()
    })
  }

  const resetPassword = () =>
    run('reset', async () => setTempPassword((await employeesAPI.resetPassword(person.id)).temporaryPassword))

  const toggleActive = () =>
    run('active', async () => {
      await employeesAPI.update(person.id, { isActive: !person.isActive })
      onClose()
    })

  if (tempPassword) {
    return (
      <div className="space-y-4">
        <Notice tone="success" title="Password reset">
          Copy it now, it is not shown again. {person.name} chooses a new one at the next sign-in.
        </Notice>
        <CopyField label="Temporary password" value={tempPassword} />
        <Button fullWidth onClick={onClose}>
          Done
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      <div>
        <label htmlFor="edit-name" className="field-label">
          Name
        </label>
        <input
          id="edit-name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
          autoComplete="off"
          className="field"
        />
      </div>
      <div>
        <label htmlFor="edit-email" className="field-label">
          Email
        </label>
        <input
          id="edit-email"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
          autoComplete="off"
          className="field"
        />
        <p className="field-hint">They sign in with this address.</p>
      </div>
      <div>
        <label htmlFor="edit-role" className="field-label">
          Role
        </label>
        <select
          id="edit-role"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
          disabled={isSelf}
          className="field"
        >
          {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        {isSelf && <p className="field-hint">Another admin has to change your role.</p>}
      </div>
      {!isSelf && (
        <div>
          <label htmlFor="edit-manager" className="field-label">
            Manager
          </label>
          <select
            id="edit-manager"
            value={form.managerId}
            onChange={(e) => setForm({ ...form, managerId: e.target.value })}
            className="field"
          >
            <option value="">None</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="edit-rate" className="field-label">
          Hourly rate ($)
        </label>
        <input
          id="edit-rate"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.01}
          value={form.hourlyRate}
          onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
          className="field"
        />
      </div>
      <Button type="submit" fullWidth loading={busy === 'save'} disabled={!!busy}>
        Save changes
      </Button>

      {!isSelf && (
        <div className="space-y-3 border-t border-line pt-4">
          {confirming ? (
            <Notice
              tone="warning"
              title={
                confirming === 'reset'
                  ? 'Reset their password?'
                  : person.isActive
                    ? 'Deactivate this account?'
                    : 'Reactivate this account?'
              }
            >
              <p>
                {confirming === 'reset'
                  ? 'Their current password stops working and you get a temporary one to pass on.'
                  : person.isActive
                    ? 'They are signed out and cannot sign in. Their hours are kept.'
                    : 'They can sign in again with their old password.'}
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setConfirming(null)}>
                  Go back
                </Button>
                <Button
                  size="sm"
                  variant={confirming === 'active' && person.isActive ? 'danger' : 'primary'}
                  loading={!!busy}
                  onClick={() => void (confirming === 'reset' ? resetPassword() : toggleActive())}
                >
                  {confirming === 'reset' ? 'Reset password' : person.isActive ? 'Deactivate' : 'Reactivate'}
                </Button>
              </div>
            </Notice>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirming('reset')}>
                Reset password
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirming('active')}>
                {person.isActive ? 'Deactivate' : 'Reactivate'}
              </Button>
            </div>
          )}
        </div>
      )}
    </form>
  )
}

/** Team name and who may create an account. */
function CompanyCard() {
  const [name, setName] = useState('')
  const [access, setAccess] = useState<'invite' | 'open'>('invite')
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)

  useEffect(() => {
    companyAPI
      .getSettings()
      .then((company) => {
        setName(company.name)
        setAccess(company.registrationEnabled ? 'open' : 'invite')
        setLoaded(true)
      })
      .catch((err) => setMessage({ tone: 'danger', text: errorMessage(err) }))
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setMessage(null)
    try {
      await companyAPI.updateSettings({ name: name.trim(), registrationEnabled: access === 'open' })
      setMessage({ tone: 'success', text: 'Saved.' })
    } catch (err) {
      setMessage({ tone: 'danger', text: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="company-name" className="field-label">
            Company or team name
          </label>
          <input
            id="company-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={120}
            disabled={!loaded}
            className="field"
          />
        </div>
        <div>
          <p className="field-label">Who can create an account</p>
          <Segmented
            label="Who can create an account"
            value={access}
            onChange={setAccess}
            options={[
              { value: 'invite', label: 'Invited people' },
              { value: 'open', label: 'Anyone' },
            ]}
          />
        </div>
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <Button type="submit" variant="secondary" loading={saving} disabled={!loaded}>
          Save team settings
        </Button>
      </form>
    </Card>
  )
}
