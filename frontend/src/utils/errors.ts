/** The message to show for a failed API call. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = error as { userMessage?: string; response?: { data?: { error?: unknown } } }
  if (err?.userMessage) return err.userMessage
  const message = err?.response?.data?.error
  return typeof message === 'string' ? message : fallback
}
