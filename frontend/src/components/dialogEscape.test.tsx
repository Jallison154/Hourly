import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import Dialog from './Dialog'
import Sheet from './Sheet'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
function render(ui: React.ReactNode) {
  root ??= createRoot(document.createElement('div'))
  act(() => root!.render(ui))
}
const escape = () => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('Escape key', () => {
  it('cancels a confirm dialog without confirming it', () => {
    const onClose = vi.fn()
    const onConfirm = vi.fn()
    render(<Dialog open type="confirm" title="Delete?" message="" onClose={onClose} onConfirm={onConfirm} />)
    escape()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('closes only the top layer, then the one under it', () => {
    const closeSheet = vi.fn()
    const closeDialog = vi.fn()
    const ui = (dialogOpen: boolean) => (
      <>
        <Dialog open={dialogOpen} type="confirm" title="Delete?" message="" onClose={closeDialog} />
        <Sheet open title="Edit shift" onClose={closeSheet}>
          form
        </Sheet>
      </>
    )
    render(ui(false))
    render(ui(true))
    escape()
    expect(closeDialog).toHaveBeenCalledTimes(1)
    expect(closeSheet).not.toHaveBeenCalled()
    render(ui(false))
    escape()
    expect(closeSheet).toHaveBeenCalledTimes(1)
  })
})
