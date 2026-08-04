import { useCallback, useEffect, useRef, useState } from 'react'

const SUCCESS_DISPLAY_MS = 3000

/**
 * Single top-bar status channel: success auto-dismisses, errors persist.
 */
export function useTemporaryStatus() {
  const [status, setStatus] = useState(null)
  const timerRef = useRef(null)

  const clearStatusTimer = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearStatus = useCallback(() => {
    clearStatusTimer()
    setStatus(null)
  }, [clearStatusTimer])

  const showSuccess = useCallback(
    (message) => {
      if (!message) {
        return
      }
      clearStatusTimer()
      setStatus({ message, tone: 'success' })
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        setStatus(null)
      }, SUCCESS_DISPLAY_MS)
    },
    [clearStatusTimer],
  )

  const showError = useCallback(
    (message) => {
      if (!message) {
        return
      }
      clearStatusTimer()
      setStatus({ message, tone: 'error' })
    },
    [clearStatusTimer],
  )

  useEffect(
    () => () => {
      clearStatusTimer()
    },
    [clearStatusTimer],
  )

  return {
    statusMessage: status?.message ?? null,
    statusTone: status?.tone ?? null,
    showSuccess,
    showError,
    clearStatus,
  }
}
