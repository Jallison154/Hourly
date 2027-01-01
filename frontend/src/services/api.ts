import axios from 'axios'
import { Capacitor } from '@capacitor/core'
import type { User, UserRole, TimeEntry, Break, PayCalculation, TimesheetData, Metrics, PayPeriod, WeeklySchedule } from '../types'

// Auto-detect API URL for mobile access
// If VITE_API_URL is set, use it. Otherwise, try to detect the server IP
const getApiUrl = () => {
  const isDev = import.meta.env.DEV
  const isNative = Capacitor.isNativePlatform()
  
  // Check for explicit API URL in environment variable
  if (import.meta.env.VITE_API_URL) {
    if (isDev) console.log('Using VITE_API_URL:', import.meta.env.VITE_API_URL)
    return import.meta.env.VITE_API_URL
  }
  
  // If running in Capacitor (native iOS app), use a configurable backend URL
  // For production, you'll need to set this to your actual backend server
  if (isNative) {
    // You can set this to your backend server URL
    // For local development, use your Mac's IP address (e.g., http://192.168.1.100:5000/api)
    // For production, use your deployed backend URL
    const nativeApiUrl = import.meta.env.VITE_NATIVE_API_URL || 'http://localhost:5000/api'
    if (isDev) console.log('Using native API URL:', nativeApiUrl)
    return nativeApiUrl
  }
  
  // If we're in the browser, use the current hostname (works for mobile on same network)
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname
    const protocol = window.location.protocol
    
    // If accessing from localhost
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      // In dev mode (npm run dev), Vite proxy handles /api -> localhost:5000
      if (isDev) {
        const relativeUrl = '/api'
        if (isDev) console.log('Using relative API URL for dev proxy:', relativeUrl)
        return relativeUrl
      }
      
      // In preview mode (built files), vite preview doesn't have a proxy
      // So we need to use the full localhost:5000 URL
      const apiUrl = 'http://localhost:5000/api'
      if (isDev) console.log('Using localhost API URL for preview mode (no proxy):', apiUrl)
      return apiUrl
    }
    
    // Served over HTTPS (Cloudflare Tunnel or another reverse proxy): port 5000 isn't
    // exposed there, so use the same-origin /api path that nginx forwards to the backend
    if (protocol === 'https:') {
      return '/api'
    }

    // If accessing from a mobile device or remote IP, use the hostname (server IP)
    // Always use port 5000 for the backend API
    if (hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '') {
      // Always use http for local network IPs (Safari requires explicit protocol)
      // Match common private IP ranges
      const isPrivateIP = /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(hostname)
      const apiProtocol = isPrivateIP ? 'http' : (protocol === 'https:' ? 'https' : 'http')
      const apiUrl = `${apiProtocol}://${hostname}:5000/api`
      if (isDev) console.log('Detected remote access:', { hostname, isPrivateIP, apiProtocol, apiUrl })
      return apiUrl
    }
  }
  
  // Default fallback: use localhost:5000 for local development/preview
  // This handles cases where we can't detect the environment properly
  const defaultUrl = 'http://localhost:5000/api'
  if (isDev) console.log('Using default API URL (fallback):', defaultUrl)
  return defaultUrl
}

const API_URL = getApiUrl()
if (import.meta.env.DEV) console.log('API URL configured:', API_URL)

function clearClientSession() {
  localStorage.removeItem('token')
  sessionStorage.removeItem('hourly_admin_token')
  sessionStorage.removeItem('sessionExpired')
}

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
})

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (import.meta.env.DEV) {
    console.log('API Request:', config.method?.toUpperCase(), config.url, 'to', config.baseURL)
  }
  return config
})

