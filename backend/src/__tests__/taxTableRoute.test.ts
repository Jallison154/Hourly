import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import app from '../app'
import prisma from '../utils/prisma'
import { signAccessToken } from '../middleware/auth'
import { ROLES } from '../constants/roles'
import { getOrCreateDefaultCompany } from '../utils/company'
import { LATEST_TAX_YEAR } from '../tax/tables'

describe('GET /api/paycheck/tax-table', () => {
  let userId: string
  let token: string

  beforeAll(async () => {
    const company = await getOrCreateDefaultCompany()
    const user = await prisma.user.create({
      data: {
        email: `tax-table-${Date.now()}@test.local`,
        name: 'Tax Table',
        password: 'x',
        role: ROLES.EMPLOYEE,
        companyId: company.id,
      },
    })
    userId = user.id
    token = signAccessToken(user)
  })

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } })
  })

  it('returns the latest table by default', async () => {
    const res = await request(app).get('/api/paycheck/tax-table').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
    expect(res.body.year).toBe(LATEST_TAX_YEAR)
    expect(res.body.federalStandardDeduction.single).toBeGreaterThan(0)
    expect(res.body.socialSecurityWageBase).toBeGreaterThan(0)
  })

  it('resolves a specific year and rejects junk', async () => {
    const ok = await request(app).get('/api/paycheck/tax-table?year=2024').set('Authorization', `Bearer ${token}`)
    expect(ok.body.year).toBe(2024)
    expect(ok.body.federalStandardDeduction.single).toBe(14600)
    const bad = await request(app).get('/api/paycheck/tax-table?year=abc').set('Authorization', `Bearer ${token}`)
    expect(bad.status).toBe(400)
  })

  it('also accepts numeric what-if query params on /estimate', async () => {
    const res = await request(app)
      .get('/api/paycheck/estimate?hours=40&hourlyRate=20')
      .set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
    expect(res.body.grossPay).toBe(800)
  })
})
