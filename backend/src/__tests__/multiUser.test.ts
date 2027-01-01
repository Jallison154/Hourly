import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest'
import { readdirSync, readFileSync, rmSync } from 'fs'
import path from 'path'
import type { Server } from 'http'
import request from 'supertest'

// "First user" behavior needs an empty database, so this file gets its own
const dbFile = vi.hoisted(() => {
  const file = `${process.env.TMPDIR ?? '/tmp'}/hourly-test-${process.pid}-${Date.now()}.db`
  // One connection: the migrations below rebuild tables, and a second pooled connection can see a stale schema
  process.env.DATABASE_URL = `file:${file}?connection_limit=1`
  return file
})

// Plenty of sign-in calls below; rate limiting isn't what is being tested
vi.mock('../middleware/rateLimit', () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next()
  return { authRateLimiter: pass, adminLoginRateLimiter: pass }
})

import app from '../app'
import prisma from '../utils/prisma'
import { ensureFirstAdmin } from '../utils/firstAdmin'
import { getOrCreateDefaultCompany } from '../utils/company'

const PASSWORD = 'test-password-12'

// One server on an exact address. Letting supertest open a port per call can reach another local app on macOS
let server: Server

const register = (email: string, extra: Record<string, unknown> = {}) =>
  request(server).post('/api/auth/register').send({ email, password: PASSWORD, name: 'Test Person', ...extra })
const login = (email: string, password = PASSWORD) =>
  request(server).post('/api/auth/login').send({ email, password })
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

async function invite(adminToken: string, email: string, role = 'EMPLOYEE') {
  const res = await request(server).post('/api/employees/invite').set(bearer(adminToken)).send({ email, role })
  expect(res.status).toBe(201)
  return new URL(res.body.invitePath, 'http://x').searchParams.get('invite')!
}

beforeAll(async () => {
  await new Promise<void>((ready) => {
    server = app.listen(0, '127.0.0.1', ready)
  })
  const dir = path.resolve(__dirname, '../../prisma/migrations')
  for (const name of readdirSync(dir).sort()) {
    if (name.endsWith('.toml')) continue
    const sql = readFileSync(path.join(dir, name, 'migration.sql'), 'utf8').replace(/^\s*--.*$/gm, '')
    for (const statement of sql.split(';')) {
      if (statement.trim()) await prisma.$executeRawUnsafe(statement)
    }
  }
})

beforeEach(async () => {
  await prisma.auditLog.deleteMany()
  await prisma.invitation.deleteMany()
  await prisma.user.deleteMany()
  await prisma.company.deleteMany()
  await getOrCreateDefaultCompany()
})

afterAll(async () => {
  await new Promise((closed) => server.close(closed))
  await prisma.$disconnect()
  for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(dbFile + suffix, { force: true })
})

describe('first account', () => {
  it('becomes the admin and closes open sign-up', async () => {
    expect((await request(server).get('/api/auth/status')).body).toEqual({
      needsFirstUser: true,
      registrationEnabled: true,
    })
    const first = await register('owner@test.local')
    expect(first.status).toBe(201)
    expect(first.body.user).toMatchObject({ role: 'ADMIN', needsSetup: true })

    expect((await request(server).get('/api/auth/status')).body).toEqual({
      needsFirstUser: false,
      registrationEnabled: false,
    })
    expect((await register('stranger@test.local')).status).toBe(403)
  })

  it('makes only one admin when two people sign up at once', async () => {
    await Promise.all([register('a@test.local'), register('b@test.local')])
    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(1)
  })
})

describe('ensureFirstAdmin on an existing install', () => {
  const addUser = (email: string, data: Record<string, unknown> = {}) =>
    prisma.user.create({ data: { email, name: 'Existing', password: 'x', hourlyRate: 34, ...data } })

  it('promotes the only account and keeps its settings', async () => {
    const before = await addUser('me@test.local', { payPeriodEndDay: 12, timezone: 'America/Denver' })
    expect(await ensureFirstAdmin(undefined)).toBe('promoted')
    const after = await prisma.user.findUniqueOrThrow({ where: { id: before.id } })
    expect(after).toMatchObject({
      role: 'ADMIN',
      needsSetup: true,
      hourlyRate: 34,
      payPeriodEndDay: 12,
      timezone: 'America/Denver',
      password: 'x',
    })
    expect((await getOrCreateDefaultCompany()).registrationEnabled).toBe(false)
    expect(await ensureFirstAdmin(undefined)).toBe('exists')
  })

  it('never guesses between several accounts, but honors ADMIN_EMAIL', async () => {
    await addUser('one@test.local')
    await addUser('two@test.local')
    expect(await ensureFirstAdmin(undefined)).toBe('ambiguous')
    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(0)
    expect(await ensureFirstAdmin('two@test.local')).toBe('promoted')
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } })
    expect(admins.map((a) => a.email)).toEqual(['two@test.local'])
  })
})