// Add response interceptor for debugging
api.interceptors.response.use(
  (response) => {
    if (import.meta.env.DEV) {
      console.log('API Response:', response.status, response.config.url)
    }
    return response
  },
  (error) => {
    // Always log errors, but with less detail in production
    if (import.meta.env.DEV) {
      console.error('API Error Details:')
      console.error('  Status:', error.response?.status)
      console.error('  Status Text:', error.response?.statusText)
      console.error('  Data:', error.response?.data)
      console.error('  URL:', error.config?.url)
      console.error('  Base URL:', error.config?.baseURL)
      console.error('  Full URL:', error.config?.baseURL + error.config?.url)
      console.error('  Error Code:', error.code)
      console.error('  Error Message:', error.message)
    } else {
      console.error('API Error:', error.response?.status || error.code, error.config?.url)
    }
    
    const msg = error.response?.data?.error || error.response?.data?.message
    const err = error as { userMessage?: string; isSessionExpired?: boolean }
    if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
      err.userMessage = 'Cannot reach server. Please check your connection.'
    } else if (error.response?.status === 401) {
      const isAuthEndpoint =
        error.config?.url?.includes('/auth/login') ||
        error.config?.url?.includes('/auth/register') ||
        error.config?.url?.includes('/admin/login')
      err.userMessage = isAuthEndpoint
        ? 'Invalid email or password'
        : 'Session expired. Please log in again.'
      if (!isAuthEndpoint) {
        err.isSessionExpired = true
        clearClientSession()
        sessionStorage.setItem('sessionExpired', '1')
        if (
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/login')
        ) {
          window.location.assign('/login')
        }
      }
    } else if (error.response?.status === 0) {
      err.userMessage = 'Connection error. Check your network or CORS.'
    } else if (error.response?.status && error.response.status >= 400) {
      err.userMessage = typeof msg === 'string' ? msg : 'Something went wrong. Please try again.'
    }
    return Promise.reject(error)
  }
)

// Auth API
export const authAPI = {
  status: async (): Promise<{ needsFirstUser: boolean; registrationEnabled: boolean }> => {
    const { data } = await api.get('/auth/status')
    return data
  },

  inviteInfo: async (token: string): Promise<{ email: string; role: UserRole; companyName: string }> => {
    const { data } = await api.post('/auth/invite-info', { token })
    return data
  },

  register: async (email: string, password: string, name: string, inviteToken?: string) => {
    const { data } = await api.post('/auth/register', { email, password, name, inviteToken })
    if (data.token) {
      localStorage.setItem('token', data.token)
    }
    return data
  },
  
  login: async (email: string, password: string) => {
    try {
      if (import.meta.env.DEV) {
        const fullUrl = `${api.defaults.baseURL}/auth/login`
        console.log('Login request details:', {
          baseURL: api.defaults.baseURL,
          endpoint: '/auth/login',
          fullUrl,
          hostname: typeof window !== 'undefined' ? window.location.hostname : 'N/A',
          origin: typeof window !== 'undefined' ? window.location.origin : 'N/A'
        })
      }
      
      const { data } = await api.post('/auth/login', { email, password })
      if (data.token) {
        localStorage.setItem('token', data.token)
        if (import.meta.env.DEV) console.log('Login successful, token saved')
      }
      return data
    } catch (error: unknown) {
      const axiosError = error as { code?: string; message?: string; response?: { status?: number; statusText?: string; data?: unknown }; config?: { url?: string; baseURL?: string; method?: string; headers?: unknown } }
      
      if (import.meta.env.DEV) {
        console.error('Login API error details:', {
          message: axiosError.message,
          code: axiosError.code,
          status: axiosError.response?.status,
          statusText: axiosError.response?.statusText,
          data: axiosError.response?.data,
          config: {
            url: axiosError.config?.url,
            baseURL: axiosError.config?.baseURL,
            method: axiosError.config?.method,
            headers: axiosError.config?.headers
          },
          fullUrl: (axiosError.config?.baseURL || '') + (axiosError.config?.url || '')
        })
      }
      
      if (axiosError.code === 'ERR_NETWORK' || axiosError.message?.includes('Network Error') || axiosError.message?.includes('Failed to fetch')) {
        const errorMsg = `Cannot connect to server at ${api.defaults.baseURL}. ` +
          `Please check: 1) Backend is running, 2) You're on the same network, 3) Firewall allows port 5000`
        throw new Error(errorMsg)
      }
      throw error
    }
  },
  
  bootstrapAdmin: async (email: string, adminPassword: string) => {
    const { data } = await api.post('/auth/bootstrap-admin', { email, adminPassword })
    if (data.token) localStorage.setItem('token', data.token)
    return data
  },

  logout: async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      /* ignore */
    }
    clearClientSession()
  },
}

