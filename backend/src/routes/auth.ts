import express from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import prisma from '../utils/prisma'
import { env } from '../config/env'
import { authRateLimiter } from '../middleware/rateLimit'
import { signAccessToken, authenticate, AuthRequest } from '../middleware/auth'
import { ROLES, isRole } from '../constants/roles'
import { getOrCreateDefaultCompany, newUserDefaults } from '../utils/company'
import { findUsableInvitation } from '../utils/invitations'
import { writeAudit } from '../utils/audit'
import { verifyAdminPassword } from '../utils/adminPassword'

const router = express.Router()

const MIN_PASSWORD_LENGTH = 10
const INVITE_INVALID = 'This invite link has expired or was already used. Ask your administrator for a new one.'

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(MIN_PASSWORD_LENGTH),
  name: z.string().min(1),
  hourlyRate: z.number().min(0).optional(),
  inviteToken: z.string().min(1).max(200).optional(),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

function publicUser(user: {
  id: string
  email: string
  name: string
  hourlyRate: number
  role: string
  isActive: boolean
  companyId: string | null
  managerId: string | null
  mustResetPassword?: boolean
  needsSetup?: boolean
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    hourlyRate: user.hourlyRate,
    role: user.role,
    isActive: user.isActive,
    companyId: user.companyId,
    managerId: user.managerId,
    mustResetPassword: user.mustResetPassword ?? false,
    needsSetup: user.needsSetup ?? false,
  }
}

/** What the signed-out screens need to know: is this a fresh install, and can people sign up? */
router.get('/status', async (_req, res) => {
  try {
    const [company, userCount] = await Promise.all([getOrCreateDefaultCompany(), prisma.user.count()])
    res.json({
      needsFirstUser: userCount === 0,
      registrationEnabled: userCount === 0 || company.registrationEnabled,
    })
  } catch {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/** Look up an invite link before signing up. POST keeps the token out of access logs. */
router.post('/invite-info', authRateLimiter, async (req, res) => {
  try {
    const { token } = z.object({ token: z.string().min(1).max(200) }).parse(req.body)
    const invitation = await findUsableInvitation(token)
    if (!invitation) {
      return res.status(404).json({ error: INVITE_INVALID })
    }
    const company = await getOrCreateDefaultCompany()
    res.json({ email: invitation.email, role: invitation.role, companyName: company.name })
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ error: INVITE_INVALID })
    res.status(500).json({ error: 'Internal server error' })
  }
})

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const { email, password, name, hourlyRate, inviteToken } = registerSchema.parse(req.body)
    const normalizedEmail = email.toLowerCase().trim()
    const company = await getOrCreateDefaultCompany()

    const invitation = inviteToken ? await findUsableInvitation(inviteToken) : null
    if (inviteToken && !invitation) {
      return res.status(400).json({ error: INVITE_INVALID })
    }
    if (invitation && invitation.email !== normalizedEmail) {
      return res.status(400).json({ error: 'This invite is for a different email address.' })
    }
    const hashedPassword = await bcrypt.hash(password, 10)

    // One transaction, so two sign-ups can't both become the first admin or share an invite
    const result = await prisma.$transaction(async (tx) => {
      const isFirstUser = (await tx.user.count()) === 0
      if (!isFirstUser && !invitation && !company.registrationEnabled) {
        return { status: 403, error: 'Sign-up is by invitation only. Ask your administrator for an invite link.' }
      }
      if (await tx.user.findUnique({ where: { email: normalizedEmail } })) {
        // Generic message: do not confirm whether an account exists
        return { status: 400, error: 'Unable to create account with that email' }
      }
      if (invitation) {
        const claimed = await tx.invitation.updateMany({
          where: { id: invitation.id, acceptedAt: null },
          data: { acceptedAt: new Date() },
        })
        if (claimed.count === 0) return { status: 400, error: INVITE_INVALID }
      }
      if (isFirstUser) {
        await tx.company.update({ where: { id: company.id }, data: { registrationEnabled: false } })
      }
      const invitedRole = invitation && isRole(invitation.role) ? invitation.role : ROLES.EMPLOYEE
      return {
        user: await tx.user.create({
          data: {
            ...newUserDefaults(company),
            email: normalizedEmail,
            password: hashedPassword,
            name,
            hourlyRate: hourlyRate ?? 0,
            // Whoever sets up a fresh install runs it
            role: isFirstUser ? ROLES.ADMIN : invitedRole,
            companyId: invitation?.companyId ?? company.id,
            isActive: true,
            needsSetup: true,
          },
        }),
      }
    })
    if (!result.user) {
      return res.status(result.status).json({ error: result.error })
    }
    const { user } = result

    await writeAudit({
      actor: null,
      companyId: user.companyId,
      targetUserId: user.id,
      entityType: 'User',
      entityId: user.id,
      action: invitation ? 'invitation.accept' : 'user.register',
      newValues: { email: user.email, role: user.role },
      req,
    })

    const token = signAccessToken(user)
    res.status(201).json({ token, user: publicUser(user) })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    if (!env.isProduction) {
      console.error('Register error:', error instanceof Error ? error.message : 'Unknown')
    }
    res.status(500).json({ error: 'Internal server error' })
  }
})

