'use client'

import { useEffect, useState } from 'react'
import { pendingUpdateInfo, type ReleaseUpdateInfo } from '@/domain/updates'

export function useUpdate(): {
  newer: string
  info: ReleaseUpdateInfo | null
  checked: boolean
} {
  const [info, setInfo] = useState<ReleaseUpdateInfo | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let live = true
    void pendingUpdateInfo().then((found) => {
      if (!live) return
      setInfo(found)
      setChecked(true)
    })
    return () => {
      live = false
    }
  }, [])

  return { newer: info?.version ?? '', info, checked }
}
