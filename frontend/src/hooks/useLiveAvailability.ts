import { useEffect, useState } from 'react'
import { apiBase } from '../services/api'

interface HealthAiPayload {
  ai?: {
    configured?: boolean
    models?: { live?: boolean }
    models_available?: string[]
  }
}

/**
 * Checks `/health` once on mount and enables the Gemini Live voice UI only when:
 * 1) the build flag `VITE_ENABLE_LIVE_VOICE` is not `'false'`, and
 * 2) the server reports AI configured with a Live model available.
 */
export function useLiveAvailability(): boolean {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (import.meta.env.VITE_ENABLE_LIVE_VOICE === 'false') {
      setAvailable(false)
      return
    }
    let active = true
    const ctl = new AbortController()
    fetch(`${apiBase}/health`, { signal: ctl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then((data: HealthAiPayload | null) => {
        if (!active || !data?.ai?.configured || !data.ai.models?.live) return
        const list = data.ai.models_available
        if (Array.isArray(list) && list.length > 0 && !list.some(m => /live/i.test(m))) return
        setAvailable(true)
      })
      .catch(() => undefined)
    return () => {
      active = false
      ctl.abort()
    }
  }, [])

  return available
}
