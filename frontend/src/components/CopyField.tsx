import { useRef, useState } from 'react'
import Button from './Button'
import { Input } from './ui'

/** Read-only value with a copy button. Falls back to selecting the text on plain-HTTP (LAN) addresses. */
export default function CopyField({ label, value }: { label: string; value: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'copied' | 'selected'>('idle')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      inputRef.current?.select()
      setStatus('selected')
    }
  }

  return (
    <div>
      <label className="field-label" htmlFor="copy-value">
        {label}
      </label>
      <div className="flex gap-2">
        <Input
          id="copy-value"
          ref={inputRef}
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 font-mono text-sm"
        />
        <Button variant="secondary" onClick={copy}>
          {status === 'copied' ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="field-hint" role="status">
        {status === 'selected' ? 'Selected. Press Ctrl or ⌘ + C to copy.' : ''}
      </p>
    </div>
  )
}
