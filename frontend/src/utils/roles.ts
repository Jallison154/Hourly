import type { UserRole } from '../types'

export const ROLE_LABELS: Record<UserRole, string> = {
  EMPLOYEE: 'Employee: tracks their own time',
  MANAGER: 'Manager: also sees their team',
  ADMIN: 'Admin: also manages users',
}

export const ROLE_NAMES: Record<UserRole, string> = {
  EMPLOYEE: 'Employee',
  MANAGER: 'Manager',
  ADMIN: 'Admin',
}
