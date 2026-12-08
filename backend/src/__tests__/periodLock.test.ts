import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import app from '../app'
import prisma from '../utils/prisma'
import { ROLES } from '../constants/roles'
import { signAccessToken } from '../middleware/auth'
import { getOrCreateDefaultCompany } from '../utils/company'

/**
 * Entries inside a SUBMITTED / APPROVED / LOCKED timesheet period must not change,
 * and every time-entry write must leave an audit row.
 */
describe('time entries in frozen pay periods', () => {
  let companyId: string
  let userId: string
  let token: string
  let lockedEntryId: string
  let openEntryId: string

  // June is locked; July is open
  const lockedStart = new Date('2026-06-01T00:00:00Z')
  const lockedEnd = new Date('2026-06-30T23:59:59Z')

  const auth = () => ({ Authorization: `Bearer ${token}` })
  const auditCount = (action: string) =>
    prisma.auditLog.count({ where: { targetUserId: userId, action } })

  beforeAll(async () => {
    const company = await getOrCreateDefaultCompany()
    companyId = company.id
    const user = await prisma.user.create({
      data: {
        email: `lock-${Date.now()}@test.local`,
        name: 'Lock Tester',
        password: await bcrypt.hash('test-password-12', 10),
        role: ROLES.EMPLOYEE,
        companyId,
        timezone: 'UTC',
      },
    })
    userId = user.id
    token = signAccessToken(user)

    await prisma.timesheet.create({
      data: { userId, companyId, periodStart: lockedStart, periodEnd: lockedEnd, status: 'LOCKED' },
    })
    lockedEntryId = (
      await prisma.timeEntry.create({
        data: {
          userId,
          companyId,
          clockIn: new Date('2026-06-10T15:00:00Z'),
          clockOut: new Date('2026-06-10T23:00:00Z'),
        },
      })
    ).id
    openEntryId = (
      await prisma.timeEntry.create({
        data: {
          userId,
          companyId,
          clockIn: new Date('2026-07-10T15:00:00Z'),
          clockOut: new Date('2026-07-10T23:00:00Z'),
        },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { targetUserId: userId } })
    await prisma.timeEntry.deleteMany({ where: { userId } })
    await prisma.timesheet.deleteMany({ where: { userId } })
    await prisma.user.delete({ where: { id: userId } })
  })

  it('refuses a manual entry inside a locked period', async () => {
    const res = await request(app)
      .post('/api/time-entries')
      .set(auth())
      .send({ clockIn: '2026-06-12T15:00:00.000Z', clockOut: '2026-06-12T20:00:00.000Z' })
    expect(res.status).toBe(403)
    expect(res.body.error).toMatch(/locked/i)
  })

  it('creates a manual entry in an open period with companyId and an audit row', async () => {
    const res = await request(app)
      .post('/api/time-entries')
      .set(auth())
      .send({ clockIn: '2026-07-12T15:00:00.000Z', clockOut: '2026-07-12T20:00:00.000Z' })
    expect(res.status).toBe(201)
    expect(res.body.companyId).toBe(companyId)
    expect(await auditCount('time_entry.create')).toBe(1)
  })

  it('refuses editing an entry in a locked period', async () => {
    const res = await request(app)
      .put(`/api/time-entries/${lockedEntryId}`)
      .set(auth())
      .send({ notes: 'changed' })
    expect(res.status).toBe(403)
  })

  it('refuses moving an open-period entry into a locked period', async () => {
    const res = await request(app)
      .put(`/api/time-entries/${openEntryId}`)
      .set(auth())
      .send({ clockIn: '2026-06-20T15:00:00.000Z', clockOut: '2026-06-20T23:00:00.000Z' })
    expect(res.status).toBe(403)
  })

  it('allows editing an open-period entry and audits it', async () => {
    const res = await request(app)
      .put(`/api/time-entries/${openEntryId}`)
      .set(auth())
      .send({ notes: 'fine' })
    expect(res.status).toBe(200)
    expect(await auditCount('time_entry.update')).toBe(1)
  })

  it('refuses deleting an entry in a locked period', async () => {
    const res = await request(app).delete(`/api/time-entries/${lockedEntryId}`).set(auth())
    expect(res.status).toBe(403)
    expect(await prisma.timeEntry.findUnique({ where: { id: lockedEntryId } })).not.toBeNull()
  })

  it('refuses adding a break to an entry in a locked period', async () => {
    const res = await request(app)
      .post(`/api/time-entries/${lockedEntryId}/breaks`)
      .set(auth())
      .send({
        breakType: 'lunch',
        startTime: '2026-06-10T18:00:00.000Z',
        endTime: '2026-06-10T18:30:00.000Z',
      })
    expect(res.status).toBe(403)
  })

  it('adds, edits and deletes a break in an open period with audit rows', async () => {
    const added = await request(app)
      .post(`/api/time-entries/${openEntryId}/breaks`)
      .set(auth())
      .send({
        breakType: 'lunch',
        startTime: '2026-07-10T18:00:00.000Z',
        endTime: '2026-07-10T18:30:00.000Z',
      })
    expect(added.status).toBe(201)
    const breakId = added.body.id

    const edited = await request(app)
      .put(`/api/time-entries/breaks/${breakId}`)
      .set(auth())
      .send({ endTime: '2026-07-10T18:45:00.000Z' })
    expect(edited.status).toBe(200)

    const removed = await request(app).delete(`/api/time-entries/breaks/${breakId}`).set(auth())
    expect(removed.status).toBe(200)

    expect(await auditCount('break.create')).toBe(1)
    expect(await auditCount('break.update')).toBe(1)
    expect(await auditCount('break.delete')).toBe(1)
  })

  it('bulk delete keeps entries in locked periods', async () => {
    const res = await request(app)
      .post('/api/time-entries/bulk-delete')
      .set(auth())
      .send({ startDate: '2026-06-01', endDate: '2026-07-31' })
    expect(res.status).toBe(200)
    expect(res.body.skippedLocked).toBe(1)
    expect(res.body.deletedCount).toBe(2) // openEntry + the July manual entry
    expect(await prisma.timeEntry.findUnique({ where: { id: lockedEntryId } })).not.toBeNull()
    expect(await auditCount('time_entry.delete_bulk')).toBe(1)
  })

  it('delete all keeps entries in locked periods', async () => {
    await prisma.timeEntry.create({
      data: { userId, companyId, clockIn: new Date('2026-08-01T15:00:00Z'), clockOut: new Date('2026-08-01T20:00:00Z') },
    })
    const res = await request(app).delete('/api/time-entries/all').set(auth())
    expect(res.status).toBe(200)
    expect(res.body.deletedCount).toBe(1)
    expect(res.body.skippedLocked).toBe(1)
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(1)
    expect(await auditCount('time_entry.delete_all')).toBe(1)
  })

  it('reopened periods become editable again', async () => {
    await prisma.timesheet.updateMany({ where: { userId }, data: { status: 'OPEN' } })
    const res = await request(app).delete(`/api/time-entries/${lockedEntryId}`).set(auth())
    expect(res.status).toBe(200)
    expect(await auditCount('time_entry.delete')).toBe(1)
  })
})
