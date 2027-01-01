import express from 'express'
import bcrypt from 'bcryptjs'
import { authenticate, AuthRequest } from '../middleware/auth'
import { z } from 'zod'
import prisma from '../utils/prisma'

const router = express.Router()

const updateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  hourlyRate: z.number().min(0).optional(),
  overtimeRate: z.number().positive().optional(),
  overtimeThresholdHours: z.number().positive().max(168).optional(),
  workweekStartDay: z.number().int().min(0).max(6).optional(),
  timeRoundingInterval: z.number().int().min(1).max(60).optional(),
  profileImage: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
  payPeriodType: z.enum(['weekly', 'monthly']).optional(),
  payPeriodEndDay: z.number().int().min(1).max(31).optional(),
  paycheckAdjustment: z.number().optional(),
  state: z.union([z.string().max(2), z.literal('')]).optional().nullable(),
  stateTaxRate: z.number().min(0).max(1).optional().nullable(),
  filingStatus: z.enum(['single', 'married']).optional(),
  weeklySchedule: z.string().optional().nullable(), // JSON string
  timezone: z.string().max(64).optional().nullable() // IANA timezone e.g. America/Denver
})

const userPublicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  companyId: true,
  managerId: true,
  mustResetPassword: true,
  needsSetup: true,
  hourlyRate: true,
  overtimeRate: true,
  overtimeThresholdHours: true,
  workweekStartDay: true,
  timeRoundingInterval: true,
  profileImage: true,
  payPeriodType: true,
  payPeriodEndDay: true,
  paycheckAdjustment: true,
  state: true,
  stateTaxRate: true,
  filingStatus: true,
  weeklySchedule: true,
  timezone: true,
  createdAt: true,
} as const

// Get user profile
router.get('/profile', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: userPublicSelect,
    })
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    
    res.json(user)
  } catch (error) {
    console.error('Get profile error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update user profile
router.put('/profile', authenticate, async (req: AuthRequest, res) => {
  try {
    const data = updateProfileSchema.parse(req.body)

    // Never allow self-service role / active / manager changes via profile
    const body = req.body as Record<string, unknown>
    if ('role' in body || 'isActive' in body || 'managerId' in body || 'companyId' in body) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    
    // Normalize empty strings to null for nullable fields
    const normalizedData: Record<string, unknown> = { ...data }
    if (normalizedData.profileImage === '') {
      normalizedData.profileImage = null
    }
    if (normalizedData.state === '') {
      normalizedData.state = null
    }
    if (normalizedData.timezone === '') {
      normalizedData.timezone = null
    }
    
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: normalizedData,
      select: userPublicSelect,
    })
    
    res.json(user)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Update profile error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10, 'Password must be at least 10 characters')
})

// Change password
router.post('/change-password', authenticate, async (req: AuthRequest, res) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body)
    
    // Get user with password
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, password: true }
    })
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    
    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.password)
    if (!isValid) {
      // 400, not 401: the session is fine, and the app signs people out on 401
      return res.status(400).json({ error: 'Current password is incorrect' })
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'Choose a password you are not already using' })
    }
    
    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10)
    
    // Update password
    await prisma.user.update({
      where: { id: req.userId },
      data: { password: hashedPassword, mustResetPassword: false }
    })
    
    res.json({ message: 'Password changed successfully' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Change password error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Finish (or skip) the setup wizard
router.post('/complete-setup', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { needsSetup: false },
      select: userPublicSelect,
    })
    res.json(user)
  } catch (error) {
    console.error('Complete setup error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

const weeklyScheduleSchema = z.object({
  monday: z.number().min(0).max(24).optional(),
  tuesday: z.number().min(0).max(24).optional(),
  wednesday: z.number().min(0).max(24).optional(),
  thursday: z.number().min(0).max(24).optional(),
  friday: z.number().min(0).max(24).optional(),
  saturday: z.number().min(0).max(24).optional(),
  sunday: z.number().min(0).max(24).optional()
})

// Get weekly schedule
router.get('/schedule', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { weeklySchedule: true }
    })
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    
    // Parse JSON schedule or return default
    let schedule = {
      monday: 0,
      tuesday: 0,
      wednesday: 0,
      thursday: 0,
      friday: 0,
      saturday: 0,
      sunday: 0
    }
    
    if (user.weeklySchedule) {
      try {
        schedule = { ...schedule, ...JSON.parse(user.weeklySchedule) }
      } catch (e) {
        console.error('Error parsing weekly schedule:', e)
      }
    }
    
    res.json(schedule)
  } catch (error) {
    console.error('Get schedule error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Update weekly schedule
router.put('/schedule', authenticate, async (req: AuthRequest, res) => {
  try {
    const schedule = weeklyScheduleSchema.parse(req.body)
    
    // Convert to JSON string
    const scheduleJson = JSON.stringify(schedule)
    
    await prisma.user.update({
      where: { id: req.userId },
      data: { weeklySchedule: scheduleJson }
    })
    
    res.json(schedule)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors })
    }
    console.error('Update schedule error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router


