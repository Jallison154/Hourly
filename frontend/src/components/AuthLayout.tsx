import type { ReactNode } from 'react'
import { motion } from 'framer-motion'

/** Shared shell for the signed-out screens: brand mark, title, card, footer link. (From PR #21.) */
export default function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-okami-bg px-4 py-10">
      {/* Soft brand glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[44rem] -translate-x-1/2 rounded-full bg-okami-accent/20 blur-3xl"
      />
      <motion.main
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-sm"
      >
        <div className="mb-7 flex flex-col items-center text-center">
          <img src="/logo.svg" alt="" className="mb-4 h-14 w-14" />
          <h1 className="font-display text-2xl font-bold tracking-tight text-okami-text">{title}</h1>
          <p className="mt-1 text-sm text-okami-muted">{subtitle}</p>
        </div>
        <div className="rounded-panel border border-okami-border bg-okami-panel p-6 shadow-panel sm:p-7">
          {children}
        </div>
        <p className="mt-6 text-center text-sm text-okami-muted">{footer}</p>
      </motion.main>
    </div>
  )
}
