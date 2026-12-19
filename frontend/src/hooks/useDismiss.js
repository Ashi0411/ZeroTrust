import { useEffect, useRef } from 'react'

export function useDismiss(open, onClose) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined

    function handlePointer(event) {
      if (ref.current && !ref.current.contains(event.target)) {
        closeRef.current()
      }
    }

    function handleKey(event) {
      if (event.key === 'Escape') closeRef.current()
    }

    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return ref
}
