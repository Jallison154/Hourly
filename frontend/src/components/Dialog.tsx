import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { XMarkIcon } from '@heroicons/react/24/outline'
import Button from './Button'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  message: string
  type?: 'alert' | 'confirm' | 'info'
  confirmText?: string
  cancelText?: string
  onConfirm?: () => void
  onCancel?: () => void
}

export default function Dialog({
  open,
  onClose,
  title,
  message,
  type = 'alert',
  confirmText = 'OK',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
}: DialogProps) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      // Dismissing goes through onCancel so a pending showAlert() promise resolves
      if (e.key === 'Escape' && (type === 'alert' || type === 'info')) {
        onCancel?.()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, type, onClose, onCancel])

  const handleConfirm = () => {
    if (onConfirm) onConfirm()
    onClose()
  }

  const handleCancel = () => {
    if (onCancel) onCancel()
    onClose()
  }

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      if (type === 'alert' || type === 'info') handleCancel()
    }
  }

  const destructive = /delete|remove|cancel/i.test(confirmText)
  const confirmVariant = type === 'confirm' && destructive ? 'danger' : 'primary'

  const modal = (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
          <motion.button
            type="button"
            aria-label="Close"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={handleBackdropClick}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="
              relative z-10 w-full max-w-md overflow-y-auto rounded-t-2xl bg-surface p-6 shadow-2xl
              max-h-[min(92dvh,100%)]
              pb-[max(1.5rem,env(safe-area-inset-bottom))]
              sm:rounded-2xl sm:pb-6
            "
            onClick={(e) => e.stopPropagation()}
          >
            {(type === 'alert' || type === 'info') && (
              <button
                type="button"
                aria-label="Close"
                onClick={handleCancel}
                className="absolute right-3 top-3 rounded-lg p-2 text-ink-subtle hover:bg-surface-2 hover:text-ink-muted transition-colors"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            )}

            <h3 className="text-xl font-bold text-ink pr-8">
              {title}
            </h3>

            <p className="mt-3 text-ink-muted whitespace-pre-line">
              {message}
            </p>

            <div
              className={`mt-6 flex gap-3 ${
                type === 'confirm' ? 'flex-col-reverse sm:flex-row sm:justify-end' : 'justify-end'
              }`}
            >
              {type === 'confirm' && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleCancel}
                  fullWidth
                  className="sm:!w-auto"
                >
                  {cancelText}
                </Button>
              )}
              <Button
                variant={confirmVariant}
                size="md"
                onClick={type === 'confirm' ? handleConfirm : handleCancel}
                fullWidth
                className="sm:!w-auto"
              >
                {confirmText}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  if (typeof document === 'undefined') return null
  return createPortal(modal, document.body)
}
