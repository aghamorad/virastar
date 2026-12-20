// The writing modes — single source of truth loaded from shared/modes.json
// so the Web app and native macOS/mobile clients never drift out of sync.

import rawModes from '../shared/modes.json' with { type: 'json' }

export type ModeGroup = 'practical' | 'playful'

export type Register =
  | 'standard'
  | 'formal'
  | 'academic'
  | 'admin'
  | 'legal'
  | 'casual'
  | 'literary'
  | 'divani'
  | 'street'
  | 'genz'
  | 'taarof'
  | 'flattery'
  | 'poetic'

export interface WritingMode {
  id: string
  label: string
  /** Short phrase under the label — the editor's promise. */
  tagline: string
  /** Longer description shown in the style sheet. */
  description: string
  group: ModeGroup
  register: Register
  /** Sentence connectors woven in by the offline engine. */
  connectors?: string[]
  /** Polite/literary wrappers applied by the offline engine. */
  opener?: string
  closer?: string
  /** The instruction handed to an online editing model. */
  instruction: string
}

export const MODES: WritingMode[] = rawModes as WritingMode[]

export const PRACTICAL_MODES = MODES.filter((m) => m.group === 'practical')
export const PLAYFUL_MODES = MODES.filter((m) => m.group === 'playful')

/** The compact default modes always visible on the single-row editor rail. */
export const QUICK_MODE_IDS = ['tashih', 'rasmi', 'edari', 'daneshgahi', 'khodmani', 'adabi'] as const

export function getMode(id: string): WritingMode {
  return MODES.find((m) => m.id === id) ?? MODES[0]
}