// User API
export const userAPI = {
  getProfile: async (): Promise<User> => {
    const { data } = await api.get('/user/profile')
    return data
  },
  
  updateProfile: async (updates: Partial<User>): Promise<User> => {
    const { data } = await api.put('/user/profile', updates)
    return data
  },
  
  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await api.post('/user/change-password', { currentPassword, newPassword })
  },

  completeSetup: async (): Promise<User> => {
    const { data } = await api.post('/user/complete-setup')
    return data
  },
  
  getSchedule: async (): Promise<WeeklySchedule> => {
    const { data } = await api.get('/user/schedule')
    return data
  },
  
  updateSchedule: async (schedule: WeeklySchedule): Promise<WeeklySchedule> => {
    const { data } = await api.put('/user/schedule', schedule)
    return data
  }
}

// Time Entries API
/** Lets the nav and top bar refresh clock status right away instead of on their next poll. */
export const CLOCK_CHANGE_EVENT = 'hourly:clock-change'
const notifyClockChange = () => window.dispatchEvent(new Event(CLOCK_CHANGE_EVENT))

export const timeEntriesAPI = {
  getStatus: async () => {
    const { data } = await api.get('/time-entries/status')
    return data
  },
  
  clockIn: async (clockInTime?: string): Promise<TimeEntry> => {
    const { data } = await api.post('/time-entries/clock-in', { clockInTime })
    notifyClockChange()
    return data
  },
  
  clockOut: async (clockOutTime?: string, breakMinutes?: number): Promise<TimeEntry | null> => {
    const { data } = await api.post('/time-entries/clock-out', { clockOutTime, breakMinutes })
    notifyClockChange()
    return data
  },
  
  getEntries: async (startDate?: string, endDate?: string): Promise<TimeEntry[]> => {
    const params: Record<string, string> = {}
    if (startDate) params.startDate = startDate
    if (endDate) params.endDate = endDate
    const { data } = await api.get('/time-entries', { params })
    return data
  },
  
  getEntry: async (id: string): Promise<TimeEntry> => {
    const { data } = await api.get(`/time-entries/${id}`)
    return data
  },
  
  createEntry: async (entry: {
    clockIn: string
    clockOut?: string
    notes?: string
    isManualEntry?: boolean
  }): Promise<TimeEntry> => {
    const { data } = await api.post('/time-entries', entry)
    return data
  },
  
  updateEntry: async (id: string, updates: {
    clockIn?: string
    clockOut?: string | null
    notes?: string | null
    totalBreakMinutes?: number
  }): Promise<TimeEntry> => {
    const { data } = await api.put(`/time-entries/${id}`, updates)
    return data
  },
  
  deleteEntry: async (id: string): Promise<void> => {
    await api.delete(`/time-entries/${id}`)
    notifyClockChange()
  },
  
  deleteAllEntries: async (): Promise<{ message: string; deletedCount: number; skippedLocked?: number }> => {
    const { data } = await api.delete('/time-entries/all')
    return data
  },
  
  addBreak: async (entryId: string, breakData: {
    breakType: 'lunch' | 'rest' | 'other'
    startTime: string
    endTime?: string
    duration?: number
    notes?: string
  }): Promise<Break> => {
    const { data } = await api.post(`/time-entries/${entryId}/breaks`, breakData)
    notifyClockChange()
    return data
  },
  
  updateBreak: async (breakId: string, updates: {
    breakType?: 'lunch' | 'rest' | 'other'
    startTime?: string
    endTime?: string | null
    duration?: number | null
    notes?: string | null
  }): Promise<Break> => {
    const { data } = await api.put(`/time-entries/breaks/${breakId}`, updates)
    notifyClockChange()
    return data
  },
  
  deleteBreak: async (breakId: string): Promise<void> => {
    await api.delete(`/time-entries/breaks/${breakId}`)
    notifyClockChange()
  },
  
  deleteBulk: async (startDate: string, endDate: string): Promise<{ deletedCount: number; message: string; skippedLocked?: number }> => {
    // Use POST instead of DELETE since some browsers/proxies don't support DELETE with body
    const { data } = await api.post('/time-entries/bulk-delete', {
      startDate,
      endDate
    })
    return data
  },
  
  exportEntries: async (startDate?: string, endDate?: string): Promise<Blob> => {
    const params: Record<string, string> = {}
    if (startDate) params.startDate = startDate
    if (endDate) params.endDate = endDate
    
    const response = await api.get<Blob>('/time-entries/export', {
      params,
      responseType: 'blob'
    })

    const blob = response.data
    const ctRaw = response.headers['content-type']
    const contentType =
      typeof ctRaw === 'string'
        ? ctRaw
        : Array.isArray(ctRaw)
          ? ctRaw.join('; ')
          : ''

    // Check if the blob is actually a JSON error response
    if (blob.type === 'application/json' || contentType.includes('application/json')) {
      const text = await blob.text()
      let message = 'Failed to export time entries'
      try {
        const errorData = JSON.parse(text) as { error?: string }
        message = errorData.error ?? message
      } catch {
        // Body was not JSON despite content-type hint
      }
      throw new Error(message)
    }

    return blob
  }
}