describe('with an admin in place', () => {
  let adminToken: string
  let adminId: string

  beforeEach(async () => {
    const res = await register('owner@test.local')
    adminToken = res.body.token
    adminId = res.body.user.id
  })

  it('lets an invited person join once, with the invited role and company defaults', async () => {
    await request(server)
      .put('/api/company/settings')
      .set(bearer(adminToken))
      .send({ name: 'Okami', timezone: 'America/Chicago', payPeriodEndDay: 20 })
    const token = await invite(adminToken, 'Mia@Test.local', 'MANAGER')

    const info = await request(server).post('/api/auth/invite-info').send({ token })
    expect(info.body).toEqual({ email: 'mia@test.local', role: 'MANAGER', companyName: 'Okami' })

    expect((await register('someone-else@test.local', { inviteToken: token })).status).toBe(400)
    const joined = await register('mia@test.local', { inviteToken: token })
    expect(joined.status).toBe(201)
    expect(joined.body.user).toMatchObject({ role: 'MANAGER', needsSetup: true })
    const row = await prisma.user.findUniqueOrThrow({ where: { email: 'mia@test.local' } })
    expect(row).toMatchObject({ timezone: 'America/Chicago', payPeriodEndDay: 20 })

    await prisma.user.delete({ where: { id: row.id } })
    expect((await register('mia@test.local', { inviteToken: token })).status).toBe(400)
  })

  it('refuses expired, revoked and replaced invites', async () => {
    const old = await invite(adminToken, 'kai@test.local')
    const current = await invite(adminToken, 'kai@test.local')
    expect((await register('kai@test.local', { inviteToken: old })).status).toBe(400)

    const list = await request(server).get('/api/employees/invites').set(bearer(adminToken))
    expect(list.body.invites).toHaveLength(1)
    expect(JSON.stringify(list.body)).not.toContain('tokenHash')
    await request(server).delete(`/api/employees/invites/${list.body.invites[0].id}`).set(bearer(adminToken)).expect(200)
    expect((await register('kai@test.local', { inviteToken: current })).status).toBe(400)

    const late = await invite(adminToken, 'kai@test.local')
    await prisma.invitation.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    expect((await register('kai@test.local', { inviteToken: late })).status).toBe(400)
  })

  it('makes a temporary password good only for choosing a new one', async () => {
    const created = await request(server)
      .post('/api/employees')
      .set(bearer(adminToken))
      .send({ email: 'sam@test.local', name: 'Sam', hourlyRate: 20 })
    const temp = created.body.temporaryPassword
    const session = (await login('sam@test.local', temp)).body
    expect(session.user.mustResetPassword).toBe(true)

    const blocked = await request(server).post('/api/time-entries/clock-in').set(bearer(session.token)).send({})
    expect(blocked.status).toBe(403)
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED')
    await request(server).get('/api/user/profile').set(bearer(session.token)).expect(200)

    const change = (currentPassword: string, newPassword: string) =>
      request(server)
        .post('/api/user/change-password')
        .set(bearer(session.token))
        .send({ currentPassword, newPassword })
    expect((await change('wrong-password', PASSWORD)).status).toBe(400)
    expect((await change(temp, temp)).status).toBe(400)
    expect((await change(temp, PASSWORD)).status).toBe(200)
    await request(server).get('/api/time-entries/status').set(bearer(session.token)).expect(200)
  })

  it('resets a forgotten password and turns an account off and on', async () => {
    const token = await invite(adminToken, 'lee@test.local')
    const lee = (await register('lee@test.local', { inviteToken: token })).body

    const reset = await request(server)
      .post(`/api/employees/${lee.user.id}/reset-password`)
      .set(bearer(adminToken))
    expect((await login('lee@test.local')).status).toBe(401)
    expect((await login('lee@test.local', reset.body.temporaryPassword)).status).toBe(200)

    const setActive = (isActive: boolean) =>
      request(server).patch(`/api/employees/${lee.user.id}`).set(bearer(adminToken)).send({ isActive })
    await setActive(false).expect(200)
    await request(server).get('/api/user/profile').set(bearer(lee.token)).expect(401)
    expect((await login('lee@test.local', reset.body.temporaryPassword)).status).toBe(401)
    await setActive(true).expect(200)
    expect((await login('lee@test.local', reset.body.temporaryPassword)).status).toBe(200)
  })

  it('keeps user management admin-only and protects the admin account', async () => {
    const token = await invite(adminToken, 'mgr@test.local', 'MANAGER')
    const mgr = (await register('mgr@test.local', { inviteToken: token })).body
    const as = bearer(mgr.token)
    await request(server).post('/api/employees/invite').set(as).send({ email: 'x@test.local' }).expect(403)
    await request(server).post('/api/employees').set(as).send({ email: 'x@test.local', name: 'X' }).expect(403)
    await request(server).get('/api/employees/invites').set(as).expect(403)
    await request(server).post(`/api/employees/${adminId}/reset-password`).set(as).expect(403)
    await request(server).patch(`/api/employees/${mgr.user.id}`).set(as).send({ role: 'ADMIN' }).expect(403)
    await request(server).put('/api/user/profile').set(as).send({ role: 'ADMIN' }).expect(403)
    await request(server).put('/api/company/settings').set(as).send({ name: 'Mine' }).expect(403)
    await request(server).patch(`/api/employees/${adminId}`).set(bearer(adminToken)).send({ role: 'EMPLOYEE' }).expect(403)
  })

  it('validates managers and clears a team when its manager steps down', async () => {
    const mgr = (await register('mgr@test.local', { inviteToken: await invite(adminToken, 'mgr@test.local', 'MANAGER') })).body.user
    const emp = (await register('emp@test.local', { inviteToken: await invite(adminToken, 'emp@test.local') })).body.user
    const patch = (id: string, body: object) =>
      request(server).patch(`/api/employees/${id}`).set(bearer(adminToken)).send(body)
    expect((await patch(mgr.id, { managerId: emp.id })).status).toBe(400)
    expect((await patch(mgr.id, { managerId: mgr.id })).status).toBe(400)
    expect((await patch(emp.id, { email: 'mgr@test.local' })).status).toBe(400)
    expect((await patch(emp.id, { managerId: mgr.id })).status).toBe(200)
    expect((await patch(mgr.id, { role: 'EMPLOYEE' })).status).toBe(200)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: emp.id } })).managerId).toBeNull()
  })

  it('keeps pay private from admins and managers', async () => {
    const mgr = (await register('mgr@test.local', { inviteToken: await invite(adminToken, 'mgr@test.local', 'MANAGER') })).body
    const emp = (await register('emp@test.local', { inviteToken: await invite(adminToken, 'emp@test.local') })).body
    await request(server).patch(`/api/employees/${emp.user.id}`).set(bearer(adminToken)).send({ managerId: mgr.user.id }).expect(200)
    await request(server).put('/api/user/profile').set(bearer(emp.token)).send({ hourlyRate: 47.31 }).expect(200)
    await request(server).post('/api/time-entries/clock-in').set(bearer(emp.token)).send({}).expect(201)

    const patched = await request(server)
      .patch(`/api/employees/${emp.user.id}`)
      .set(bearer(adminToken))
      .send({ name: 'Emp', hourlyRate: 1, overtimeRate: 1 })
    const seen = [JSON.stringify(patched.body)]
    for (const token of [adminToken, mgr.token]) {
      for (const url of ['/api/employees', `/api/employees/${emp.user.id}`, '/api/admin/dashboard', '/api/admin/audit', '/api/timesheets/corrections']) {
        seen.push(JSON.stringify((await request(server).get(url).set(bearer(token))).body))
      }
    }
    expect(seen.join()).not.toMatch(/47\.31|hourlyRate|overtimeRate|earned|grossPay/)

    const own = await request(server).get('/api/user/profile').set(bearer(emp.token))
    expect(own.body.hourlyRate).toBe(47.31)
  })

  it('finishes setup', async () => {
    const done = await request(server).post('/api/user/complete-setup').set(bearer(adminToken))
    expect(done.body.needsSetup).toBe(false)
  })
})

describe('admin dashboard week', () => {
  it('starts at local midnight in the company time zone', async () => {
    const { body } = await register('owner@test.local')
    await request(server).put('/api/company/settings').set(bearer(body.token)).send({ timezone: 'America/Denver', workWeekStartDay: 1 })
    const res = await request(server).get('/api/admin/dashboard').set(bearer(body.token))
    const start = new Date(res.body.workWeek.start)
    const local = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Denver', weekday: 'long', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(start)
    const part = (type: string) => local.find((p) => p.type === type)?.value
    expect([part('weekday'), part('hour')]).toEqual(['Monday', '00'])
    expect(start.getTime()).toBeLessThanOrEqual(Date.now())
  })
})
