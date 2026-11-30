'use client'

import { useEffect, useState } from 'react'
import {
  getWhisperStatus,
  subscribeWhisperStatus,
  type WhisperStatus,
} from '@/domain/engines/speech'

export function useWhisperStatus(): WhisperStatus {
  const [status, setStatus] = useState<WhisperStatus>(getWhisperStatus)
  useEffect(() => subscribeWhisperStatus(() => setStatus(getWhisperStatus())), [])
  return status
}