// Timesheet API
export const timesheetAPI = {
  getTimesheet: async (startDate?: string, endDate?: string): Promise<TimesheetData> => {
    if (startDate && endDate) {
      // Encode dates for URL path (replace colons and other special chars)
      const encodedStart = encodeURIComponent(startDate)
      const encodedEnd = encodeURIComponent(endDate)
      const { data } = await api.get(`/timesheet/${encodedStart}/${encodedEnd}`)
      return data
    }
    const { data } = await api.get('/timesheet')
    return data
  },
  getPayPeriods: async (): Promise<Array<{ start: string; end: string }>> => {
    const { data } = await api.get('/timesheet/periods')
    return data
  },
  exportCsv: async (startDate: string, endDate: string): Promise<Blob> => {
    const encodedStart = encodeURIComponent(startDate)
    const encodedEnd = encodeURIComponent(endDate)
    const response = await api.get(`/timesheet/export/${encodedStart}/${encodedEnd}`, {
      responseType: 'blob'
    })
    return response.data
  }
}

// Paycheck API
export const paycheckAPI = {
  getEstimate: async (startDate?: string, endDate?: string, params?: {
    hours?: number
    hourlyRate?: number
  }): Promise<PayCalculation & {
    hourlyRate: number
    hours?: number
    payPeriod?: PayPeriod
    weeklyBreakdown?: Array<PayCalculation & { weekNumber: number; start: string; end: string }>
  }> => {
    const queryParams: Record<string, string | number | undefined> = { ...params }
    if (startDate) queryParams.startDate = startDate
    if (endDate) queryParams.endDate = endDate
    const { data } = await api.get('/paycheck/estimate', { params: queryParams })
    return data
  },

  /** Summary of the tax table estimates use (defaults to the current year) */
  getTaxTable: async (year?: number): Promise<TaxTableSummary> => {
    const { data } = await api.get('/paycheck/tax-table', { params: year ? { year } : undefined })
    return data
  },
}

export interface TaxTableSummary {
  year: number
  federalStandardDeduction: { single: number; married: number }
  socialSecurityRate: number
  socialSecurityWageBase: number
  medicareRate: number
  montana: { threshold: { single: number; married: number }; lowerRate: number; upperRate: number }
}

// Metrics API
export const metricsAPI = {
  getMetrics: async (): Promise<Metrics> => {
    const { data } = await api.get('/metrics')
    return data
  }
}

// Import API
export const importAPI = {
  importHoursKeeper: async (params: {
    csvContent: string
    startDate?: string
    endDate?: string
  }): Promise<{
    success: boolean
    imported: number
    skipped: number
    total: number
  }> => {
    const { data } = await api.post('/import', params)
    return data
  }
}

