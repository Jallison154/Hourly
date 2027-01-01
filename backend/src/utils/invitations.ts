import { createHash, randomBytes } from 'crypto'
import prisma from './prisma'

export function createInviteToken() {
  const token = randomBytes(32).toString('hex')
  return { token, tokenHash: hashInviteToken(token) }
}

export function hashInviteToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

/** The invitation for a link, or null when it is unknown, used or expired. */
export async function findUsableInvitation(token: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
  })
  if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) return null
  return invitation
}
