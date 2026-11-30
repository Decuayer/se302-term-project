import { useEffect, useState } from 'react'
import { useAppStore } from './useAppStore'

export function useImportStatus() {
  const status = useAppStore((state) => state.importStatus)
  const refresh = useAppStore((state) => state.refreshImportStatus)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let mounted = true
    void refresh().catch(() => {
      if (mounted) setLoadFailed(true)
    })
    return () => {
      mounted = false
    }
  }, [refresh])

  return { status, loadFailed }
}