// Admin / manager dashboard (uses normal user JWT + role)
export interface AdminDashboardUser {
  id: string
  name: string
  email: string
  role?: string
  isActive?: boolean
  isClockedIn: boolean
  clockedInSince: string | null
  onBreak?: boolean
  currentWeekHours: number
  overtimeHours?: number
  hoursLeft: number
  unusuallyLongShift?: boolean
  openShiftHours?: number | null
  pendingTimesheets?: number
}

export interface AdminDashboard {
  workWeek: { start: string; end: string }
  summary?: {
    clockedIn: number
    onBreak: number
    missingClockOut: number
    inOvertime: number
    awaitingApproval: number
  }
  users: AdminDashboardUser[]
}

export const adminAPI = {
  getDashboard: async (): Promise<AdminDashboard> => {
    const { data } = await api.get('/admin/dashboard')
    return data
  },
  getAudit: async () => {
    const { data } = await api.get('/admin/audit')
    return data
  },
}

export interface Employee {
  id: string
  name: string
  email: string
  role: UserRole
  isActive: boolean
  managerId: string | null
  hourlyRate: number
  timezone: string | null
  createdAt: string
  mustResetPassword: boolean
  needsSetup: boolean
}

export interface PendingInvite {
  id: string
  email: string
  role: UserRole
  expiresAt: string
}

export const employeesAPI = {
  list: async (): Promise<Employee[]> => {
    const { data } = await api.get('/employees')
    return data.users
  },
  create: async (payload: {
    name: string
    email: string
    role: UserRole
  }): Promise<{ temporaryPassword: string }> => {
    const { data } = await api.post('/employees', payload)
    return data
  },
  update: async (
    id: string,
    payload: Partial<Pick<Employee, 'name' | 'email' | 'role' | 'managerId' | 'hourlyRate' | 'isActive'>>
  ): Promise<void> => {
    await api.patch(`/employees/${id}`, payload)
  },
  resetPassword: async (id: string): Promise<{ temporaryPassword: string }> => {
    const { data } = await api.post(`/employees/${id}/reset-password`)
    return data
  },
  /** Returns the full link to share */
  invite: async (email: string, role: UserRole = 'EMPLOYEE'): Promise<string> => {
    const { data } = await api.post('/employees/invite', { email, role })
    return `${window.location.origin}${data.invitePath}`
  },
  listInvites: async (): Promise<PendingInvite[]> => {
    const { data } = await api.get('/employees/invites')
    return data.invites
  },
  revokeInvite: async (id: string): Promise<void> => {
    await api.delete(`/employees/invites/${id}`)
  },
}

export interface CompanySettings {
  name: string
  timezone: string
  workWeekStartDay: number
  overtimeThresholdMinutes: number
  overtimeMultiplier: number
  defaultPayPeriodType: 'weekly' | 'monthly'
  payPeriodEndDay: number
  registrationEnabled: boolean
}

export const companyAPI = {
  getSettings: async (): Promise<CompanySettings> => {
    const { data } = await api.get('/company/settings')
    return data.company
  },
  updateSettings: async (payload: Partial<CompanySettings>): Promise<CompanySettings> => {
    const { data } = await api.put('/company/settings', payload)
    return data.company
  },
}

export const timesheetsAPI = {
  getCurrent: async (start: string, end: string) => {
    const { data } = await api.get('/timesheets/current', { params: { start, end } })
    return data
  },
  submit: async (id: string) => {
    const { data } = await api.post(`/timesheets/${id}/submit`)
    return data
  },
  withdraw: async (id: string) => {
    const { data } = await api.post(`/timesheets/${id}/withdraw`)
    return data
  },
  approve: async (id: string) => {
    const { data } = await api.post(`/timesheets/${id}/approve`)
    return data
  },
  reject: async (id: string, reason: string) => {
    const { data } = await api.post(`/timesheets/${id}/reject`, { reason })
    return data
  },
}

export const systemAPI = {
  detailedHealth: async () => {
    const { data } = await api.get('/system/health/detailed')
    return data
  },
}

export default api


