// Bespoke single-weight geometric SVG glyphs — zero emoji UI icons.

type P = { size?: number; className?: string }

export function EditGlyph({ size = 20, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="currentColor" className={className} aria-hidden="true">
      <path d="M 50 4 L 96 50 L 50 96 L 4 50 Z M 18 18 L 82 18 L 82 82 L 18 82 Z" />
    </svg>
  )
}

export function StylesGlyph({ size = 20, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="34" cy="34" r="22" fill="currentColor" opacity="0.55" />
      <circle cx="66" cy="66" r="26" fill="currentColor" opacity="0.35" />
      <circle cx="70" cy="26" r="14" fill="currentColor" />
    </svg>
  )
}

export function HistoryGlyph({ size = 20, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="20" y="18" width="60" height="64" rx="10" fill="none" stroke="currentColor" strokeWidth="8" />
      <line x1="34" y1="40" x2="66" y2="40" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <line x1="34" y1="56" x2="60" y2="56" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <line x1="34" y1="70" x2="52" y2="70" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function SettingsGlyph({ size = 20, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="24" fill="none" stroke="currentColor" strokeWidth="8" />
      <line x1="50" y1="10" x2="50" y2="26" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <line x1="50" y1="74" x2="50" y2="90" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <line x1="10" y1="50" x2="26" y2="50" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <line x1="74" y1="50" x2="90" y2="50" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function CopyGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="32" y="32" width="48" height="48" rx="10" fill="none" stroke="currentColor" strokeWidth="8" />
      <path d="M 20 68 V 22 a 6 6 0 0 1 6 -6 h 42" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PasteGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <rect x="22" y="22" width="56" height="66" rx="10" strokeWidth="8" />
      <rect x="36" y="12" width="28" height="18" rx="6" strokeWidth="7" fill="var(--color-paper)" />
      <line x1="36" y1="50" x2="64" y2="50" strokeWidth="8" strokeLinecap="round" />
      <line x1="36" y1="66" x2="56" y2="66" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function SaveGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M 18 22 a 8 8 0 0 1 8 -8 h 34 l 22 22 v 44 a 8 8 0 0 1 -8 8 h -48 a 8 8 0 0 1 -8 -8 Z" fill="none" stroke="currentColor" strokeWidth="8" strokeLinejoin="round" />
      <path d="M 32 16 v 24 h 30 V 16 M 68 86 V 58 H 32 v 28" fill="none" stroke="currentColor" strokeWidth="7" strokeLinejoin="round" />
    </svg>
  )
}

export function CheckGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M 22 52 l 18 18 l 38 -42" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function MicGlyph({ size = 20, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <rect x="36" y="12" width="28" height="44" rx="14" strokeWidth="8" />
      <path d="M 24 46 a 26 26 0 0 0 52 0" strokeWidth="8" strokeLinecap="round" />
      <line x1="50" y1="72" x2="50" y2="88" strokeWidth="8" strokeLinecap="round" />
      <line x1="36" y1="88" x2="64" y2="88" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function ShareGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <circle cx="70" cy="24" r="12" strokeWidth="8" />
      <circle cx="28" cy="50" r="12" strokeWidth="8" />
      <circle cx="70" cy="76" r="12" strokeWidth="8" />
      <line x1="39" y1="44" x2="59" y2="30" strokeWidth="8" strokeLinecap="round" />
      <line x1="39" y1="56" x2="59" y2="70" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function KeyboardGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <rect x="10" y="24" width="80" height="52" rx="12" strokeWidth="8" />
      <line x1="24" y1="40" x2="32" y2="40" strokeWidth="8" strokeLinecap="round" />
      <line x1="44" y1="40" x2="52" y2="40" strokeWidth="8" strokeLinecap="round" />
      <line x1="64" y1="40" x2="76" y2="40" strokeWidth="8" strokeLinecap="round" />
      <line x1="28" y1="58" x2="72" y2="58" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function CloudGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 28 74 h 46 a 16 16 0 0 0 2 -32 a 24 24 0 0 0 -46 -6 a 18 18 0 0 0 -2 38 Z" strokeWidth="8" strokeLinejoin="round" />
    </svg>
  )
}

export function CpuGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <rect x="26" y="26" width="48" height="48" rx="10" strokeWidth="8" />
      <rect x="40" y="40" width="20" height="20" rx="4" fill="currentColor" />
      <line x1="38" y1="12" x2="38" y2="26" strokeWidth="8" strokeLinecap="round" />
      <line x1="62" y1="12" x2="62" y2="26" strokeWidth="8" strokeLinecap="round" />
      <line x1="38" y1="74" x2="38" y2="88" strokeWidth="8" strokeLinecap="round" />
      <line x1="62" y1="74" x2="62" y2="88" strokeWidth="8" strokeLinecap="round" />
      <line x1="12" y1="38" x2="26" y2="38" strokeWidth="8" strokeLinecap="round" />
      <line x1="12" y1="62" x2="26" y2="62" strokeWidth="8" strokeLinecap="round" />
      <line x1="74" y1="38" x2="88" y2="38" strokeWidth="8" strokeLinecap="round" />
      <line x1="74" y1="62" x2="88" y2="62" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function UndoGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 30 34 H 64 a 20 20 0 0 1 0 40 H 38" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 42 20 L 26 34 L 42 48" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function CloseGlyph({ size = 16, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <line x1="24" y1="24" x2="76" y2="76" strokeWidth="10" strokeLinecap="round" />
      <line x1="76" y1="24" x2="24" y2="76" strokeWidth="10" strokeLinecap="round" />
    </svg>
  )
}

export function ChevronDownGlyph({ size = 16, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 24 38 L 50 64 L 76 38" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function SlidersGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <line x1="16" y1="30" x2="84" y2="30" strokeWidth="8" strokeLinecap="round" />
      <circle cx="38" cy="30" r="10" fill="var(--color-paper)" strokeWidth="8" />
      <line x1="16" y1="70" x2="84" y2="70" strokeWidth="8" strokeLinecap="round" />
      <circle cx="64" cy="70" r="10" fill="var(--color-paper)" strokeWidth="8" />
    </svg>
  )
}

export function PhoneGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <rect x="26" y="10" width="48" height="80" rx="12" strokeWidth="8" />
      <line x1="42" y1="76" x2="58" y2="76" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function SpeakerGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 18 38 h 18 l 22 -18 v 60 l -22 -18 H 18 Z" strokeWidth="8" strokeLinejoin="round" />
      <path d="M 70 36 a 20 20 0 0 1 0 28" strokeWidth="8" strokeLinecap="round" />
      <path d="M 80 24 a 34 34 0 0 1 0 52" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function DownloadGlyph({ size = 18, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <line x1="50" y1="16" x2="50" y2="66" strokeWidth="8" strokeLinecap="round" />
      <path d="M 30 48 L 50 68 L 70 48" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 20 76 v 6 a 6 6 0 0 0 6 6 h 48 a 6 6 0 0 0 6 -6 v -6" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function ExternalLinkGlyph({ size = 16, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 56 18 h 26 v 26" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="82" y1="18" x2="46" y2="54" strokeWidth="8" strokeLinecap="round" />
      <path d="M 72 56 v 20 a 8 8 0 0 1 -8 8 H 24 a 8 8 0 0 1 -8 -8 V 36 a 8 8 0 0 1 8 -8 h 20" strokeWidth="8" strokeLinecap="round" />
    </svg>
  )
}

export function HomeGlyph({ size = 19, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M 16 48 L 50 18 L 84 48" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 26 42 v 38 a 6 6 0 0 0 6 6 h 36 a 6 6 0 0 0 6 -6 V 42" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