router.post('/login', authRateLimiter, async (req, res) => {
  try {
    const { email, password } = loginSchema.parse(req.body)
    const normalizedEmail = email.toLowerCase().trim()

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    })

    const hash = user?.password ?? '$2a$10$invalidhashinvalidhashinvalidhashinvalidhashuu'
    const isValid = user ? await bcrypt.compare(password, hash) : false

    if (!user || !isValid) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }
    if (!user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const token = signAccessToken(user)
    res.json({ token, user: publicUser(user) })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    res.status(500).json({ error: 'Internal server error' })
  }
})

/** Logout is client-side token discard; endpoint exists for audit/symmetry. */
router.post('/logout', authenticate, async (req: AuthRequest, res) => {
  await writeAudit({
    actor: req.auth,
    action: 'auth.logout',
    entityType: 'User',
    entityId: req.auth?.id,
    req,
  })
  res.json({ success: true })
})

/**
 * One-time bootstrap: promote an existing user to ADMIN using legacy ADMIN_PASSWORD.
 * Disabled once at least one ADMIN exists (unless FORCE_ADMIN_BOOTSTRAP=true).
 */
router.post('/bootstrap-admin', authRateLimiter, async (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      adminPassword: z.string().min(1),
    })
    const { email, adminPassword } = schema.parse(req.body)

    const adminCount = await prisma.user.count({ where: { role: ROLES.ADMIN, isActive: true } })
    if (adminCount > 0 && process.env.FORCE_ADMIN_BOOTSTRAP !== 'true') {
      return res.status(403).json({
        error: 'An administrator already exists. Use an ADMIN account or set FORCE_ADMIN_BOOTSTRAP=true.',
      })
    }

    const ok = await verifyAdminPassword(adminPassword)
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const company = await getOrCreateDefaultCompany()
    const normalizedEmail = email.toLowerCase().trim()
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } })
    if (!user) {
      return res.status(404).json({ error: 'User not found. Register the account first, then bootstrap.' })
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { role: ROLES.ADMIN, companyId: user.companyId ?? company.id, isActive: true },
    })

    await writeAudit({
      actor: null,
      companyId: company.id,
      targetUserId: updated.id,
      entityType: 'User',
      entityId: updated.id,
      action: 'user.role_bootstrap_admin',
      previousValues: { role: user.role },
      newValues: { role: ROLES.ADMIN },
      reason: 'Legacy ADMIN_PASSWORD bootstrap',
      req,
    })

    const token = signAccessToken(updated)
    res.json({
      success: true,
      token,
      user: publicUser(updated),
      message: 'User promoted to ADMIN. Prefer logging in with this account; retire ADMIN_PASSWORD when ready.',
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
