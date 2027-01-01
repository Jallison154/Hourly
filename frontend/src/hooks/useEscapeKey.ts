import { useEffect, useRef } from 'react'

/** Open layers, oldest first. Only the newest one reacts to Escape. */
const layers: Array<{ current: () => void }> = []

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  layers[layers.length - 1]?.current()
}

/** Close a sheet or dialog with Escape, leaving anything open underneath it alone. */
export function useEscapeKey(open: boolean, onEscape: () => void) {
  const handler = useRef(onEscape)
  handler.current = onEscape

  useEffect(() => {
    if (!open) return
    if (layers.length === 0) window.addEventListener('keydown', onKeyDown)
    layers.push(handler)
    return () => {
      layers.splice(layers.indexOf(handler), 1)
      if (layers.length === 0) window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])
}
