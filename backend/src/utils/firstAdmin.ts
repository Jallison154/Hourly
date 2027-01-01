import prisma from './prisma'
import { env } from '../config/env'
import { ROLES } from '../constants/roles'
import { getOrCreateDefaultCompany } from './company'
import { writeAudit } from './audit'

export type FirstAdminResult = 'exists' | 'no-users' | 'promoted' | 'ambiguous'

/**
 * Runs at startup so an install that predates roles ends up with an administrator.
 * Does nothing once any ADMIN exists. Promotes ADMIN_EMAIL when it is set, otherwise
 * the only account. With several accounts and no ADMIN_EMAIL it never guesses.
 */
export async function ensureFirstAdmin(adminEmail = env.ADMIN_EMAIL): Promise<FirstAdminResult> {
  if ((await prisma.user.count({ where: { role: ROLES.ADMIN } })) > 0) return 'exists'

  const userCount = await prisma.user.count()
  if (userCount === 0) return 'no-users'

  const candidate = adminEmail
    ? await prisma.user.findUnique({ where: { email: adminEmail } })
    : userCount === 1
      ? await prisma.user.findFirst()
      : null

  if (!candidate || !candidate.isActive) {
    console.warn(
      adminEmail
        ? 'No administrator yet: ADMIN_EMAIL does not match an active account.'
        : 'No administrator yet: set ADMIN_EMAIL to the account that should be the administrator, then restart.'
    )
    return 'ambiguous'
  }

  const company = await getOrCreateDefaultCompany()
  await prisma.$transaction([
    prisma.user.update({
      where: { id: candidate.id },
      data: {
        role: ROLES.ADMIN,
        companyId: candidate.companyId ?? company.id,
        needsSetup: true,
      },
    }),
    // From here on people join by invite; the admin can reopen sign-up in the app
    prisma.company.update({ where: { id: company.id }, data: { registrationEnabled: false } }),
  ])
  await writeAudit({
    actor: null,
    companyId: company.id,
    targetUserId: candidate.id,
    entityType: 'User',
    entityId: candidate.id,
    action: 'user.role_first_admin',
    previousValues: { role: candidate.role },
    newValues: { role: ROLES.ADMIN },
    reason: adminEmail ? 'ADMIN_EMAIL at startup' : 'Only account at startup',
  })
  console.log('Promoted the first administrator account.')
  return 'promoted'
}
