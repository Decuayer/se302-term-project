import { useEffect, useState } from 'react'
import { useAppStore } from './useAppStore'

type ImportStatusFailure = 'desktopRequired' | 'backendPending' | 'loadFailed'

export function useImportStatus() {
  const status = useAppStore((state) => state.importStatus)
  const refresh = useAppStore((state) => state.refreshImportStatus)
  const [failure, setFailure] = useState<ImportStatusFailure | null>(null)

  useEffect(() => {
    let mounted = true
    async function load(): Promise<ImportStatusFailure | null> {
      if (!window.api?.getImportStatus) return 'desktopRequired'

      try {
        const result = await refresh()
        if (result.ok) return null
        return result.error.code === 'NOT_IMPLEMENTED' ? 'backendPending' : 'loadFailed'
      } catch {
        return 'loadFailed'
      }
    }

    void load().then((reason) => {
      if (mounted) setFailure(reason)
    })
    return () => {
      mounted = false
    }
  }, [refresh])

  return { status, failure }
}
