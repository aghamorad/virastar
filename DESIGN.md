# Virastar — Visual Design System (`DESIGN.md`)

## 1. Surface Mode & Physical Scene
- **Surface Mode:** `Operate` (a calm, focused Persian writing instrument — clarity, speed, and editorial poise outrank chrome).
- **Physical Scene Sentence:** A Persian writer sitting at a quiet desk in morning light or late at night, opening a poised, translucent glass writing folio with **Neyshabur Turquoise** jewel accents over warm alabaster or smoked obsidian slate, where words breathe effortlessly.

## 2. Architecture Borrowed from Housekeeper (Morad's Favorite Aesthetic)
Carries the exact structural discipline of **Housekeeper** (`aghamorad/Housekeeper`, Rule 15) while owning a completely distinct Persian jewel identity:
- **Two hovering, separated rounded glass sheets** (`26–28px/pt` continuous corners, `14px/pt` open gap) — a **hideable** navigation rail on the start edge (right side in RTL) and a spacious workspace folio on the end edge.
- **One primary action per screen** (`ویرایش`). Secondary controls are quiet glass capsules.
- **Calm by default:** no marketing hero page at `/`, no 8-theme dropdown clutter, no giant 5-column style drawer, no fake DOM keyboard, and no 1,300-line developer settings wall.
- **Never nest a card inside a card.**
- **Zero emoji icons.** Single-weight custom SVGs on Web; SF Symbols on macOS.
- **`0.0%` idle CPU** — zero continuous idle animations or background polling.

## 3. Virastar's Signature Identity — Neyshabur Turquoise & Obsidian Ink
- **Light (`light` — شیشهٔ فیروزه و مرمر):**
  - Ground: `#edf2f1` (cool alabaster mist with soft turquoise & slate ambient tint)
  - Sheets: `rgba(252, 254, 253, 0.78)` with `blur(24px) saturate(155%)`
  - Hairline: `rgba(11, 122, 117, 0.14)`
  - Ink: `#142120` | Soft ink: `#4b615f`
  - Signature Accent: **Neyshabur Turquoise** `#0b7a75` (hover `#08605c`)
  - Diff Delete: subtle warm rose tint + strikethrough (`#9e2a3b` on `rgba(158, 42, 59, 0.09)`)
  - Diff Insert: luminous turquoise tint (`#0b5d59` on `rgba(11, 122, 117, 0.12)`)
- **Dark (`dark` — شیشهٔ آبسیدین و فیروزه):**
  - Ground: `#0b1112` (smoked obsidian-teal ground, distinct from Housekeeper's oxblood-merlot)
  - Sheets: `rgba(17, 26, 28, 0.76)` with `blur(24px) saturate(165%)`
  - Hairline: `rgba(190, 238, 233, 0.11)`
  - Ink: `#edf5f4` | Soft ink: `#96b0ad`
  - Signature Accent: **Radiant Turquoise** `#2dd4bf` (deep `#14b8a6`, on-brand ink `#06201e`)
  - Diff Delete: `#f87171` on `rgba(248, 113, 113, 0.12)`
  - Diff Insert: `#5eead4` on `rgba(45, 212, 191, 0.14)`

## 4. Typography & Motion
- **Web:** `Vazirmatn` variable font, `1.85` line-height in the writing & diff canvas so Persian diacritics never clip, `tabular-nums` on word counts and change counters.
- **macOS:** `SF Pro` / system Persian (`Geeza Pro` / `Vazirmatn` if installed) + `Avenir Next` display headers following Housekeeper's calm hierarchy.
- **Motion:** Event-driven GPU transitions only (`160–220ms cubic-bezier(0.16, 1, 0.3, 1)`), strictly gated behind `prefers-reduced-motion` and `@media (hover: hover) and (pointer: fine)`.

## 5. Learned Taste Rules
- **2026-12-20 — Housekeeper is Morad's favorite app design so far:** Reuse Housekeeper's hovering multi-sheet Liquid Glass discipline, hideable sidebar, single primary action, calm-by-default density, and zero nested cards — while giving every sibling app (like Virastar) its own distinct jewel palette (**Neyshabur Turquoise & Obsidian Ink**).
- **2026-12-20 — Open directly into the tool:** Never put a marketing landing page, fake HTML keyboard, or wall of API knobs between the user and the Persian writing desk.
